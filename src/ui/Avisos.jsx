// Caixa de avisos do mês atual, logo abaixo do resumo: o que vence, o que ficou para trás e o que
// vai ser cobrado amanhã. As contas ficam em src/lib/avisos.js.

import { S, commit, useDados } from '../lib/store.js';
import { mesesTxt } from '../lib/calc.js';
import { MN, R, br, lbl, mesAtual } from '../lib/util.js';
import { avisos, dispensar, faturasAntigas } from '../lib/avisos.js';
import { useSegundaCopia } from '../lib/segundaCopia.js';
import { Dialogo, useUI } from './contexto.jsx';
import { marcarFeito } from '../lib/lembretes.js';
import Icone from './Icone.jsx';
import { Extrato } from './Vales.jsx';

const nomeMes = (m) => MN[+m.slice(5) - 1].toLowerCase() + (m.slice(0, 4) === mesAtual().slice(0, 4) ? '' : ' de ' + m.slice(0, 4));
const quando = (n) => (n < 0 ? 'venceu há ' + -n + (n === -1 ? ' dia' : ' dias') : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : 'vence em ' + n + ' dias');
const marcarPaga = (f) => {
  S.cp[f.m + '|' + f.cartao] = true;
};

export function Avisos() {
  useSegundaCopia();
  const l = avisos();
  if (!l.length) return null;
  return (
    <section className="sec avisos" aria-label="Avisos">
      <div className="sec-top"><h2>Avisos <span className="av-n">{l.length}</span></h2></div>
      {l.map((a) => <Aviso key={a.id} a={a} />)}
    </section>
  );
}

function Aviso({ a }) {
  const { abrir, irPara, setTab, toast, mudou } = useUI();
  const verMes = (m, secao) => {
    irPara(m);
    // Espera o mês novo aparecer. Sem animação: a troca de mês cancelava a rolagem suave no meio.
    setTimeout(() => document.getElementById(secao)?.scrollIntoView({ block: 'start' }), 60);
  };
  const paguei = (f) => {
    marcarPaga(f);
    commit();
    toast('Fatura do ' + f.cartao + ' marcada como paga. Para desfazer, desmarque em Faturas.');
  };
  const bt = (rotulo, acao) => <button type="button" className="btn sm" onClick={acao}>{rotulo}</button>;

  if (a.tipo === 'fatura') {
    return <Linha urg icone="cartao" titulo={'Fatura do ' + a.cartao + ' ' + quando(a.dias)} sub={'dia ' + br(a.vence) + ' · ' + R(a.v)}>{bt('Paguei', () => paguei(a))}</Linha>;
  }
  if (a.tipo === 'antiga') {
    return (
      <Linha urg icone="alerta" titulo={'Fatura do ' + a.cartao + ' de ' + nomeMes(a.m) + ' sem marcar como paga'} sub={(a.vence ? 'venceu dia ' + br(a.vence) + ' · ' : '') + R(a.v)}>
        {bt('Ver', () => verMes(a.m, 'sec-fat'))}
        {bt('Paguei', () => paguei(a))}
      </Linha>
    );
  }
  if (a.tipo === 'antigas') {
    const ms = [...new Set(a.l.map((f) => f.m))].sort();
    return <Linha urg icone="alerta" titulo={a.l.length + ' faturas antigas sem marcar como pagas'} sub={mesesTxt(ms) + ' · ' + R(a.v)}>{bt('Ver', () => abrir(<FaturasAntigas />))}</Linha>;
  }
  if (a.tipo === 'divida') {
    const n = a.meses.length;
    const titulo = a.dv.pessoa + ': ' + (n > 1 ? n + ' parcelas atrasadas' : a.dv.parc ? 'parcela atrasada' : 'pagamento atrasado');
    const venc = n > 1 || !a.dia ? mesesTxt(a.meses) : 'venceu dia ' + a.dia + (a.meses[0] === mesAtual() ? '' : ' de ' + nomeMes(a.meses[0]));
    return <Linha urg icone="alerta" titulo={titulo} sub={venc + ' · ' + R(a.v)}>{bt('Ver em Dívidas', () => setTab('mae'))}</Linha>;
  }
  if (a.tipo === 'lembrete') {
    const { x } = a;
    const dia = x.dias === 0 ? 'Hoje' : x.dias === 1 ? 'Amanhã' : x.dias === -1 ? 'Ontem' : x.dias > 0 ? 'Em ' + x.dias + ' dias' : 'Dia ' + br(x.dt);
    const feito = () => {
      const volta = marcarFeito(x.id, x.vez);
      commit();
      mudou('“' + x.d + '” feito.', volta);
    };
    return (
      <Linha urg={x.dias < 0} icone="sino" titulo={dia + ': ' + x.d} sub={'lembrete' + (x.v > 0 ? ' · ' + R(x.v) : '')}>
        {bt('Ver na Agenda', () => { irPara(mesAtual()); setTab('agd'); window.scrollTo(0, 0); })}
        {!(x.v > 0) && bt('Feito', feito)}
      </Linha>
    );
  }
  if (a.tipo === 'limite') {
    const titulo = a.c + (a.est === 'passou' ? ' passou ' + R(-a.resta) + ' do limite' : a.est === 'cheio' ? ' chegou no limite' : ' está perto do limite');
    const verLimite = () => {
      // Abre o cartão de categorias nas barras, onde o limite aparece.
      if (S.cl) S.cl.cat = false;
      delete S.grafCat;
      commit();
      verMes(mesAtual(), 'sec-cat');
    };
    return (
      <Linha urg={a.est === 'passou'} icone={a.est === 'passou' ? 'alerta' : 'ano'} titulo={titulo} sub={a.est === 'perto' ? 'restam ' + R(a.resta) + ' até o fim do mês' : R(a.usado) + ' de ' + R(a.lim) + ' em ' + nomeMes(mesAtual())}>
        {bt('Ver', verLimite)}
        {bt('Ok', () => { dispensar(a.chave); commit(); })}
      </Linha>
    );
  }
  if (a.tipo === 'confirmar') {
    return (
      <Linha icone="mes" titulo={'Falta confirmar em ' + nomeMes(a.m)} sub={a.l.map((p) => p.d + ' (' + R(p.v) + ')').join(', ')}>
        {bt('Ver', () => verMes(a.m, a.l.some((p) => !p.m) ? 'sec-in' : 'sec-gas'))}
      </Linha>
    );
  }
  if (a.tipo === 'vale') {
    const dia = +a.prox.dt.slice(8);
    const nome = (S.vales || []).filter((v) => !v.arq).length > 1 ? 'O ' + a.vale.n : 'O vale';
    return (
      <Linha icone="alerta" titulo={nome + ' deve acabar antes do dia ' + (dia === 1 ? '1º' : dia)} sub={'restam ' + R(a.saldo) + ' para ' + a.prox.dias + ' dias'}>
        {bt('Ver', () => abrir(<Extrato id={a.vale.id} />))}
        {bt('Ok', () => { dispensar(a.chave); commit(); })}
      </Linha>
    );
  }
  if (a.tipo === 'copia') {
    const ver = () => {
      setTab('cfg');
      setTimeout(() => document.getElementById('segunda-copia')?.scrollIntoView({ block: 'center' }), 60);
    };
    return (
      <Linha icone="alerta" titulo={'Segunda cópia parada há ' + a.dias + ' dias'} sub={(a.onde === 'disco' ? 'conecte o pendrive' : 'veja o que aconteceu') + ' ou troque a pasta'}>
        {bt('Ver', ver)}
      </Linha>
    );
  }
  return (
    <Linha icone="assinaturas" titulo={a.a.n + (a.anual ? ' renova ' + (a.dias === 0 ? 'hoje' : a.dias === 1 ? 'amanhã' : 'em ' + a.dias + ' dias') : ' cobra amanhã')} sub={(a.anual ? 'plano anual · ' : '') + R(a.v) + (a.cartao ? ' no ' + a.cartao : '')}>
      {bt('Ok', () => { dispensar(a.chave); commit(); })}
    </Linha>
  );
}

function Linha({ icone, urg, titulo, sub, children }) {
  return (
    <div className={'av' + (urg ? ' av-urg' : '')}>
      <Icone n={icone} tam={22} />
      <span className="av-t"><b>{titulo}</b><small className="mu">{sub}</small></span>
      <span className="av-b">{children}</span>
    </div>
  );
}

/** Mais de duas faturas antigas: marcar uma por uma ou todas */
function FaturasAntigas() {
  useDados();
  const { fechar, toast } = useUI();
  const l = faturasAntigas();
  const todas = () => {
    l.forEach(marcarPaga);
    commit();
    fechar();
    toast('Faturas marcadas como pagas.');
  };
  return (
    <Dialogo titulo="Faturas sem marcar como pagas" botoes={l.length ? [['Marcar todas como pagas', todas]] : []} cancelar="Fechar">
      <p className="mu">
        {l.length
          ? 'Marque as que você já pagou. O valor passa a sair do saldo do mês da fatura.'
          : 'Tudo marcado. Nenhuma fatura antiga em aberto.'}
      </p>
      {l.map((f) => (
        <div key={f.id} className="av">
          <span className="av-t"><b>{f.cartao}</b><small className="mu">{lbl(f.m)}{f.vence ? ' · venceu dia ' + br(f.vence) : ''}</small></span>
          <span className="v">{R(f.v)}</span>
          <button type="button" className="btn sm" onClick={() => { marcarPaga(f); commit(); }}>Paguei</button>
        </div>
      ))}
    </Dialogo>
  );
}

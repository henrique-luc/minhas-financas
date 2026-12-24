// Janela de uma fatura (cartão Faturas do Mês): as compras dela, de quem é cada parte e,
// no fim, se o total bate com o que o banco mostra. As contas ficam em src/lib/comprasFatura.js.

import { useLayoutEffect, useRef, useState } from 'react';
import { S, commit, useDados } from '../lib/store.js';
import { ofs } from '../lib/calc.js';
import { conferirFatura, diaParaAnotar, fatura, mesesDaFatura, periodoDaFatura, vencimento } from '../lib/comprasFatura.js';
import { R, addM, br, ev, lbl, nomeMes } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { CampoValor } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';
import { ordenar } from '../ui/ListaLancamentos.jsx';
import { NovoLancamento } from '../ui/NovoLancamento.jsx';
import { EditarLancamento } from './Lancamentos.jsx';

const MIN = 0.004;
const lista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);

/** "vence em 4 dias", a partir de vencimento().dias */
export const venceTexto = (d) => (d < 0 ? 'venceu há ' + -d + (d === -1 ? ' dia' : ' dias') : d === 0 ? 'vence hoje' : 'vence em ' + d + (d === 1 ? ' dia' : ' dias'));

/**
 * n = nome do cartão; mes = "AAAA-MM" em que a fatura vence. ord, banco e rolagem: como a janela estava
 * antes de abrir uma compra dela, para voltar no mesmo lugar.
 */
export function Fatura({ n, mes, ord: eraOrd, banco: eraBanco = '', rolagem = 0 }) {
  useDados();
  const { abrir, fechar, mudou, setTab } = useUI();
  const [m, setM] = useState(mes);
  const [ord, setOrd] = useState(eraOrd || { k: 'date', d: 1 });
  const [banco, setBanco] = useState(eraBanco); // o total que a pessoa leu no banco (não fica salvo)
  const corpo = useRef(null);
  useLayoutEffect(() => {
    if (corpo.current) corpo.current.parentElement.scrollTop = rolagem;
  }, [rolagem]);
  const cartao = S.cards.find((c) => c.n === n);
  if (!cartao) return null;

  const f = fatura(n, m);
  const [de, ate] = mesesDaFatura(n, m);
  const vence = vencimento(cartao, m);
  const periodo = periodoDaFatura(cartao, m);
  const irPara = (mm) => {
    setM(mm);
    setBanco('');
  };
  /** Abre outra janela e, ao salvar ou cancelar nela, volta para esta */
  const abrirEVoltar = (janela) => {
    const onde = corpo.current.parentElement.scrollTop;
    abrir(janela(() => abrir(<Fatura n={n} mes={m} ord={ord} banco={banco} rolagem={onde} />)));
  };
  const editar = (t) => {
    if (!t.as) return abrirEVoltar((voltar) => <EditarLancamento id={t.id} voltar={voltar} />);
    fechar();
    setTab('str');
  };
  const marcar = () => {
    const dados = S;
    const chave = m + '|' + n;
    const era = S.cp[chave];
    S.cp[chave] = !era;
    commit();
    fechar();
    mudou('Fatura do ' + n + ' de ' + lbl(m) + (era ? ' voltou a ficar em aberto.' : ' marcada como paga.'), () => {
      if (S !== dados) return false;
      S.cp[chave] = era;
      return true;
    });
  };
  const paga = [f.paga ? 'Desmarcar como paga' : 'Marcar como paga', marcar];
  const anotar = ['Anotar compra', () => abrirEVoltar((voltar) => <NovoLancamento pay={n} mes={m} dt={diaParaAnotar(n, m)} volta={voltar} />)];
  const botoes = !f.itens.length ? [anotar] : f.paga ? [anotar, paga] : [paga, anotar];
  const titulo = (k, rotulo) => (
    <button type="button" className={'hs' + (ord.k === k ? ' on' : '')} title={'Ordenar por ' + rotulo.toLowerCase()} onClick={() => setOrd((o) => ({ k, d: o.k === k ? -o.d : 1 }))}>
      {rotulo}{ord.k === k ? (ord.d === 1 ? ' ▲' : ' ▼') : ''}
    </button>
  );

  return (
    <Dialogo titulo={'Fatura do ' + n} semEnter botoes={botoes} cancelar="Fechar">
      <div className="fat-jan" ref={corpo}>
        <div className="vale-mes">
          <button type="button" className="x ed" aria-label="Fatura anterior" title="Fatura anterior" disabled={m <= de} onClick={() => irPara(addM(m, -1))}><Icone n="anterior" /></button>
          <b aria-live="polite">{nomeMes(m)} {m.slice(0, 4)}</b>
          <button type="button" className="x ed" aria-label="Próxima fatura" title="Próxima fatura" disabled={m >= ate} onClick={() => irPara(addM(m, 1))}><Icone n="proximo" /></button>
        </div>
        <div className="mt-kpi">
          <div><b>{R(f.total)}</b><small>total, {f.itens.length === 1 ? '1 item' : f.itens.length + ' itens'}</small></div>
          <div><b>{R(f.sua)}</b><small>sua parte</small></div>
          <div><b>{vence ? 'dia ' + vence.dia : '—'}</b><small>{f.paga ? 'paga' : vence ? venceTexto(vence.dias) : 'sem vencimento'}</small></div>
        </div>
        {(periodo || f.pessoas.length > 0) && (
          <p className="mu fat-per">
            {periodo && 'Compras de ' + br(periodo.de) + ' a ' + br(periodo.ate) + '. '}
            {f.pessoas.length > 0 && lista(f.pessoas.map((p) => p.w + ' tem ' + R(p.v))) + '.'}
          </p>
        )}
        {f.itens.length ? (
          <>
            <div className="fat-i th">
              {titulo('date', 'Data')}
              {titulo('d', 'Compra')}
              <span className="v">{titulo('v', 'Valor')}</span>
              <span />
            </div>
            {ordenar(f.itens, ord).map((t) => <Item key={t.id} t={t} m={m} editar={() => editar(t)} />)}
            <div className="fat-i fim"><span /><b>Total</b><span className="v">{R(f.total)}</span><span /></div>
          </>
        ) : (
          <p className="mu fat-nada">Nenhuma compra nesta fatura.</p>
        )}
        <section className="fat-conf" aria-label="Conferir com o banco">
          <h3>Conferir com o banco</h3>
          <div className="two">
            <CampoValor rotulo="Total no app do banco" valor={banco} onChange={setBanco} />
            <div className="fl">Total aqui<b>{R(f.total)}</b></div>
          </div>
          <div aria-live="polite"><Resultado n={n} m={m} banco={ev(banco.replace(/r\$/i, ''))} editar={editar} /></div>
        </section>
      </div>
    </Dialogo>
  );
}

function Item({ t, m, editar }) {
  const pessoa = (o) => (t.est ? R(-o.v) + ' do que ' + o.w + ' te deve' : o.w + '\u00a0' + R(o.v));
  const sub = [t.as ? 'Assinatura' : t.c, t.par && 'parcela ' + t.par, ofs(t).length > 0 && (t.est ? 'descontou ' : '') + ofs(t).map(pessoa).join(t.est ? ' e ' : ', ')].filter(Boolean);
  return (
    <div className="fat-i">
      <span className="mu">{br(t.date)}{t.date.slice(0, 4) !== m.slice(0, 4) && <small>{t.date.slice(0, 4)}</small>}</span>
      <span className="fat-n"><b>{t.d}{t.est && <span className="tag az">estorno</span>}</b>{sub.length > 0 && <small>{sub.join(' · ')}</small>}</span>
      <span className={'v' + (t.est ? ' est-v' : '')}>{t.est ? '− ' + R(-t.v) : R(t.v)}</span>
      {t.as ? (
        <button type="button" className="x ed" aria-label={'Ver ' + t.d + ' em Assinaturas'} title="Ver em Assinaturas" onClick={editar}><Icone n="ir" /></button>
      ) : (
        <button type="button" className="x ed" aria-label={'Editar ' + t.d} title="Editar" onClick={editar}><Icone n="editar" /></button>
      )}
    </div>
  );
}

/** O que dizer da comparação com o banco. Sem um valor válido digitado, nada. */
function Resultado({ n, m, banco, editar }) {
  if (isNaN(banco)) return null;
  const r = conferirFatura(n, m, banco);
  if (Math.abs(r.dif) <= MIN) return <div className="fat-res ok"><Icone n="ok" tam={22} /><b>Igual ao banco.</b></div>;
  const v = Math.abs(r.dif);
  let dica;
  if (r.dif > 0) {
    dica = r.vizinha ? (
      <>
        {r.vizinha.t.d}, de {br(r.vizinha.t.date)}, tem esse valor e está na fatura de {lbl(r.vizinha.m)}. Se for ela, mude a fatura no lápis.{' '}
        <button type="button" className="lnk" onClick={() => editar(r.vizinha.t)}>Abrir a compra</button>
      </>
    ) : 'Procure no banco uma compra que não está na lista. Pode ser uma que você esqueceu de anotar.';
  } else if (r.repetidas.length) {
    dica = r.repetidas.map((g) => g.d + ' aparece ' + g.dts.length + ' vezes com ' + R(g.v) + ', em ' + lista([...new Set(g.dts)].map(br)) + '.').join(' ') + ' Veja se uma delas foi anotada repetida.';
  } else if (r.igual) {
    dica = r.igual.d + ', de ' + br(r.igual.date) + ', tem esse valor. Veja se ela aparece no banco.';
  } else dica = 'Veja se algum valor está diferente do banco, ou se uma compra já é da próxima fatura.';
  return (
    <div className="fat-res">
      <Icone n="alerta" tam={22} />
      <div>
        <b>{r.dif > 0 ? 'Aqui ' + (v < 2 ? 'falta ' : 'faltam ') + R(v) + '.' : 'Aqui tem ' + R(v) + ' a mais.'}</b>
        <p>{dica}</p>
      </div>
    </div>
  );
}

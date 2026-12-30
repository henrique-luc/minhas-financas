// O vale na tela: o cartão da página Mês (saco de café com o que resta) e o extrato.
// As contas ficam em src/lib/vales.js; corrigir o saldo, em src/dialogos/Vale.jsx.

import { useState } from 'react';
import { S, commit, useDados } from '../lib/store.js';
import { MN, R, R0, addM, br, diaMes, fd, mesAtual, nomeMes, sum } from '../lib/util.js';
import { primeiroMes, responder, saldoDoVale, semResposta, valeHoje, valeNoMes, valesDoMes } from '../lib/vales.js';
import { CorrigirVale } from '../dialogos/Vale.jsx';
import { Saco } from './Cafe.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import { CELULAR } from '../config.js';
import Icone from './Icone.jsx';
import { NovoLancamento } from './NovoLancamento.jsx';

const mesMin = (m) => nomeMes(m).toLowerCase();
/** Saldo que pode estar negativo: "− R$ 22,00" */
const comSinal = (v) => (v < -0.004 ? '− ' : '') + R(Math.abs(v));
const vespera = (dt) => {
  const d = new Date(dt + 'T12:00');
  d.setDate(d.getDate() - 1);
  return fd(d);
};
const porDia = (v) => (v < 1 ? 'menos de R$ 1' : R0(v));

/** O que dizer do vale hoje: de = embaixo do valor; frase = até quando dá; curta = na lista com mais de um vale */
export function textosHoje(h) {
  const { prox, novo } = h;
  if (h.est === 'passou') return { de: 'as compras passaram do saldo', frase: 'Veja o valor no aplicativo do vale e corrija aqui.', curta: 'passou do saldo, veja e corrija' };
  const dt = prox && diaMes(prox.dt);
  const entra = prox && 'Em ' + dt + ' entram mais ' + R(prox.v) + '.';
  if (h.est === 'acabou') return { de: h.base > 0.004 ? 'usou os ' + R(h.base) : 'sem saldo', frase: entra, curta: prox ? 'entram ' + R(prox.v) + ' em ' + dt : 'sem saldo' };
  const doMes = novo && R(novo.v) + ' de ' + mesMin(novo.m);
  const de = !novo
    ? h.saldo < h.base - 0.004 ? 'restam de ' + R(h.base) : 'nenhuma compra ainda'
    : novo.antes > 0.004 ? doMes + ' e ' + R(novo.antes) + ' que sobraram' : novo.antes < -0.004 ? doMes + ', menos ' + R(-novo.antes) + ' que passaram' : 'entraram em ' + mesMin(novo.m);
  if (!prox) return { de, frase: 'Não entra valor novo neste vale.', curta: de };
  if (prox.z) {
    const fim = prox.dias === 1 ? 'hoje' : diaMes(vespera(prox.dt));
    return { de, frase: <><b>Use até {fim}.</b> Depois o saldo volta para {R(prox.v)}.</>, curta: 'use até ' + fim };
  }
  if (prox.dias === 1) return { de, frase: <>Dá <b>{R(h.saldo)} hoje</b>. Amanhã entram mais {R(prox.v)}.</>, curta: 'amanhã entram ' + R(prox.v) };
  return { de, frase: <>Dá uns <b>{porDia(h.porDia)} por dia</b> até {dt}, quando entram mais {R(prox.v)}.</>, curta: 'uns ' + porDia(h.porDia) + ' por dia até ' + dt };
}

export const deAntes = (n) => (n === 1 ? '1 compra' : n + ' compras') + ' de antes do cadastro';

/** Compras de antes do cadastro (l): descontam do saldo que a pessoa informou, ou ele já contava com elas? */
export function Pergunta({ vale, l }) {
  const { toast } = useUI();
  const uma = l.length === 1;
  const responde = (desconta) => {
    responder(vale, l, desconta);
    commit();
    toast((desconta ? 'Pronto! O vale tem ' : 'Certo, o saldo continua ') + R(saldoDoVale(vale)) + '.');
  };
  return (
    <div className="vale-dica vale-perg">
      <p>
        {uma ? <><b>{l[0].d}</b>, de {diaMes(l[0].date)}, é de antes do dia em que você cadastrou o vale.</> : <><b>{l.length} compras</b> são de antes do dia em que você cadastrou o vale: {l.map((t) => t.d).slice(0, 3).join(', ')}{l.length > 3 && ' e mais ' + (l.length - 3)}.</>}
        {' '}Descontar <b>{R(sum(l))}</b> do saldo?
      </p>
      <div className="vale-resp">
        <button type="button" className="btn sm" onClick={() => responde(true)}>Descontar</button>
        <button type="button" className="btn sm" onClick={() => responde(false)}>{uma ? 'Já estava contada' : 'Já estavam contadas'}</button>
      </div>
    </div>
  );
}

/** O vale num mês que já fechou */
export function textosFechado(x, vale, m) {
  const gastou = 'Gastou ' + R(x.gastou) + ' em ' + mesMin(m) + '.';
  if (x.est === 'passou') return { de: 'as compras passaram do saldo', frase: gastou };
  if (x.est === 'acabou') return { de: 'usou os ' + R(x.base), frase: gastou };
  const r = vale.rec.filter((q) => q.m <= addM(m, 1)).pop() || vale.rec[0];
  // Quando zera no dia 1º, a sobra se perde na virada do mês
  const sobra = !r.z ? ' O que sobrou passou para ' + mesMin(addM(m, 1)) + '.' : r.dia === 1 ? ' O que sobrou não passou para ' + mesMin(addM(m, 1)) + '.' : '';
  return { de: 'sobraram de ' + R(x.base), frase: gastou + sobra };
}

/** Cartão do vale no Mês, antes das faturas. Com mais de um vale, uma linha para cada. */
export function Vales({ ym }) {
  const { abrir } = useUI();
  const atual = ym === mesAtual();
  const l = valesDoMes(ym).map((vale) => {
    const x = atual ? valeHoje(vale) : valeNoMes(vale, ym);
    const perg = atual ? semResposta(vale) : [];
    const t = perg.length ? { de: 'sem contar ' + deAntes(perg.length), curta: 'falta contar ' + deAntes(perg.length) } : atual ? textosHoje(x) : textosFechado(x, vale, ym);
    return { vale, x, t, perg };
  });
  if (!l.length) return null;
  const extrato = (vale) => abrir(<Extrato id={vale.id} mes={ym} />);
  if (l.length > 1) {
    return (
      <section className="sec" id="sec-vale" aria-label="Vales">
        <div className="sec-top"><h2>Vales</h2><span className="mu">{CELULAR ? 'toque' : 'clique'} para ver o extrato</span></div>
        {l.map(({ vale, x, t }) => (
          <button key={vale.id} type="button" className="vale-l" onClick={() => extrato(vale)}>
            <Saco pct={x.pct} cor={vale.c} tam={56} />
            <span><b>{vale.n}</b><small>{t.curta || t.de}</small></span>
            <span className={'vale-n' + (x.est === 'passou' ? ' neg' : '')}>{comSinal(x.saldo)}</span>
          </button>
        ))}
      </section>
    );
  }
  const [{ vale, x, t, perg }] = l;
  const corrigir = atual && x.est === 'passou';
  return (
    <section className="sec" id="sec-vale" aria-label={vale.n}>
      <div className="sec-top">
        <h2>{vale.n}</h2>
        <button type="button" className="btn sm" onClick={() => (corrigir ? abrir(<CorrigirVale id={vale.id} />) : extrato(vale))}>{corrigir ? 'Corrigir saldo' : 'Ver extrato'}</button>
      </div>
      <div className="vale">
        <Saco pct={x.pct} cor={vale.c} />
        <div>
          <b className={'vale-v' + (x.est === 'passou' ? ' neg' : '')}>{comSinal(x.saldo)}</b>
          <p className="mu">{t.de}</p>
          {t.frase && <p>{t.frase}</p>}
        </div>
      </div>
      {perg.length > 0 && <Pergunta vale={vale} l={perg} />}
    </section>
  );
}

const curto = (m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase();
const ordinal = (n) => (n === 1 ? '1º' : n);

/** Uma linha do extrato: [nome, embaixo, valor, classe] */
function linhaExtrato(i) {
  const menos = '− ' + R(Math.abs(i.v));
  switch (i.tipo) {
    case 'compra': return [i.t.d, [i.t.est && 'estorno', i.t.c, i.fora ? 'antes do cadastro, não mudou o saldo' : i.depois ? 'ainda não descontou' : i.t.date !== i.dt ? 'compra de ' + br(i.t.date) : ''].filter(Boolean).join(' · '), ...(i.v > 0 ? ['+ ' + R(i.v), 'ent'] : [menos])];
    case 'entrou': return ['Entrou no vale', 'todo mês', '+ ' + R(i.v), 'ent'];
    case 'zerou': return ['Zerou o que tinha sobrado', 'este vale não acumula', menos];
    case 'acerto': return ['Saldo corrigido', 'pelo valor que você informou', i.v < 0 ? menos : '+ ' + R(i.v)];
    default: return ['Tinha no vale', 'quando você cadastrou', R(i.v)];
  }
}

export function Extrato({ id, mes }) {
  useDados();
  const { abrir } = useUI();
  const cur = mesAtual();
  const vale = (S.vales || []).find((v) => v.id === id);
  const [m, setM] = useState(mes && mes < cur ? mes : cur);
  if (!vale) return null;
  const h = valeHoje(vale);
  const x = valeNoMes(vale, m);
  const perg = semResposta(vale);
  const reabrir = () => abrir(<Extrato id={id} mes={m} />);
  const botoes = vale.arq ? [] : [
    ['Anotar compra', () => abrir(<NovoLancamento pay={vale.n} mes={m} />)],
    ['Corrigir saldo', () => abrir(<CorrigirVale id={id} voltar={reabrir} />)],
  ];
  return (
    <Dialogo titulo={vale.n} botoes={botoes} cancelar="Fechar">
      <div className="vale vale-topo">
        <Saco pct={h.pct} cor={vale.c} tam={84} />
        <div className="mt-kpi">
          <div><b className={h.est === 'passou' ? 'neg' : undefined}>{comSinal(h.saldo)}</b><small>tem hoje</small></div>
          <div><b>{R(x.gastou)}</b><small>gastou em {curto(m)}</small></div>
          {h.prox && <div><b>{R(h.prox.v)}</b><small>entram dia {ordinal(+h.prox.dt.slice(8))}</small></div>}
        </div>
      </div>
      {perg.length > 0 && <Pergunta vale={vale} l={perg} />}
      <div className="vale-mes">
        <button type="button" className="x ed" aria-label="Mês anterior" title="Mês anterior" disabled={m <= primeiroMes(vale)} onClick={() => setM(addM(m, -1))}><Icone n="anterior" /></button>
        <b aria-live="polite">{nomeMes(m)} {m.slice(0, 4)}</b>
        <button type="button" className="x ed" aria-label="Próximo mês" title="Próximo mês" disabled={m >= cur} onClick={() => setM(addM(m, 1))}><Icone n="proximo" /></button>
      </div>
      {!x.itens.length && <p className="mu">Nada no vale em {mesMin(m)}.</p>}
      {x.itens.map((i, k) => {
        const [nome, sub, valor, cls] = linhaExtrato(i);
        return (
          <div key={k} className="vale-i">
            <span className="mu">{br(i.dt)}</span>
            <span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
            <span className={'v' + (cls ? ' ' + cls : '')}>{valor}</span>
          </div>
        );
      })}
      {x.veio !== null && Math.abs(x.veio) > 0.004 && (
        <div className="vale-i">
          <span />
          <span><b>{x.veio > 0 ? 'Sobrou de ' : 'Passou do saldo em '}{mesMin(addM(m, -1))}</b></span>
          <span className="v">{comSinal(x.veio)}</span>
        </div>
      )}
    </Dialogo>
  );
}

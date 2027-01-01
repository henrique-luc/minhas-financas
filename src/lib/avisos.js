// Avisos do Mês: o que pede atenção hoje. A caixa fica no topo do mês atual e o
// número aparece na barra lateral.
//
// S.avOk['idAssinatura|AAAA-MM-DD'] = 1  -> "Ok" no aviso daquela cobrança.
// S.avOk['lim|situação|Categoria|último dia do mês'] = 1  -> "Ok" no aviso do limite.
// S.avOk['vale|idVale|dia da próxima recarga'] = 1  -> "Ok" no aviso do vale.

import { S } from './store.js';
import { asAtiva, calc, cfgFor, dividasAtrasadas, ehAnual, nextCharge } from './calc.js';
import { addM, diaNoMes, hoje, mesAtual } from './util.js';
import { lembretesParaAvisar } from './lembretes.js';
import { limitesDoMes } from './limites.js';
import { segundaCopiaParada } from './segundaCopia.js';
import { vaiAcabar, valesAtivos } from './vales.js';

const DIAS_FATURA = 3; // avisa a fatura quando faltam 3 dias ou menos
const DIAS_ANUAL = 7; // a assinatura anual avisa antes, para dar tempo de cancelar
const MESES_FATURA = 3; // até quantos meses atrás procura fatura sem marcar
const dias = (dt) => Math.round((new Date(dt + 'T00:00') - new Date(hoje() + 'T00:00')) / 864e5);

const emAberto = (m, ct) => S.cards.filter((c) => ct[c.n] > 0.004 && !S.cp[m + '|' + c.n]);

/** Faturas de meses que passaram (até 3) e não foram marcadas como pagas, da mais nova à mais antiga */
export function faturasAntigas() {
  const cur = mesAtual();
  const l = [];
  for (let i = 1; i <= MESES_FATURA; i++) {
    const m = addM(cur, -i);
    const { ct } = calc(m);
    emAberto(m, ct).forEach((c) => l.push({ tipo: 'antiga', id: 'f' + m + c.n, cartao: c.n, m, v: ct[c.n], vence: c.vc ? diaNoMes(m, c.vc) : '' }));
  }
  return l;
}

/**
 * Lista de avisos, do mais urgente ao mais leve. tipo:
 *   'fatura'    {cartao, m, v, vence, dias}   vence em até 3 dias, ou já venceu neste mês
 *   'antiga'    {cartao, m, v, vence}         fatura de um mês que passou, sem marcar como paga
 *   'antigas'   {l: [antiga...], v}           mais de duas antigas viram uma linha só
 *   'divida'    {dv, v, meses, dia}
 *   'lembrete'  {x: {d, v, dt, dias...}}      da Agenda, do dia do aviso até ser feito
 *   'limite'    {c, usado, lim, resta, est, chave}  categoria perto do limite ou acima dele
 *   'confirmar' {m, l: [{d, v}]}              previstos do mês passado que ficaram sem resposta
 *   'vale'      {vale, saldo, prox, chave}    no seu ritmo, acaba antes da próxima recarga
 *   'assin'     {a, v, cartao, chave, anual, dias}  cobra amanhã; a anual, em até 7 dias
 *   'copia'     {dias, onde}                  segunda cópia parada há 30 dias ou mais
 */
export function avisos() {
  const cur = mesAtual();
  const l = [];

  // Fatura do mês e, no fim do mês, a que vence nos primeiros dias do mês que vem.
  [cur, addM(cur, 1)].forEach((m) => {
    const { ct } = calc(m);
    emAberto(m, ct).forEach((c) => {
      if (!c.vc) return;
      const vence = diaNoMes(m, c.vc);
      const n = dias(vence);
      if (n <= DIAS_FATURA) l.push({ tipo: 'fatura', id: 'f' + m + c.n, cartao: c.n, m, v: ct[c.n], vence, dias: n });
    });
  });
  l.sort((a, b) => a.dias - b.dias);

  const antigas = faturasAntigas();
  if (antigas.length > 2) l.push({ tipo: 'antigas', id: 'antigas', l: antigas, v: antigas.reduce((s, x) => s + x.v, 0) });
  else l.push(...antigas);

  dividasAtrasadas().forEach((x) => l.push({ tipo: 'divida', id: 'd' + x.dv.id, ...x }));

  lembretesParaAvisar().forEach((x) => l.push({ tipo: 'lembrete', id: 'lem' + x.id + x.vez, x }));

  const limites = limitesDoMes(cur)
    .filter((x) => x.est)
    .map((x) => ({ tipo: 'limite', id: 'l' + x.c, ...x, chave: 'lim|' + x.est + '|' + x.c + '|' + diaNoMes(cur, 31) }))
    .filter((x) => !(S.avOk || {})[x.chave]);
  l.push(...limites.filter((x) => x.est === 'passou'));

  const mAnt = addM(cur, -1);
  const ant = calc(mAnt);
  const falta = ant.prevLst.concat(ant.gprevLst.filter((p) => !p.lem)); // o lembrete tem o aviso dele
  if (falta.length) l.push({ tipo: 'confirmar', id: 'confirmar', m: mAnt, l: falta });
  l.push(...limites.filter((x) => x.est !== 'passou'));

  valesAtivos().forEach((vale) => {
    const x = vaiAcabar(vale);
    const chave = x && 'vale|' + vale.id + '|' + x.prox.dt;
    if (x && !(S.avOk || {})[chave]) l.push({ tipo: 'vale', id: 'v' + vale.id, vale, ...x, chave });
  });

  (S.assin || []).forEach((A) => {
    const prox = nextCharge(cfgFor(A, cur));
    const anual = ehAnual(cfgFor(A, cur));
    if (!prox || (anual ? prox.dias > DIAS_ANUAL : prox.dias !== 1)) return;
    const dia = prox.dt;
    if (!asAtiva(A, dia.slice(0, 7))) return;
    const chave = A.id + '|' + dia;
    if ((S.avOk || {})[chave]) return;
    const a = cfgFor(A, dia.slice(0, 7));
    l.push({ tipo: 'assin', id: 'a' + A.id, a: A, v: a.v, cartao: a.cartao || '', chave, anual, dias: prox.dias });
  });

  const parada = segundaCopiaParada();
  if (parada) l.push({ tipo: 'copia', id: 'copia', dias: parada.dias, onde: parada.tipo });
  return l;
}

/** "Ok" no aviso da assinatura (volta na próxima cobrança), do limite (volta se mudar de situação ou no mês seguinte) ou do vale (depois da próxima recarga). Guarda só os que ainda valem. */
export function dispensar(chave) {
  const hj = hoje();
  const novo = { [chave]: 1 };
  Object.keys(S.avOk || {}).forEach((k) => k.split('|').pop() >= hj && (novo[k] = 1));
  S.avOk = novo;
}

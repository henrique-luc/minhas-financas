// As compras de uma fatura (um cartão num mês): o que entra nela, de quem é cada parte e
// se o total bate com o do banco. Em qual fatura cada compra cai fica em faturas.js.

import { S } from './store.js';
import { asTx, inM, ofs, ovs } from './calc.js';
import { mesDaCompra } from './faturas.js';
import { addM, diaNoMes, fd, hoje, mesAtual, norm, sum } from './util.js';

const MIN = 0.004;
const r2 = (v) => Math.round(v * 100) / 100;
const ehGasto = (t) => t.k === 'fixo' || t.k === 'var';
const doMes = (m) => inM(m).concat(asTx(m)).filter(ehGasto);

/** Primeiro e último dia de compra da fatura que vence no mês m. null = o cartão não tem o dia em que fecha */
export function periodoDaFatura(c, m) {
  if (!c || !c.cl) return null;
  const mesFecha = addM(m, c.vc && c.vc <= c.cl ? -1 : 0); // fecha dia 25 e vence dia 5: fechou no mês anterior
  const vespera = new Date(diaNoMes(mesFecha, c.cl) + 'T12:00');
  vespera.setDate(vespera.getDate() - 1);
  return { de: diaNoMes(addM(mesFecha, -1), c.cl), ate: fd(vespera) };
}

/** Quando a fatura do mês m vence: { dia, dias } (dias negativo = já venceu). null = cartão sem vencimento */
export function vencimento(c, m) {
  if (!c || !c.vc) return null;
  const dt = diaNoMes(m, c.vc);
  return { dia: +dt.slice(8), dias: Math.round((new Date(dt + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5) };
}

/**
 * A fatura do cartão n que vence no mês m: { itens, total, sua, outros, pessoas: [{ w, v }], paga }.
 * sua = o total sem as partes das outras pessoas; pessoas = quanto cada uma tem nesta fatura.
 * sp = os gastos do mês, quando quem chama já tem (calc().sp).
 */
export function fatura(n, m, sp = doMes(m)) {
  const itens = sp.filter((x) => x.pay === n);
  const P = {};
  itens.forEach((x) => ofs(x).forEach((o) => (P[o.w] = r2((P[o.w] || 0) + o.v))));
  const total = r2(sum(itens));
  const outros = r2(itens.reduce((s, x) => s + ovs(x), 0));
  return {
    itens, total, outros, sua: r2(total - outros), paga: !!S.cp[m + '|' + n],
    pessoas: Object.keys(P).filter((w) => P[w] > MIN).map((w) => ({ w, v: P[w] })),
  };
}

/** De qual a qual mês a janela anda: onde há algo no cartão, e sempre até o mês que vem */
export function mesesDaFatura(n, m) {
  const l = S.tx.filter((t) => t.pay === n && ehGasto(t)).map((t) => t.m || t.date.slice(0, 7));
  (S.assin || []).forEach((a) => a.desde && (a.cartao || S.defCard) === n && l.push(a.desde));
  l.push(m, mesAtual(), addM(mesAtual(), 1));
  l.sort();
  return [l[0], l[l.length - 1]];
}

/** O dia que já vem no formulário ao anotar uma compra nesta fatura: hoje, se cai nela; senão, um dia dela */
export function diaParaAnotar(n, m) {
  const hj = hoje();
  if (mesDaCompra(n, hj) === m) return hj;
  const p = periodoDaFatura(S.cards.find((c) => c.n === n), m);
  return !p ? m + '-01' : p.ate < hj ? p.ate : p.de;
}

/**
 * Compara a fatura com o total que o banco mostra: { dif, repetidas, igual, vizinha }.
 *   dif        > 0: faltam compras aqui; < 0: tem a mais aqui; 0: bate
 *   repetidas  tem a mais: compras com o mesmo nome e valor: [{ d, v, dts }]
 *   igual      tem a mais: a compra que vale exatamente a diferença
 *   vizinha    faltam: a compra desse valor que ficou na fatura de antes ou na de depois: { t, m }
 */
export function conferirFatura(n, m, banco) {
  const { itens, total } = fatura(n, m);
  const dif = r2(banco - total);
  const r = { dif, repetidas: [], igual: null, vizinha: null };
  const avulsa = (t) => !t.as && !t.par && t.v > 0;
  const vale = (t) => Math.abs(t.v - Math.abs(dif)) <= MIN;
  if (dif > MIN) {
    [addM(m, 1), addM(m, -1)].forEach((mm) => {
      const t = r.vizinha ? null : inM(mm).find((x) => ehGasto(x) && x.pay === n && avulsa(x) && vale(x));
      if (t) r.vizinha = { t, m: mm };
    });
  } else if (dif < -MIN) {
    const G = {};
    itens.filter((t) => !t.as && t.v > 0).forEach((t) => {
      const k = norm(t.d) + '|' + t.v.toFixed(2) + '|' + (t.par || '');
      (G[k] = G[k] || { d: t.d, v: t.v, dts: [] }).dts.push(t.date);
    });
    const l = Object.values(G).filter((g) => g.dts.length > 1 && g.v <= -dif + MIN);
    // Se a diferença é a conta certa de uma delas, é ela; senão, mostra as que cabem na diferença.
    const certa = l.filter((g) => g.dts.some((_, i) => i > 0 && Math.abs(g.v * i + dif) <= MIN));
    r.repetidas = (certa.length ? certa : l).slice(0, 3).map((g) => ({ ...g, dts: g.dts.sort() }));
    if (!certa.length) r.igual = itens.find((t) => t.v > 0 && vale(t)) || null;
  }
  return r;
}

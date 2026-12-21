// Em qual mês um lançamento entra. O mês do lançamento (t.m) pode ser diferente
// do mês da data (t.date): compra no cartão entra no mês em que a fatura VENCE, o
// mesmo mês em que a lista de Faturas mostra o vencimento.

import { S } from './store.js';
import { addM, mIdx } from './util.js';

const mesDe = (t) => t.m || t.date.slice(0, 7);
const ehGasto = (k) => k === 'fixo' || k === 'var';

/**
 * Mês da fatura em que a compra cai. cl = dia em que a fatura fecha (a compra desse
 * dia já é da próxima); vc = dia em que vence. Sem cl, vale o mês da data.
 */
export function mesDaCompra(pay, dt) {
  const c = S.cards.find((x) => x.n === pay);
  const m = dt.slice(0, 7);
  if (!c || !c.cl) return m;
  const [y, mo] = m.split('-').map(Number);
  const fecha = Math.min(c.cl, new Date(y, mo, 0).getDate());
  const venceDepois = c.vc && c.vc <= c.cl ? 1 : 0; // fecha dia 25, vence dia 5 do mês seguinte
  return addM(m, (+dt.slice(8) >= fecha ? 1 : 0) + venceDepois);
}

/** Mês sugerido para um lançamento: gasto segue a fatura, o resto segue a data. */
export function mesSugerido(k, pay, dt) {
  return ehGasto(k) ? mesDaCompra(pay, dt) : dt.slice(0, 7);
}

/**
 * Mês do lançamento t depois de trocar a data, o pagamento ou o tipo. Se nada disso
 * mudou, fica onde está. Quem já estava na fatura certa segue a regra; quem estava
 * em outro mês (escolhido à mão ou lançado antes da 2.10.1) anda junto com a data.
 */
export function mesAoEditar(t, { date, pay, k }) {
  const atual = mesDe(t);
  if (date === t.date && (pay || '') === (t.pay || '') && k === t.k) return atual;
  const parcela = t.par ? +t.par.split('/')[0] - 1 : 0;
  if (atual === addM(mesSugerido(t.k, t.pay, t.date), parcela)) return addM(mesSugerido(k, pay, date), parcela);
  return addM(atual, mIdx(date.slice(0, 7)) - mIdx(t.date.slice(0, 7)));
}

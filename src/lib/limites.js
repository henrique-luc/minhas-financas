// Limite de gasto por categoria (opcional). Só a sua parte dos gastos divididos conta.
//
// S.lim = { 'Categoria': { v, ini: 'AAAA-MM' } }  v = limite por mês; ini = primeiro mês em
//   que vale (os meses de antes de definir continuam sem limite).

import { S } from './store.js';
import { calc, ovs } from './calc.js';
import { mesAtual } from './util.js';
import { mesesFechados } from './previsao.js';
import { doBolso } from './vales.js';

const r2 = (v) => Math.round(v * 100) / 100;
const PERTO = 0.8; // avisa a partir de 80% do limite

/**
 * Total por categoria no mês (cat) e só a sua parte (catm). c = calc(mês). Contam também as
 * compras com vale: vale e valem dizem quanto de cada um foi pago assim.
 */
export function totaisPorCategoria(c) {
  const r = { cat: {}, catm: {}, vale: {}, valem: {} };
  const somar = (o, k, v) => (o[k] = (o[k] || 0) + v);
  c.sp.concat(c.abg).forEach((x) => {
    const k = x.c || 'Sem categoria';
    const minha = x.v - ovs(x);
    somar(r.cat, k, x.v);
    somar(r.catm, k, minha);
    if (doBolso(x)) return;
    somar(r.vale, k, x.v);
    somar(r.valem, k, minha);
  });
  return r;
}

/** Limite da categoria que vale no mês m (0 = sem limite) */
export function limiteDe(c, m) {
  const l = (S.lim || {})[c];
  return l && m >= l.ini ? l.v : 0;
}

/** Define o limite por mês, ou tira (v = 0) */
export function definirLimite(c, v) {
  S.lim = S.lim || {};
  if (v > 0) S.lim[c] = { v, ini: (S.lim[c] || {}).ini || mesAtual() };
  else delete S.lim[c];
}

/** Como a categoria está no limite: { est: '' | 'perto' | 'cheio' | 'passou', resta (negativo = passou), pct } */
export function situacaoLimite(usado, lim) {
  const resta = r2(lim - usado);
  const est = resta < -0.004 ? 'passou' : resta < 0.005 ? 'cheio' : usado >= lim * PERTO - 0.004 ? 'perto' : '';
  return { est, resta, pct: Math.max(0, Math.min(100, Math.round((usado / lim) * 100))) };
}

/** Todas as categorias com limite no mês m: [{ c, lim, usado, est, resta, pct }] */
export function limitesDoMes(m, catm = totaisPorCategoria(calc(m, true)).catm) {
  return Object.keys(S.lim || {})
    .filter((c) => limiteDe(c, m) > 0)
    .map((c) => ({ c, lim: limiteDe(c, m), usado: r2(catm[c] || 0), ...situacaoLimite(catm[c] || 0, limiteDe(c, m)) }));
}

/** Quanto você costuma gastar por mês na categoria, nos últimos 3 meses fechados: { v, n } (null = sem meses fechados) */
export function mediaCategoria(c) {
  const meses = mesesFechados();
  if (!meses.length) return null;
  const v = meses.reduce((s, m) => s + (totaisPorCategoria(calc(m, true)).catm[c] || 0), 0);
  return { v: r2(v / meses.length), n: meses.length };
}

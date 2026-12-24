// Gastos por dia: o calendário do Mês em que o dia fica mais escuro quanto mais se gastou.
//
// Vale o dia da COMPRA (t.date), então a compra no cartão que só entra na próxima fatura
// aparece no dia em que foi feita. Por padrão só o dia a dia; `tudo` junta contas fixas,
// assinaturas já cobradas e compras parceladas (o valor inteiro, no dia da compra).

import { S } from './store.js';
import { abatimentos, asTx, ovs } from './calc.js';
import { acharCompra } from './estornos.js';
import { ehDia } from './previsao.js';
import { addM, hoje, mesAtual } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);
const ehGasto = (t) => t.k === 'fixo' || t.k === 'var';

/**
 * { dias: [{ dia, v, futuro, itens }], total, zero, caro }
 *   itens: [{ id, d, c, v, outros, par, fora, cartao, est }] do maior para o menor
 *     outros = parte de outras pessoas; par = 'em 3x' ou 'parcela 2/10'
 *     fora = mês em que entra nas contas, quando não é o da compra (cartao: por causa da fatura)
 *     est = dinheiro que voltou (v negativo): aparece no dia, mas não diminui o que se gastou nele, só o total
 *   zero = dias que já passaram sem gasto; caro = o dia de maior gasto (0 = nenhum)
 */
export function gastosPorDia(m, tudo = false) {
  const [ano, mes] = m.split('-').map(Number);
  const hj = hoje();
  const dias = Array.from({ length: new Date(ano, mes, 0).getDate() }, (_, i) => ({ dia: i + 1, v: 0, futuro: m + '-' + String(i + 1).padStart(2, '0') > hj, itens: [] }));
  const por = (date, it) => {
    const x = dias[+date.slice(8) - 1];
    if (!x) return;
    x.itens.push(it);
    if (it.v > 0) x.v = r2(x.v + it.v);
    else voltou -= it.v;
  };
  let voltou = 0;

  const compras = {}; // parcelas da mesma compra viram um item só
  S.tx.forEach((t) => {
    if (!ehGasto(t) || t.date.slice(0, 7) !== m || !(tudo || ehDia(t))) return;
    if (t.est && !tudo && (acharCompra(t.est) || {}).n) return; // a compra parcelada também não aparece
    const it = { id: t.id, d: t.d, c: t.c || '', v: t.v, outros: ovs(t), par: '', fora: '', cartao: false, est: !!t.est };
    if (!t.par) {
      if (mesDe(t) !== m) Object.assign(it, { fora: mesDe(t), cartao: S.cards.some((c) => c.n === t.pay) });
      por(t.date, it);
      return;
    }
    const chave = t.grp || [t.d, t.date, t.pay, t.par.split('/')[1]].join('|');
    const g = compras[chave];
    if (!g) compras[chave] = { date: t.date, n: 1, it: { ...it, par: 'parcela ' + t.par } };
    else {
      g.n++;
      g.it.v = r2(g.it.v + t.v);
      g.it.outros = r2(g.it.outros + it.outros);
      g.it.par = 'em ' + g.n + 'x';
    }
  });
  Object.values(compras).forEach((g) => por(g.date, g.it));

  // Abatimento marcado como "gasto meu" também é gasto do dia a dia (como no resto do Mês)
  Object.keys(S.ab || {}).forEach((k) =>
    abatimentos(k).forEach((a) => {
      if (a.g && (a.dt || '').slice(0, 7) === m) por(a.dt, { id: a.id, d: a.d || 'Abatimento de ' + k.split('|')[1], c: a.c || '', v: a.v, outros: 0, par: '', fora: '', cartao: false });
    })
  );
  if (tudo) {
    asTx(m).forEach((t) => {
      if (t.date <= hj) por(t.date, { id: t.id, d: t.d, c: t.c, v: t.v, outros: ovs(t), par: '', fora: '', cartao: false });
    });
  }

  dias.forEach((x) => {
    x.itens.sort((a, b) => b.v - a.v);
    if (x.v > 0.004) x.futuro = false; // já anotado com data de um dia que ainda vem
  });
  const maior = dias.reduce((a, b) => (b.v > a.v ? b : a));
  return {
    dias,
    total: r2(dias.reduce((s, x) => s + x.v, 0) - voltou),
    zero: dias.filter((x) => !x.futuro && x.v <= 0.004).length,
    caro: maior.v > 0.004 ? maior.dia : 0,
  };
}

const redondo = (v) => Math.max(10, v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);

/**
 * Até quanto vai cada tom: [um dia comum, 2 vezes, 4 vezes]. O dia comum é a mediana dos dias
 * com gasto nos últimos 3 meses fechados: assim a mesma cor vale o mesmo em todos os meses.
 */
export function escalaDias() {
  const cur = mesAtual();
  const desde = addM(cur, -3);
  const hj = hoje();
  const soma = {};
  S.tx.forEach((t) => {
    if (ehDia(t) && !t.est && t.date >= desde && t.date <= hj) soma[t.date] = (soma[t.date] || 0) + t.v;
  });
  const dias = Object.keys(soma);
  const fechados = dias.filter((d) => d.slice(0, 7) < cur);
  const l = (fechados.length < 8 ? dias : fechados).map((d) => soma[d]).sort((a, b) => a - b);
  const base = l.length < 4 ? 50 : redondo(l[Math.floor((l.length - 1) / 2)]);
  return [base, base * 2, base * 4];
}

/** O tom do dia: 0 (sem gasto) a 4 (o mais escuro) */
export function tomDoDia(v, escala) {
  if (v <= 0.004) return 0;
  const i = escala.findIndex((e) => v <= e + 0.004);
  return i < 0 ? 4 : i + 1;
}

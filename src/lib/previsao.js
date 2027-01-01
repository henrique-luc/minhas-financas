// Previsão de um mês: o que ainda deve entrar e sair, fora do que já está anotado.
// É a mesma conta na página Próximos meses, no resumo do Mês e no saldo do banco
// (conta.js), para os números baterem. Tudo aqui só LÊ os dados (S).
//
// S.semDia = 1: a pessoa desligou "Contar o dia a dia" (a estimativa pela média).

import { S } from './store.js';
import { calc, dividasAtrasadas, ovs } from './calc.js';
import { agendaMes } from './dividas.js';
import { doBolso } from './vales.js';
import { addM, hoje, mesAtual, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);

/** Gasto do dia a dia (mercado, combustível, lazer): variável e sem parcela */
export const ehDia = (t) => t.k === 'var' && !t.par;
/** O mesmo, só com o seu dinheiro: é o que a previsão conta (o vale tem o saldo dele) */
export const ehMeuDia = (t) => ehDia(t) && doBolso(t);

/** Os últimos 3 meses que já fecharam e têm algo anotado (parcela de compra antiga não conta), do mais novo ao mais antigo */
export function mesesFechados() {
  const cur = mesAtual();
  const desde = addM(cur, -3);
  const l = new Set();
  S.tx.forEach((t) => {
    const m = mesDe(t);
    if (m < cur && m >= desde && !t.par) l.add(m);
  });
  return [...l].sort().reverse();
}

/** Quanto voltou de cada compra (estorno), só a sua parte: { id da compra: valor } */
function voltouDeCada() {
  const r = {};
  S.tx.forEach((t) => t.est && t.est !== 1 && (r[t.est] = (r[t.est] || 0) - t.v + ovs(t)));
  return r;
}

/**
 * A sua parte do gasto t, já sem o que voltou. O estorno de uma compra não conta sozinho: diminui a compra,
 * no mês dela. Assim a média não cai (nem o mês parece mais barato) só porque o dinheiro voltou depois.
 */
const minhaParte = (t, voltou) => (t.est && t.est !== 1 ? 0 : t.v - ovs(t) - (voltou[t.id] || 0));

/** Média do dia a dia por mês, só a sua parte: { v, n: meses usados, cats: as 3 maiores categorias, mais: há outras } (null = ainda não dá para saber) */
export function mediaDia() {
  const meses = mesesFechados();
  const voltou = voltouDeCada();
  const cat = {};
  let v = 0;
  S.tx.forEach((t) => {
    if (!ehMeuDia(t) || !meses.includes(mesDe(t))) return;
    const minha = minhaParte(t, voltou);
    v += minha;
    if (t.c) cat[t.c] = (cat[t.c] || 0) + minha;
  });
  if (v <= 0.004) return null;
  const l = Object.keys(cat).sort((a, b) => cat[b] - cat[a]);
  return { v: r2(v / meses.length), n: meses.length, cats: l.slice(0, 3), mais: l.length > 3 };
}

/**
 * Pagamentos combinados em Dívidas (valor por mês ou parcela) que ainda não foram feitos
 * no mês m. Só do mês atual em diante: num mês que já passou, o pagamento pode ter sido
 * feito junto com o do mês seguinte. [{dv, dia, v, parcela, atrasado}]
 */
export function dividasAPagar(m) {
  const cur = mesAtual();
  if (m < cur) return [];
  const hj = +hoje().slice(8);
  return agendaMes(m)
    .filter((it) => !it.feito && !it.livre) // "quando puder" fica só em Dívidas
    .map((it) => ({ ...it, atrasado: m === cur && !!it.dia && it.dia < hj }));
}

/** Quanto do dia a dia ainda deve sair no mês m. No mês atual, só pelos dias que faltam. */
function faltaDia(m, c, media) {
  if (!media || S.semDia) return 0;
  const voltou = voltouDeCada();
  const falta = Math.max(0, media.v - sum(c.sp.filter(ehMeuDia).map((t) => ({ v: minhaParte(t, voltou) }))));
  if (m > mesAtual()) return r2(falta);
  const [y, mo] = m.split('-').map(Number);
  const dias = new Date(y, mo, 0).getDate();
  return r2(Math.min(falta, (media.v * (dias - +hoje().slice(8))) / dias));
}

/**
 * O que ainda deve acontecer no mês m, além dos previstos do calc() (prev e gprev):
 *   volta    o que as pessoas te devem do próprio mês, contando a parte delas nos gastos previstos (prev: 1)
 *   dividas  pagamentos combinados e, no mês atual, parcelas vencidas de meses anteriores
 *   dia      estimativa do dia a dia
 * Mês que já passou não tem previsão: tudo zero. Quem pede vários meses passa a media pronta.
 */
export function aindaPrevisto(m, c = calc(m, true), media = undefined) {
  const cur = mesAtual();
  if (m < cur) return { volta: 0, voltaLst: [], dividas: 0, dividasLst: [], dia: 0 };
  if (media === undefined) media = mediaDia();
  const voltaLst = c.grupos
    .filter((g) => g.aberto > 0.004)
    .map((g) => ({ w: g.w, v: g.aberto, itens: g.as ? g.nomes : g.abertos.map((i) => i.x.d) }))
    .concat(c.gprevLst.flatMap((p) => p.os.map((o) => ({ w: o.w, v: o.v, itens: [p.d], prev: 1 }))));
  const dividasLst = dividasAPagar(m).map((it) => ({ dv: it.dv, v: it.v }));
  if (m === cur) {
    dividasAtrasadas().forEach(({ dv, meses }) => {
      const n = dv.parc ? meses.filter((x) => x < cur).length : 0;
      if (n) dividasLst.push({ dv, v: r2(n * dv.parc.v), vencidas: n });
    });
  }
  return { volta: r2(sum(voltaLst)), voltaLst, dividas: r2(sum(dividasLst)), dividasLst, dia: faltaDia(m, c, media) };
}

/**
 * O que cada pessoa vai te dever pelos gastos divididos do mês m que ainda estão previstos (ela só
 * deve mesmo quando você anotar o gasto): [{ w, v, l: [{ id, d, pay, v }] }]. Mês que já passou: nada.
 */
export function divididoPrevisto(m, gprevLst) {
  if (m < mesAtual()) return [];
  const P = {};
  gprevLst.forEach((p) => p.os.forEach((o) => {
    const x = (P[o.w] = P[o.w] || { w: o.w, v: 0, l: [] });
    x.v = r2(x.v + o.v);
    x.l.push({ id: p.id, d: p.d, pay: p.pay, v: o.v });
  }));
  return Object.values(P);
}

/** Quanto o mês deve sobrar no fim, contando faturas em aberto e tudo o que está previsto */
export function sobraPrevista(c, p) {
  return r2(c.saldo - c.emAberto + c.prev - c.gprev + p.volta - p.dividas - p.dia);
}

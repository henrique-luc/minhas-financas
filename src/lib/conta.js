// Saldo de verdade da conta: a pessoa informa quanto tem hoje e o app segue
// somando os saldos dos meses.
//
// S.conta = [{ m: 'AAAA-MM', v }]  v = quanto havia na conta no COMEÇO do mês m, antes de
//   qualquer lançamento dele. Vale o registro mais novo que não passa do mês visto; cada
//   "Corrigir" cria (ou troca) o do mês atual. Guardar o começo do mês, e não o valor
//   digitado, faz o saldo acompanhar as correções nos lançamentos do próprio mês.
// S.contaOff = 1: a pessoa não quer ver a conta no Mês (o que informou continua guardado).
//
// Fatura só sai da conta quando é marcada como paga, e o que vai para as metas também sai,
// como no saldo do Mês (calc().saldo).

import { S } from './store.js';
import { asTx, calc, gruposAReceber, inM, pagamentosDivida } from './calc.js';
import { aindaPrevisto, mediaDia } from './previsao.js';
import { doBolso } from './vales.js';
import { addM, hoje, mesAtual, sum, uid } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);

/** O registro que vale no mês m (null = a conta ainda não tinha sido informada) */
export function baseDaConta(m) {
  return (S.conta || []).reduce((a, b) => (b.m <= m && (!a || b.m > a.m) ? b : a), null);
}

// Partes que mexem na conta. "guardou" negativo = dinheiro que voltou das metas.
const nada = () => ({ entrou: 0, saiu: 0, guardou: 0 });
const total = (p) => p.entrou - p.saiu - p.guardou;

/** Soma um lançamento nas partes (cartão não mexe: conta a fatura; vale também não: tem o saldo dele) */
function somar(p, t, sinal) {
  if (t.k === 'in') p.entrou += sinal * t.v;
  else if (t.k === 'inv') p.guardou += sinal * t.v;
  else if (!((t.k === 'fixo' || t.k === 'var') && (S.cards.some((c) => c.n === t.pay) || !doBolso(t)))) p.saiu += sinal * t.v;
}

const partesDoMes = (c) => ({ entrou: c.ent, saiu: c.out, guardou: c.inv - c.ret });

/** O que está anotado no mês atual com data que ainda não chegou */
function comDataFutura(c) {
  const hj = hoje();
  const p = nada();
  c.t.forEach((t) => t.date > hj && somar(p, t, 1));
  c.dvPag.forEach((x) => (x.dt || '') > hj && (p.saiu += x.v));
  return p;
}

/** O que já foi pago ou recebido, mas está anotado num mês seguinte: { mês: partes } */
function adiantados() {
  const cur = mesAtual();
  const hj = hoje();
  const r = {};
  const no = (m) => (r[m] = r[m] || nada());
  S.tx.forEach((t) => mesDe(t) > cur && t.date <= hj && somar(no(mesDe(t)), t, 1));
  Object.keys(S.cp).forEach((k) => {
    const m = k.slice(0, 7);
    const n = k.slice(8);
    if (!S.cp[k] || m <= cur || !S.cards.some((x) => x.n === n)) return;
    no(m).saiu += sum(inM(m).concat(asTx(m)).filter((t) => (t.k === 'fixo' || t.k === 'var') && t.pay === n));
  });
  (S.dividas || []).forEach((dv) => pagamentosDivida(dv).forEach((p) => p.m > cur && !p.ac && (p.dt || '') <= hj && (no(p.m).saiu += p.v)));
  const meses = new Set(Object.keys(S.rc).filter((k) => S.rc[k] && k.slice(0, 7) > cur).map((k) => k.slice(0, 7)));
  meses.forEach((m) => gruposAReceber(m).forEach((g) => g.recebido && g.recebidoEm > cur && (no(g.recebidoEm).entrou += g.v)));
  return r;
}

/** O que já mexeu na conta desde o começo do mês atual até hoje */
function ateHoje() {
  const c = calc(mesAtual(), true);
  const p = partesDoMes(c);
  const tirar = comDataFutura(c);
  const mais = Object.values(adiantados());
  Object.keys(p).forEach((k) => (p[k] += sum(mais.map((x) => ({ v: x[k] }))) - tirar[k]));
  return p;
}

/** Quanto a conta tinha no começo do mês m (que já chegou) */
function comeco(m) {
  const b = baseDaConta(m);
  if (!b) return null;
  let v = b.v;
  for (let x = b.m; x < m; x = addM(x, 1)) v += calc(x, true).saldo;
  return v;
}

/** Quanto há na conta hoje (null = não informado) */
export function contaHoje() {
  const v = comeco(mesAtual());
  return v === null ? null : r2(v + total(ateHoje()));
}

/** Guarda quanto há na conta hoje */
export function informarConta(v) {
  const m = mesAtual();
  S.conta = (S.conta || []).filter((b) => b.m !== m).concat({ m, v: r2(v - total(ateHoje())) });
}

/** Anota a diferença como gasto (dif < 0) ou entrada, e o saldo passa a bater sozinho */
export function anotarDiferenca(dif) {
  const gasto = dif < 0;
  S.tx.push({
    id: uid(), k: gasto ? 'var' : 'in', date: hoje(), m: mesAtual(), d: 'Acerto da conta', c: gasto && S.cats.includes('Outros') ? 'Outros' : '',
    pay: gasto ? 'Débito' : '', par: '', v: r2(Math.abs(dif)), paid: false,
  });
}

/**
 * O que falta acontecer, somado: partes + faturas em aberto + o previsto (previsao.js):
 * volta = o que as pessoas devolvem, dividas = pagamentos combinados, dia = estimativa do dia a dia.
 */
const resta = (f) => total(f) - f.faturas + f.volta - f.dividas - f.dia;

function comPrevisto(f, m, c, media) {
  const { volta, dividas, dia } = aindaPrevisto(m, c, media);
  return Object.assign(f, { entrou: f.entrou + c.prev, saiu: f.saiu + c.gprev, volta, dividas, dia });
}

/** A previsão do mês atual até m, um por mês: [{ m, ini, fim, falta, e no atual: hoje, partes }] ([] = sem saldo informado) */
export function contaAte(m) {
  const cur = mesAtual();
  const base = baseDaConta(cur);
  if (!base || m < cur) return [];
  const c = calc(cur, true);
  let ini = comeco(cur);
  const partes = ateHoje();
  const hj = ini + total(partes);
  const media = mediaDia();
  let falta = comPrevisto(comDataFutura(c), cur, c, media);
  falta.faturas = c.emAberto;
  // Fatura de mês anterior ainda em aberto também vai sair da conta.
  for (let x = base.m; x < cur; x = addM(x, 1)) falta.faturas += calc(x, true).emAberto;
  let fim = hj + resta(falta);
  const l = [{ m: cur, ini: r2(ini), hoje: r2(hj), fim: r2(fim), partes, falta }];
  const antes = adiantados();
  for (let x = addM(cur, 1); x <= m; x = addM(x, 1)) {
    const cx = calc(x, true);
    const ja = antes[x] || nada();
    const px = partesDoMes(cx);
    falta = comPrevisto({ entrou: px.entrou - ja.entrou, saiu: px.saiu - ja.saiu, guardou: px.guardou - ja.guardou, faturas: cx.emAberto }, x, cx, media);
    ini = fim;
    fim = ini + resta(falta);
    l.push({ m: x, ini: r2(ini), fim: r2(fim), falta });
  }
  return l;
}

/**
 * A conta vista no mês m: null (nunca informada), { antes: 'AAAA-MM' } (o mês é de antes de
 * informar) ou { quando: 'atual' | 'passado' | 'futuro', ini, hoje?, fim, partes, falta?, informado }.
 *   atual:   ini + partes = hoje;  hoje + falta = fim
 *   passado: ini + partes = fim
 *   futuro:  ini + falta = fim (o que foi pago ou recebido antes já está no ini)
 *   falta = { entrou, saiu, guardou, faturas, volta, dividas, dia }
 */
export function contaNoMes(m) {
  if (!(S.conta || []).length) return null;
  const cur = mesAtual();
  const base = baseDaConta(m <= cur ? m : cur);
  if (!base) return { antes: S.conta.map((b) => b.m).sort()[0] };
  const informado = base.m === m;
  if (m < cur) {
    const ini = comeco(m);
    const partes = partesDoMes(calc(m, true));
    return { quando: 'passado', ini: r2(ini), fim: r2(ini + total(partes)), partes, informado };
  }
  const { m: _, ...x } = contaAte(m).pop();
  return { quando: m === cur ? 'atual' : 'futuro', ...x, informado };
}

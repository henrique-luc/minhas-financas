// O café que mostra informação: a xícara do mês (quanto resta do que entrou) e a
// comanda do "mês coado", o resumo que aparece uma vez quando o mês vira.
//
// S.coado = 'AAAA-MM': último mês cuja comanda já foi vista (ou que não teve o que
//   mostrar). Sem o campo (programa novo ou recém-atualizado), nada do que passou aparece.

import { S } from './store.js';
import { calc, jornada } from './calc.js';
import { contaNoMes } from './conta.js';
import { totaisPorCategoria } from './limites.js';
import { acharMeta } from './metas.js';
import { aindaPrevisto, sobraPrevista } from './previsao.js';
import { doBolso } from './vales.js';
import { addM, mesAtual, norm, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;

/** O que sobra do mês depois de pagar as faturas: o número grande do Mês */
export const sobraDoMes = (c) => r2(c.saldo - c.emAberto);
/** Gastos com o seu dinheiro. O que foi pago com vale não entra: não mexe na sobra. */
const gastosDe = (c) => r2(sum(c.sp) - c.vale);

/**
 * O dinheiro que já estava no banco cobre o que faltou no mês?
 * null = a pessoa não informou o saldo (ou o mês é de antes); senão { cobre, falta }.
 */
function banco(m, sobra) {
  const b = S.contaOff ? null : contaNoMes(m);
  if (!b || b.antes) return null;
  const fica = r2(b.ini + sobra);
  return { cobre: fica >= -MIN, falta: Math.max(0, -fica) };
}

/**
 * A xícara do mês m: { modo, pct, base, sobra, ... }
 *   modo ''        pct (0 a 100) do que entrou ainda está lá; base 'metas' = só voltou dinheiro das metas
 *   modo 'espera'  nada entrou ainda; chega = a próxima entrada prevista ({ d, dia, salario, passou })
 *   modo 'seca'    saiu mais do que entrou (banco: cobre ou não) ou saiu tudo (sobra 0)
 */
export function xicaraDoMes(m, c = calc(m, true)) {
  const sobra = sobraDoMes(c);
  const total = c.ent > MIN ? c.ent : c.ret;
  if (m > mesAtual() || total <= MIN) {
    const p = c.prevLst.slice().sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    return { modo: 'espera', pct: 0, sobra, chega: p ? { d: p.d, dia: +p.date.slice(8), salario: norm(p.d) === 'salario' } : null };
  }
  if (sobra <= MIN) return { modo: 'seca', pct: 0, sobra, banco: sobra < -MIN ? banco(m, sobra) : null };
  return { modo: '', pct: Math.min(100, (sobra / total) * 100), sobra, base: c.ent > MIN ? '' : 'metas' };
}

/** 37,6 -> "38%"; menos de 1 vira "menos de 1%" e quase tudo não vira 100% */
export function pctTexto(pct) {
  if (pct > 0 && pct < 1) return 'menos de 1%';
  return (pct < 100 ? Math.min(99, Math.round(pct)) : 100) + '%';
}

/** Algo foi anotado no mês (assinatura e parcela de compra antiga caem sozinhas e não contam) */
const usado = (c) => c.t.some((t) => !t.as && !t.par) || c.recLst.length > 0;

/**
 * Como o mês m fechou (null = não acabou ou não teve nada). É daqui que sai o carimbo, na
 * comanda e no cartão fidelidade: { sobra, gastos, falta, selo, usado }
 *   falta = previstos sem confirmar (entra: 1 nas entradas); selo = no azul e sem falta
 *   usado = a pessoa anotou algo nele (só assinatura e parcela antiga não contam)
 */
export function fechamento(m, c = calc(m, true)) {
  if (m >= mesAtual()) return null;
  const sobra = sobraDoMes(c);
  const gastos = gastosDe(c);
  if (c.ent + c.ret + c.inv + gastos + c.dvOut <= MIN) return null;
  const falta = c.prevLst.map((p) => ({ ...p, entra: 1 })).concat(c.gprevLst.filter(doBolso));
  return { sobra, gastos, falta, selo: sobra >= -MIN && !falta.length, usado: usado(c) };
}

/**
 * A comanda de um mês que já fechou (null = o mês não acabou ou não teve nada):
 *   entrou, voltou (das metas), saiu = gastos + dividas, guardou, metas (nomes), sobra
 *   vale = quanto foi pago com vale, que fica fora de saiu (também na comanda aberta)
 *   pct do que entrou, antes { m, dif } (comparação com o mês anterior), seguidos (meses no azul)
 *   pesou { c, v } (maior categoria, só a sua parte), banco (cobriu o que faltou?)
 *   falta (previstos sem confirmar) e selo (fechou no azul e não falta confirmar nada)
 */
export function comanda(m) {
  if (m >= mesAtual()) return null;
  const c = calc(m, true);
  const f = fechamento(m, c);
  if (!f) return null;
  const { sobra, gastos, falta, selo } = f;
  const xicara = xicaraDoMes(m, c);
  const inv = c.t.filter((t) => t.k === 'inv' && t.v > 0);
  const mAnt = addM(m, -1);
  const ant = calc(mAnt, true);
  const { catm, valem } = totaisPorCategoria(c);
  const meu = (k) => catm[k] - (valem[k] || 0);
  const maior = Object.keys(catm).filter((k) => meu(k) > MIN).sort((a, b) => meu(b) - meu(a))[0];
  return {
    m, xicara, sobra, entrou: r2(c.ent), voltou: r2(c.ret), gastos, dividas: r2(c.dvOut), saiu: r2(gastos + c.dvOut), guardou: r2(c.inv), vale: r2(c.vale),
    metas: [...new Set(inv.map((t) => (acharMeta(t.meta) || {}).n || ''))],
    antes: usado(ant) ? { m: mAnt, dif: r2(sobra - sobraDoMes(ant)) } : null,
    seguidos: sobra < -MIN ? 0 : jornada(m).seguidos,
    pesou: maior ? { c: maior, v: r2(meu(maior)) } : null,
    banco: xicara.banco || null,
    falta, selo,
  };
}

/**
 * A comanda de um mês que ainda não fechou, o atual ou um que vem (null = não há o que mostrar):
 *   entrou, voltou, gastos, dividas, saiu, guardou, faturas (em aberto, já dentro de saiu)
 *   sobra = o número grande do Mês (até agora) e fim = quanto deve sobrar quando o mês acabar
 *   falta = o que está previsto entre um e outro: [{ d, dia, v }], v negativo = vai sair
 */
export function comandaAberta(m, c = calc(m, true), p = aindaPrevisto(m, c)) {
  if (m < mesAtual()) return null;
  const gastos = gastosDe(c);
  const dia = (x) => +(x.date || '').slice(8) || 0;
  const falta = [
    ...c.prevLst.map((x) => ({ d: x.d, dia: dia(x), v: x.v })),
    ...p.voltaLst.map((x) => ({ d: x.w + ' te devolve', v: x.v })),
    ...c.gprevLst.filter(doBolso).map((x) => ({ d: x.d, dia: dia(x), v: -x.v })),
    ...p.dividasLst.map((x) => ({ d: 'Dívida com ' + x.dv.pessoa + (x.vencidas ? ' (atrasada)' : ''), v: -x.v })),
    { d: 'Dia a dia, pela sua média', v: -p.dia },
  ].filter((x) => Math.abs(x.v) > MIN);
  if (c.ent + c.ret + c.inv + gastos + c.dvOut <= MIN && !falta.length) return null;
  return {
    m, xicara: xicaraDoMes(m, c), entrou: r2(c.ent), voltou: r2(c.ret), gastos, dividas: r2(c.dvOut), saiu: r2(gastos + c.dvOut), guardou: r2(c.inv), vale: r2(c.vale),
    faturas: r2(c.emAberto), sobra: sobraDoMes(c), falta, fim: sobraPrevista(c, p),
  };
}

/** Marca a comanda do mês m como vista */
export function verComanda(m) {
  if (!S.coado || S.coado < m) S.coado = m;
}

/**
 * O mês cuja comanda deve abrir sozinha agora ('' = nenhuma): o que acabou de fechar,
 * uma vez só. Muda S.coado quando não há o que mostrar; quem chama grava com save().
 */
export function mesParaCoar() {
  const m = addM(mesAtual(), -1);
  if (S.coado && S.coado >= m) return '';
  if (S.coado && usado(calc(m, true)) && comanda(m)) return m;
  verComanda(m);
  return '';
}

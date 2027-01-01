// Página Próximos meses: a sobra de cada mês daqui para a frente, o que acaba no
// período e o que fica fora da conta. A previsão de cada mês vem de previsao.js.

import { S } from './store.js';
import { aPeople, asCalc, calc, dividaSaldo, ehAnual, ovs, proxCobranca } from './calc.js';
import { gastoFixo } from './gastosFixos.js';
import { previsao } from './dividas.js';
import { contaAte } from './conta.js';
import { aindaPrevisto, ehDia, mediaDia, sobraPrevista } from './previsao.js';
import { doBolso, recargaEm, valesAtivos } from './vales.js';
import { R0, addM, br, mesAtual, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);

/** "Aluguel, Luz e mais 3" (sem repetir nome) */
function nomes(l, max = 4) {
  const u = [...new Set(l)];
  if (u.length > max) return u.slice(0, max - 1).join(', ') + ' e mais ' + (u.length - max + 1);
  return u.length > 1 ? u.slice(0, -1).join(', ') + ' e ' + u[u.length - 1] : u[0] || '';
}

/**
 * A conta do mês linha por linha: { entra: [{nome, det, v}], sai: [{nome, det, v, id?}] }. A soma dá sempre
 * sobraPrevista(), que é só do seu dinheiro: o que for pago com vale fica de fora.
 */
function linhas(c, p, media) {
  const entra = [];
  const sai = [];
  const por = (l, nome, det, v, extra) => v > 0.004 && l.push({ nome, det, v: r2(v), ...extra });
  const nome = (t) => t.d;

  c.t.filter((t) => t.k === 'in').forEach((t) => por(entra, t.d, 'dia ' + br(t.date) + ', já anotado', t.v));
  c.prevLst.forEach((e) => por(entra, e.d, 'dia ' + (e.dia || 1), e.v));
  const deQuem = p.voltaLst.concat(c.recLst.map((g) => ({ w: g.w, v: g.v, itens: g.nomes || [] })));
  por(entra, 'Pessoas te devolvem', nomes(deQuem.map((x) => x.w)) + (deQuem.some((x) => x.itens.length) ? ' · ' + nomes(deQuem.flatMap((x) => x.itens), 3) : ''), p.volta + c.rec);
  por(entra, 'Volta das metas', 'dinheiro tirado de uma meta', c.ret);
  const voltas = c.sp.filter((t) => t.est && doBolso(t));
  por(entra, 'Estornos', nomes(voltas.map(nome)), -sum(voltas));

  // Só neste mês ("Gasto que vem"): uma linha para cada um
  const unico = (t) => t.ef && (gastoFixo(t.ef) || {}).so;
  const contaDia = media && !S.semDia;
  const sp = c.sp.filter((t) => !t.est && doBolso(t));
  const gprev = c.gprevLst.filter(doBolso);
  const parcelas = sp.filter((t) => t.par);
  const repetem = sp.filter((t) => t.k === 'fixo' && !t.par && !t.as && t.ef && gastoFixo(t.ef) && !unico(t));
  const assin = sp.filter((t) => t.as);
  const dia = contaDia ? sp.filter(ehDia) : [];
  const fora = new Set([...parcelas, ...repetem, ...assin, ...dia]);
  const outros = sp.filter((t) => !fora.has(t));
  const prevRep = gprev.filter((e) => !e.so);
  por(sai, 'Contas que se repetem', nomes(repetem.map(nome).concat(prevRep.map(nome))), sum(repetem) + sum(prevRep));
  gprev.filter((e) => e.so).forEach((e) => por(sai, e.d, e.lem ? 'lembrete, dia ' + e.dia : 'só neste mês' + (e.sd ? '' : ', dia ' + e.dia), e.v, e.lem ? { lem: e.lem } : { id: e.id }));
  outros.filter(unico).forEach((t) => por(sai, t.d, 'só neste mês, já anotado', t.v));
  const noCartao = parcelas.every((t) => t.pay in c.ct);
  por(sai, noCartao ? 'Parcelas no cartão' : 'Parcelas', nomes(parcelas.map((t) => t.d + ' ' + t.par)), sum(parcelas));
  const dvs = p.dividasLst.map((x) => ({ d: x.dv.pessoa, v: x.v })).concat(c.dvPag.map((x) => ({ d: x.pessoa, v: x.v })), c.dpx);
  por(sai, 'Dívidas', nomes(dvs.map((x) => (dvs.length > 1 ? x.d + ' ' + R0(x.v) : x.d))), p.dividas + c.dvOut);
  por(sai, 'Assinaturas', nomes(assin.map(nome)), sum(assin));
  const avulsos = outros.filter((t) => !unico(t));
  por(sai, 'Compras já anotadas', nomes(avulsos.map(nome)), sum(avulsos));
  const ja = sum(dia);
  por(sai, 'Dia a dia', !ja ? (valesAtivos().length ? 'pela sua média, sem o que o vale paga' : 'estimativa, pela sua média') : p.dia > 0.004 ? R0(ja) + ' já anotados, o resto é estimativa' : 'já anotado, igual ou acima da sua média', ja + p.dia);
  por(sai, 'Vai para as metas', nomes(c.t.filter((t) => t.k === 'inv' && t.v > 0).map(nome)), c.inv);
  return { entra, sai };
}

/** Situação do mês: 'falta' (fecha no vermelho), 'aperto' (sobra menos de 10% do que entra) ou 'sobra' */
const situacao = (sobra, entra) => (sobra < -0.004 ? 'falta' : sobra < entra * 0.1 ? 'aperto' : 'sobra');

/**
 * Os n meses depois do atual:
 * { media, meses: [{m, sobra, est, entra, sai, vales: [{n, c, v}], totEntra, totSai, banco: {ini, fim} | null}],
 *   total, pior, banco (no fim, ou null), semEntrada, vazio }
 *   vales = quanto entra em cada vale no mês. Aparece na conta, mas não soma: só paga comida.
 */
export function proximosMeses(n) {
  const cur = mesAtual();
  const media = mediaDia();
  const conta = S.contaOff ? [] : contaAte(addM(cur, n));
  const meses = [];
  for (let i = 1; i <= n; i++) {
    const m = addM(cur, i);
    const c = calc(m, true);
    const p = aindaPrevisto(m, c, media);
    const l = linhas(c, p, media);
    const sobra = sobraPrevista(c, p);
    const b = conta.find((x) => x.m === m);
    const vales = valesAtivos().map((x) => ({ n: x.n, c: x.c, v: recargaEm(x, m).v })).filter((x) => x.v > 0.004);
    meses.push({ m, sobra, est: situacao(sobra, sum(l.entra)), ...l, vales, totEntra: r2(sum(l.entra)), totSai: r2(sum(l.sai)), banco: b ? { ini: b.ini, fim: b.fim } : null });
  }
  const pior = meses.reduce((a, x) => (x.sobra < a.sobra ? x : a));
  const ult = meses[n - 1];
  return {
    media, meses, total: r2(sum(meses.map((x) => ({ v: x.sobra })))), pior, banco: ult.banco && ult.banco.fim,
    semEntrada: !meses.some((x) => x.entra.some((e) => !['Pessoas te devolvem', 'Estornos'].includes(e.nome))),
    vazio: !meses.some((x) => x.entra.length || x.sai.some((s) => s.nome !== 'Dia a dia')),
  };
}

/**
 * O que termina nos próximos n meses e volta a sobrar todo mês:
 * [{ nome, tipo: 'parcela' | 'divida' | 'assin', m: último mês, v: por mês, só a sua parte }]
 */
export function oQueAcaba(n) {
  const de = addM(mesAtual(), 1);
  const ate = addM(mesAtual(), n);
  const l = [];
  const compras = {};
  S.tx.forEach((t) => {
    if (!t.par || (t.k !== 'fixo' && t.k !== 'var')) return;
    const chave = t.grp || t.d + '|' + t.date + '|' + t.par.split('/')[1];
    if (!compras[chave] || mesDe(t) > mesDe(compras[chave])) compras[chave] = t;
  });
  Object.values(compras).forEach((t) => l.push({ nome: t.d, tipo: 'parcela', m: mesDe(t), v: r2(t.v - ovs(t)) }));
  (S.dividas || []).forEach((dv) => {
    const m = previsao(dv);
    if (m) l.push({ nome: dv.parc ? dv.pessoa : 'Dívida com ' + dv.pessoa, tipo: dv.parc ? 'parcela' : 'divida', m, v: dv.parc ? dv.parc.v : dv.mensal });
  });
  (S.assin || []).forEach((a) => {
    if (a.ativo === false || !a.fim) return;
    const m = addM(a.fim, -1); // a.fim já é o primeiro mês sem ela
    const { cfg, sua } = asCalc(a, proxCobranca(a, m));
    const roda = cfg.modo === 'rodizio' ? aPeople(cfg) : null;
    l.push({ nome: a.n, tipo: 'assin', m, v: r2((roda ? (roda.includes('Eu') ? cfg.v / roda.length : 0) : sua) / (ehAnual(cfg) ? 12 : 1)) });
  });
  return l.filter((x) => x.m >= de && x.m <= ate && x.v > 0.004).sort((a, b) => (a.m < b.m ? -1 : a.m > b.m ? 1 : b.v - a.v));
}

/** Dívidas sem valor por mês: não dá para prever quando saem. [{dv, v, podeCombinar}] */
export function foraDaConta() {
  return (S.dividas || [])
    .filter((dv) => !dv.parc && (dv.tipo === 'pagou' || !(dv.mensal > 0)) && dividaSaldo(dv) > 0.004)
    .map((dv) => ({ dv, v: r2(dividaSaldo(dv)), podeCombinar: dv.tipo !== 'pagou' }));
}

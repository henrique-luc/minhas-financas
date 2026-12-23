// Página Ano: tudo o que o painel do ano mostra, a partir de resumoAno() (calc.js).
// Fica num arquivo à parte porque usa as funções de dívidas (dividas.js), que já
// dependem do calc.js. Só LÊ os dados (S).
//
//   médias "por mês": só os meses que já fecharam (o mês atual ainda está pela metade).
//   Se nenhum mês fechou, usa os meses com lançamentos.
//   Comparação com o ano anterior: sempre pela média por mês, para ser justa
//   quando um dos anos tem menos meses.

import { S } from './store.js';
import { asAtiva, asCalc, calc, dividaSaldo, ovs, parcelas, resumoAno } from './calc.js';
import { previsao, quitada, quitadaEm, tipoDe } from './dividas.js';
import { doBolso } from './vales.js';
import { addM, mesAtual } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);

/** Variação em % entre duas médias (null quando não há com o que comparar) */
export function variacao(agora, antes) {
  if (!(antes > 0.004)) return null;
  return Math.round(((agora - antes) / antes) * 100);
}

/** Quantos meses entram na média e quais são */
function mesesDaMedia(meses) {
  const fechados = meses.filter((x) => x.estado === 'azul' || x.estado === 'vermelho');
  return fechados.length ? fechados : meses.filter((x) => x.tem && x.estado !== 'futuro');
}

const media = (lista, k) => (lista.length ? lista.reduce((s, x) => s + x[k], 0) / lista.length : 0);

export function painelAno(y) {
  const r = resumoAno(y);
  const atual = mesAtual();
  const ate = r.meses.filter((x) => x.estado !== 'futuro');

  const ent = { fixas: 0, avulsas: 0, rec: 0 };
  const tipos = { fixos: 0, dia: 0, parcelados: 0, assinaturas: 0 };
  const cartoes = {};
  let fatMax = null;
  const div = { pagou: 0, recebeu: 0, falta: 0, pessoas: {}, faltaDe: {} };
  const catMes = {};
  const valeCat = {};

  ate.forEach((q) => {
    const c = calc(q.m);
    const fixas = c.t.filter((x) => x.k === 'in' && x.ef).reduce((s, x) => s + x.v, 0);
    ent.fixas += fixas;
    ent.rec += c.rec;
    ent.avulsas += c.ent - c.rec - fixas;

    // Os tipos dividem os gastos do seu dinheiro; as categorias contam também o vale, como no Mês.
    c.sp.forEach((x) => {
      if (!doBolso(x)) valeCat[x.c || 'Sem categoria'] = (valeCat[x.c || 'Sem categoria'] || 0) + x.v;
      else if (x.as) tipos.assinaturas += x.v;
      else if (x.par) tipos.parcelados += x.v;
      else if (x.k === 'fixo') tipos.fixos += x.v;
      else tipos.dia += x.v;
      const k = x.c || 'Sem categoria';
      (catMes[k] = catMes[k] || Array(12).fill(0))[+q.m.slice(5) - 1] += x.v;
    });
    c.abg.forEach((x) => {
      tipos.dia += x.v;
      const k = x.c || 'Sem categoria';
      (catMes[k] = catMes[k] || Array(12).fill(0))[+q.m.slice(5) - 1] += x.v;
    });

    Object.keys(c.ct).forEach((n) => {
      const v = c.ct[n];
      if (v <= 0.004) return;
      cartoes[n] = (cartoes[n] || 0) + v;
      if (!fatMax || v > fatMax.v) fatMax = { n, m: q.m, v };
    });

    c.grupos.forEach((g) => {
      div.pagou += g.bruto;
      div.pessoas[g.w] = (div.pessoas[g.w] || 0) + g.bruto;
      if (g.recebido) div.recebeu += g.bruto;
      else {
        div.recebeu += g.abat;
        div.falta += g.v;
        if (g.v > 0.004) div.faltaDe[g.w] = (div.faltaDe[g.w] || 0) + g.v;
      }
    });
  });

  // Médias e comparação com o ano anterior
  const base = mesesDaMedia(r.meses);
  const ant = resumoAno(String(+y - 1));
  const baseAnt = mesesDaMedia(ant.meses);
  const med = { ent: media(base, 'ent'), gastos: media(base, 'gastos'), res: media(base, 'res'), inv: media(base, 'inv') };
  const medAnt = baseAnt.length
    ? { ent: media(baseAnt, 'ent'), gastos: media(baseAnt, 'gastos'), res: media(baseAnt, 'res'), n: baseAnt.length }
    : null;

  // Gastos: mês mais caro e mais barato (entre os fechados)
  const fech = r.meses.filter((x) => x.estado === 'azul' || x.estado === 'vermelho');
  const ordG = fech.slice().sort((a, b) => b.gastos - a.gastos);
  const maisCaro = ordG[0] || null;
  const maisBarato = ordG.length > 1 ? ordG[ordG.length - 1] : null;

  // Guardar
  const metaAno = ate.reduce((s, x) => s + x.meta, 0);
  const batidas = ate.filter((x) => x.meta > 0.004 && x.inv >= x.meta - 0.004).length;
  const parte = ate.filter((x) => x.inv > 0.004 && !(x.meta > 0.004 && x.inv >= x.meta - 0.004)).length;
  const melhorGuardar = ate.reduce((b, x) => (x.inv > 0.004 && (!b || x.inv > b.inv) ? x : b), null);

  // Dívidas
  const dvs = S.dividas || [];
  const aindaDeve = dvs.reduce((s, dv) => s + Math.max(0, dividaSaldo(dv)), 0);
  let livre = '';
  let semPrevisao = false;
  dvs.forEach((dv) => {
    if (dividaSaldo(dv) <= 0.004) return;
    const p = previsao(dv);
    if (!p) semPrevisao = true;
    else if (p > livre) livre = p;
  });
  const quitadas = dvs.filter((dv) => quitada(dv) && (quitadaEm(dv) || '').slice(0, 4) === y).map((dv) => ({ pessoa: dv.pessoa, m: quitadaEm(dv) }));

  // Categorias: total, média por mês e a do ano anterior
  const nMed = base.length || 1;
  const nAnt = baseAnt.length || 0;
  const cats = Object.keys(r.cat)
    .map((k) => ({
      k,
      v: r.cat[k],
      med: r.cat[k] / nMed,
      medAnt: nAnt && ant.cat[k] ? ant.cat[k] / nAnt : 0,
      meses: catMes[k] || Array(12).fill(0),
      vale: valeCat[k] || 0,
    }))
    .sort((a, b) => b.v - a.v);

  const noCartao = Object.values(cartoes).reduce((s, v) => s + v, 0);

  return {
    ...r,
    ate,
    ent: r.ent,
    entDe: { fixas: r2(ent.fixas), avulsas: r2(Math.max(0, ent.avulsas)), rec: r2(ent.rec) },
    tipos,
    med,
    medAnt,
    nMed: base.length,
    maisCaro,
    maisBarato,
    metaAno,
    batidas,
    parte,
    melhorGuardar,
    dividas: { aindaDeve: r2(aindaDeve), livre, semPrevisao, quitadas },
    cats,
    cartoes: Object.keys(cartoes).map((n) => ({ n, v: r2(cartoes[n]), c: (S.cards.find((c) => c.n === n) || {}).c || '#94a3b8' })).sort((a, b) => b.v - a.v),
    noCartao,
    fatMax,
    div: {
      pagou: r2(div.pagou),
      recebeu: r2(div.recebeu),
      falta: r2(div.falta),
      pessoas: Object.keys(div.pessoas).map((w) => ({ w, v: r2(div.pessoas[w]) })).sort((a, b) => b.v - a.v),
      faltaDe: Object.keys(div.faltaDe),
    },
    proximo: y === atual.slice(0, 4) ? comprometido(String(+y + 1)) : null,
  };
}

/**
 * O que já vai sair no ano y (o próximo): parcelas de compras já lançadas,
 * parcelas/combinado das dívidas e a sua parte das assinaturas ativas.
 */
export function comprometido(y) {
  // Parcelas (a sua parte), agrupadas pela compra
  const compras = {};
  S.tx.forEach((x) => {
    if (!x.par || (x.k !== 'fixo' && x.k !== 'var') || mesDe(x).slice(0, 4) !== y) return;
    const chave = x.grp || x.d + '|' + x.date;
    const g = (compras[chave] = compras[chave] || { d: x.d, v: 0, n: 0, de: mesDe(x), ate: mesDe(x) });
    g.v += x.v - ovs(x);
    g.n++;
    if (mesDe(x) < g.de) g.de = mesDe(x);
    if (mesDe(x) > g.ate) g.ate = mesDe(x);
  });
  const parc = Object.values(compras).sort((a, b) => b.v - a.v);

  // Dívidas
  const dvs = [];
  const atual = mesAtual();
  (S.dividas || []).forEach((dv) => {
    const saldo = dividaSaldo(dv);
    if (saldo <= 0.004) return;
    if (dv.parc) {
      const l = parcelas(dv).filter((p) => !p.pago && p.m.slice(0, 4) === y);
      if (l.length) dvs.push({ pessoa: dv.pessoa, v: l.length * dv.parc.v, n: l.length, ate: l[l.length - 1].m });
    } else if (tipoDe(dv) === 'emp' && dv.mensal > 0) {
      // Pagando o combinado todo mês: o que sobra para o ano y
      const ini = dv.pagamentos.some((p) => p.m === atual && !p.ac) ? addM(atual, 1) : atual;
      let antes = 0;
      for (let m = ini; m.slice(0, 4) < y; m = addM(m, 1)) antes++;
      const v = Math.min(Math.max(0, saldo - antes * dv.mensal), 12 * dv.mensal);
      if (v > 0.004) dvs.push({ pessoa: dv.pessoa, v: r2(v), n: Math.ceil(v / dv.mensal - 1e-9), ate: previsao(dv) || '' });
    }
  });

  // Assinaturas (a sua parte, nos 12 meses)
  let assin = 0;
  let ativas = 0;
  (S.assin || []).forEach((a) => {
    let v = 0;
    for (let i = 1; i <= 12; i++) {
      const m = y + '-' + String(i).padStart(2, '0');
      if (asAtiva(a, m)) v += asCalc(a, m).sua;
    }
    if (v > 0.004) {
      assin += v;
      ativas++;
    }
  });

  const tot = (l) => l.reduce((s, x) => s + x.v, 0);
  const total = tot(parc) + tot(dvs) + assin;
  return { y, parc, dvs, assin: r2(assin), ativas, total: r2(total) };
}

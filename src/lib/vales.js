// Vale alimentação (ou refeição): um saldo que entra todo mês e diminui a cada compra. Não tem
// fatura e não é dinheiro da conta: as compras aparecem nos gastos, mas ficam fora da sobra do
// mês, do saldo do banco e das previsões (é o que doBolso() separa).
// O calc.js usa este arquivo, então aqui não se importa nada de lá.
//
// S.vales = [{ id, n, c, sd: [{ dt, v, ok? }], rec: [{ m, v, dia, z? }], arq? }]
//   n = nome, que é também a forma de pagamento (tx.pay); c = cor, como nos cartões
//   sd = saldos informados, o primeiro no cadastro. v = quanto havia no COMEÇO do dia dt (já com
//     o que entrou nele): assim o saldo acompanha as correções nos lançamentos do dia.
//     ok: 1 = conferido no aplicativo do vale ("Corrigir saldo"): já conta com tudo o que veio antes
//   rec = quanto entra por mês e em que dia. Cada regra vale do mês m em diante: mudar o valor
//     não mexe no que já entrou. z: 1 = o que sobrou se perde quando entra o novo
//   arq: 1 = arquivado (sai das opções de pagamento, mas o histórico continua)
//
// tx.vd, só em compra de antes do saldo informado: o dia desse saldo, quando ela também sai dele,
//   ou 0, quando ele já contava com ela. Sem vd ela não desconta, e no mês do cadastro o app pergunta.

import { S } from './store.js';
import { mesDaCompra } from './faturas.js';
import { addM, diaNoMes, hoje, mesAtual, norm, sum, uid } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;
const ehGasto = (t) => t.k === 'fixo' || t.k === 'var';
const dias = (de, ate) => Math.round((new Date(ate + 'T00:00') - new Date(de + 'T00:00')) / 864e5);

export const acharVale = (n) => (S.vales || []).find((v) => v.n === n);
/** A forma de pagamento é um vale? (os arquivados também) */
export const ehVale = (n) => !!acharVale(n);
/** Pago com o seu dinheiro, e não com um vale (vale para lançamentos e previstos) */
export const doBolso = (x) => !ehVale(x.pay);
export const valesAtivos = () => (S.vales || []).filter((v) => !v.arq);

const comprasDe = (vale) => S.tx.filter((t) => t.pay === vale.n && ehGasto(t));
/** O dia em que a compra sai do vale: o dela, ou o do saldo informado que não contava com ela */
const diaNoVale = (t) => (t.vd > t.date ? t.vd : t.date);

// ---------------------------------------------------------------------------
// Saldo
// ---------------------------------------------------------------------------

/** Quanto entra e em que dia, no mês m */
export const recargaEm = (vale, m) => vale.rec.filter((r) => r.m <= m).pop() || vale.rec[0];

const ORDEM = { entrou: 0, saldo: 1, compra: 2 };

/**
 * Tudo o que mexeu no saldo do cadastro até o dia `ate`, em ordem:
 * [{ dt, tipo: 'entrou' | 'saldo' (informado) | 'compra', v, z?, t?, antes, saldo }].
 * sem = id de um lançamento para deixar de fora (o que está sendo editado).
 */
function passos(vale, ate, sem) {
  const ini = vale.sd[0].dt;
  const l = vale.sd.map((x) => ({ dt: x.dt, tipo: 'saldo', v: x.v }));
  for (let m = ini.slice(0, 7); m <= ate.slice(0, 7); m = addM(m, 1)) {
    const r = recargaEm(vale, m);
    const dt = diaNoMes(m, r.dia);
    if (r.v > 0 && dt > ini) l.push({ dt, tipo: 'entrou', v: r.v, z: r.z });
  }
  comprasDe(vale).forEach((t) => t.id !== sem && diaNoVale(t) >= ini && l.push({ dt: diaNoVale(t), tipo: 'compra', v: t.v, t }));
  let saldo = 0;
  return l
    .filter((x) => x.dt <= ate)
    .sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : ORDEM[a.tipo] - ORDEM[b.tipo]))
    .map((x) => {
      const antes = saldo;
      saldo = r2(x.tipo === 'saldo' ? x.v : x.tipo === 'entrou' ? x.v + (x.z ? 0 : antes) : antes - x.v);
      return { ...x, antes, saldo };
    });
}

const ultimo = (l) => l[l.length - 1];

/** Quanto o vale tem hoje */
export function saldoDoVale(vale) {
  const x = ultimo(passos(vale, hoje()));
  return x ? x.saldo : vale.sd[0].v;
}

/** A próxima vez que entra: { dt, v, z, dias } (null = não entra mais nada) */
function proximaRecarga(vale) {
  const hj = hoje();
  for (let i = 0; i < 3; i++) {
    const m = addM(mesAtual(), i);
    const r = recargaEm(vale, m);
    const dt = diaNoMes(m, r.dia);
    if (r.v > 0 && dt > hj) return { dt, v: r.v, z: !!r.z, dias: dias(hj, dt) };
  }
  return null;
}

const situacao = (saldo, base) => ({
  est: saldo < -MIN ? 'passou' : saldo <= MIN ? 'acabou' : '',
  pct: base > MIN ? Math.max(0, Math.min(100, (saldo / base) * 100)) : 0,
});

/**
 * O vale agora: { saldo, base, est, pct, novo, prox, porDia, corridos }
 *   base = quanto havia quando entrou a última recarga (ou no cadastro), e pct = quanto resta dela
 *   est: '' | 'acabou' | 'passou' (as compras anotadas passaram do saldo)
 *   novo = { v, m, antes } enquanto nada foi gasto da recarga (antes = o que tinha sobrado)
 *   prox = próxima recarga e porDia = quanto dá por dia até ela; corridos = dias desde a última
 */
export function valeHoje(vale) {
  const hj = hoje();
  const cur = mesAtual();
  const l = passos(vale, hj);
  const saldo = saldoDoVale(vale);
  const i = l.findLastIndex((x) => x.tipo === 'entrou');
  const r = recargaEm(vale, cur);
  let base = i < 0 ? r.v : l[i].saldo;
  l.slice(i + 1).forEach((x) => x.tipo === 'saldo' && (base = Math.max(base, x.saldo)));
  // No mês do cadastro a recarga já tinha entrado antes: conta os dias desde ela.
  const este = diaNoMes(cur, r.dia);
  const desde = i >= 0 ? l[i].dt : r.v > 0 ? (este <= hj ? este : diaNoMes(addM(cur, -1), r.dia)) : vale.sd[0].dt;
  const prox = proximaRecarga(vale);
  return {
    saldo, base, ...situacao(saldo, base),
    novo: i >= 0 && i === l.length - 1 ? { v: l[i].v, m: l[i].dt.slice(0, 7), antes: l[i].z ? 0 : l[i].antes } : null,
    prox, porDia: prox && saldo > MIN ? saldo / prox.dias : 0, corridos: dias(desde, hj) + 1,
  };
}

/**
 * No ritmo desde a última recarga, o vale acaba antes da próxima? { saldo, prox } ou null.
 * Só avisa com um quarto ou menos do saldo: a compra grande do começo do mês não assusta.
 */
export function vaiAcabar(vale) {
  const h = valeHoje(vale);
  if (h.est || !h.prox || h.prox.dias < 2 || h.pct > 25 || h.corridos < 5) return null;
  const ritmo = (h.base - h.saldo) / h.corridos;
  return h.saldo < ritmo * h.prox.dias - MIN ? { saldo: h.saldo, prox: h.prox } : null;
}

/**
 * O vale no mês m, que já começou: { saldo (no fim do mês, ou hoje), base, est, pct, gastou, veio, itens }
 *   base = o que teve no mês e pct = quanto sobrou disso; veio = o que passou do mês anterior
 *     (null = o vale foi cadastrado neste mês, ou depois)
 *   itens, do mais novo ao mais antigo: [{ tipo, dt (quando saiu do vale), v, t?, fora?, depois? }]
 *     'compra' (fora = de antes do cadastro, não muda o saldo; depois = tem data que ainda vem),
 *     'entrou', 'zerou' (o que tinha sobrado e se perdeu), 'acerto' (saldo corrigido) e 'cadastro'
 */
export function valeNoMes(vale, m) {
  const hj = hoje();
  const ini = vale.sd[0].dt;
  const tudo = passos(vale, diaNoMes(m, 31));
  const antes = ultimo(tudo.filter((x) => x.dt < m));
  const valeu = ultimo(tudo.filter((x) => x.dt <= hj));
  let base = antes ? antes.saldo : tudo.some((x) => x.tipo === 'entrou' && x.dt <= hj) ? 0 : recargaEm(vale, m).v;
  const itens = [];
  tudo.forEach((x, i) => {
    if (x.dt < m) return;
    if (x.tipo === 'compra') itens.push({ tipo: 'compra', dt: x.dt, v: -x.v, t: x.t, depois: x.dt > hj });
    if (x.dt > hj) return;
    if (x.tipo === 'entrou') {
      base = x.z ? x.v : r2(base + x.v);
      if (x.z && x.antes > MIN) itens.push({ tipo: 'zerou', dt: x.dt, v: -x.antes });
      itens.push({ tipo: 'entrou', dt: x.dt, v: x.v });
    } else if (x.tipo === 'saldo') {
      base = Math.max(base, x.saldo);
      const dif = r2(x.v - x.antes);
      if (i === 0) itens.push({ tipo: 'cadastro', dt: x.dt, v: x.v });
      else if (Math.abs(dif) > MIN) itens.push({ tipo: 'acerto', dt: x.dt, v: dif });
    }
  });
  const fora = comprasDe(vale).filter((t) => diaNoVale(t) < ini && t.date.slice(0, 7) === m).map((t) => ({ tipo: 'compra', dt: t.date, v: -t.v, t, fora: true }));
  const saldo = valeu ? valeu.saldo : 0;
  return {
    saldo, base, ...situacao(saldo, base),
    gastou: r2(-sum(itens.concat(fora).filter((x) => x.tipo === 'compra'))),
    veio: antes ? antes.saldo : null,
    itens: fora.sort((a, b) => (a.dt < b.dt ? -1 : 1)).concat(itens).reverse(),
  };
}

/** Os vales que aparecem no Mês m: os em uso e, em mês que já passou, os arquivados que tiveram compras nele */
export function valesDoMes(m) {
  const cur = mesAtual();
  if (m > cur) return [];
  return (S.vales || []).filter((v) => v.sd[0].dt.slice(0, 7) <= m && (!v.arq || (m < cur && comprasDe(v).some((t) => diaNoVale(t).slice(0, 7) === m))));
}

/** O primeiro mês com algo do vale (o do cadastro ou o de uma compra mais antiga) */
export const primeiroMes = (vale) => comprasDe(vale).reduce((a, t) => (diaNoVale(t).slice(0, 7) < a ? diaNoVale(t).slice(0, 7) : a), vale.sd[0].dt.slice(0, 7));

// ---------------------------------------------------------------------------
// Compras de antes do saldo informado
// ---------------------------------------------------------------------------

/** O dia dt é do mês do cadastro, e o saldo ainda é o informado nele? Aí a compra costuma sair desse saldo. */
const noMesDoCadastro = (vale, dt) => vale.sd.length === 1 && !vale.sd[0].ok && vale.sd[0].dt.slice(0, 7) === dt.slice(0, 7);

/**
 * O que uma compra no dia dt encontra no vale:
 *   { muda: true, quando: 'agora' | 'depois', tem, cabe }  tem = saldo de hoje, ou do dia quando é uma
 *     data que ainda vem; cabe = quanto dá para gastar sem o vale ficar negativo em nenhum dia
 *   { muda: false, desde, zerou: true }  é de antes de o saldo zerar: não desconta
 *   { antes: true, desde, vd, muda, ... }  é de antes do último saldo informado, no dia `desde`. A pessoa
 *     diz se ela sai dele (desconta) ou se ele já contava com ela; vd é o que guardar no lançamento
 * t = o lançamento que está sendo editado, para não contar duas vezes. desconta = a escolha da pessoa;
 * sem ela, vale o que o lançamento já tem ou, na compra do mês do cadastro, que ela desconta.
 */
export function compraNoVale(vale, dt, { t, desconta } = {}) {
  const hj = hoje();
  const l = passos(vale, dt > hj ? dt : hj, t && t.id);
  const marco = l.filter((x) => x.tipo === 'saldo' || (x.tipo === 'entrou' && x.z)).pop() || { dt: vale.sd[0].dt };
  const antes = dt < marco.dt;
  if (antes && marco.tipo === 'entrou') return { muda: false, desde: marco.dt, zerou: true };
  const era = t && t.vd;
  const sai = antes && (desconta ?? (era === undefined ? noMesDoCadastro(vale, dt) : era >= marco.dt));
  const deAntes = antes && { antes: true, desde: marco.dt, vd: sai ? marco.dt : era > dt && era < marco.dt ? era : 0 };
  if (antes && !sai) return { muda: false, ...deAntes };
  const dia = antes ? marco.dt : dt;
  const noDia = ultimo(l.filter((x) => x.dt <= dia)).saldo;
  const cabe = l.reduce((a, x) => (x.dt > dia ? Math.min(a, x.saldo) : a), noDia);
  return { muda: true, quando: dt > hj ? 'depois' : 'agora', tem: ultimo(l).saldo, cabe: Math.max(0, cabe), ...deAntes };
}

/** O vd de uma compra paga com `pay` no dia dt (undefined = não é vale, ou não é de antes do saldo informado) */
export function vdDaCompra(pay, dt, o) {
  const vale = acharVale(pay);
  return vale ? compraNoVale(vale, dt, o).vd : undefined;
}

/** Compras do mês do cadastro, de antes dele, que ninguém disse se o saldo informado já contava */
export function semResposta(vale) {
  if (vale.arq || passos(vale, hoje()).some((x) => x.tipo === 'entrou' && x.z)) return [];
  return comprasDe(vale).filter((t) => t.vd === undefined && !t.est && t.date < vale.sd[0].dt && noMesDoCadastro(vale, t.date));
}

// ---------------------------------------------------------------------------
// Mudar (quem chama faz o commit())
// ---------------------------------------------------------------------------

/** Guarda quanto o vale tem hoje: o que já saiu dele hoje volta para o valor do começo do dia */
function informar(vale, v, conferido) {
  const dt = hoje();
  const doDia = sum(comprasDe(vale).filter((t) => diaNoVale(t) === dt));
  vale.sd = vale.sd.filter((x) => x.dt < dt).concat({ dt, v: r2(v + doDia), ...(conferido ? { ok: 1 } : {}) });
}

/** "Corrigir saldo": vale o que aparece no aplicativo do vale, sem mexer nos gastos */
export const acertarSaldo = (vale, v) => informar(vale, v, true);

/** As compras l, de antes do cadastro: descontam do saldo informado, ou ele já contava com elas */
export const responder = (vale, l, desconta) => l.forEach((t) => (t.vd = desconta ? vale.sd[0].dt : 0));

const regra = (m, { v, dia, z }) => ({ m, v, dia, ...(z ? { z: 1 } : {}) });

/** s = quanto tem hoje; v = quanto entra por mês, no dia `dia`; z = o que sobra se perde */
export function criarVale({ n, c, s, v, dia, z }) {
  const vale = { id: uid(), n, c, sd: [], rec: [regra(mesAtual(), { v, dia, z })] };
  S.vales = (S.vales || []).concat(vale);
  informar(vale, s);
  return vale;
}

/** O que já entrou neste mês fica como está? Então a mudança só vale a partir do mês que vem. */
export const jaEntrouNoMes = (vale) => passos(vale, hoje()).some((x) => x.tipo === 'entrou' && x.dt.slice(0, 7) === mesAtual());

/** Muda quanto entra, o dia e se acumula */
export function mudarRecarga(vale, nova) {
  const u = ultimo(vale.rec);
  if (u.v === nova.v && u.dia === nova.dia && !u.z === !nova.z) return;
  const m = jaEntrouNoMes(vale) ? addM(mesAtual(), 1) : mesAtual();
  vale.rec = vale.rec.filter((r) => r.m < m).concat(regra(m, nova));
}

/** Categoria em que mais se gasta com o vale (sem compras ainda: a do supermercado) */
export function categoriaDoVale(vale) {
  const cat = {};
  comprasDe(vale).forEach((t) => t.c && S.cats.includes(t.c) && (cat[t.c] = (cat[t.c] || 0) + t.v));
  const maior = Object.keys(cat).sort((a, b) => cat[b] - cat[a])[0];
  return maior || S.cats.find((c) => norm(c).includes('mercado')) || (S.cats.includes('Outros') ? 'Outros' : '');
}

/** Anota como gasto a compra esquecida (o que falta para o saldo bater com o do vale) */
export function anotarEsquecida(vale, v) {
  S.tx.push({ id: uid(), k: 'var', date: hoje(), m: mesAtual(), d: 'Compra não anotada', c: categoriaDoVale(vale), pay: vale.n, par: '', v: r2(v), paid: false });
}

/**
 * As partes dos outros em v reais da compra t, na mesma proporção. Arredonda a soma, e não uma por uma:
 * assim nunca passam de v por um centavo.
 */
function divisaoEm(t, v) {
  let soma = 0;
  let foi = 0;
  return (t.os || []).map((o) => {
    soma += o.v;
    const x = r2((soma * v) / t.v - foi);
    foi += x;
    return { w: o.w, v: x };
  });
}

/**
 * Anota uma compra em mais de uma forma de pagamento: um lançamento para cada parte [{ pay, v }], com a
 * divisão entre as pessoas na mesma proporção. t = o lançamento inteiro (não entra na lista). A parte do
 * cartão vai para o mês da fatura. O resto guarda em pt o id da primeira parte. Se é um gasto que se
 * repete, só a primeira conta como ele e fica no mês dele (o previsto seguinte soma as duas).
 */
export function anotarEmPartes(t, partes) {
  const id = uid();
  let resta = t.os || [];
  partes.forEach(({ pay, v }, i) => {
    const os = i === partes.length - 1 ? resta : divisaoEm(t, v);
    resta = resta.map((o, j) => ({ w: o.w, v: r2(o.v - os[j].v) }));
    const ef = i ? undefined : t.ef;
    S.tx.push({
      ...t, id: i ? uid() : id, pay, v, m: ef || pay === t.pay ? t.m : mesDaCompra(pay, t.date),
      os: os.length ? os : undefined, ef, pt: i ? id : undefined, vd: ehVale(pay) ? t.vd : undefined,
    });
  });
}

/** Troca o nome do vale, também nos lançamentos e nos gastos que se repetem */
export function renomearVale(vale, para) {
  const de = vale.n;
  vale.n = para;
  S.tx.concat(S.gasFixos || []).forEach((t) => {
    if (t.pay === de) t.pay = para;
  });
}

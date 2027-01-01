// Contas do app: totais do mês, divisões com outras pessoas e assinaturas.
// Tudo aqui só LÊ os dados (S); nada é alterado.

import { S } from './store.js';
import { CASH, CORES_PAGAMENTO, MN, R, addM, az, diaNoMes, sum, lbl, mIdx, mkm, norm, mesAtual, hoje } from './util.js';
import { previstas } from './entradasFixas.js';
import { gastosPrevistos } from './gastosFixos.js';
import { lembretesPrevistos } from './lembretes.js';
import { acharVale, doBolso } from './vales.js';
import { abatimentos, fecharConta, pagosPorMes } from './recebidos.js';

export { abatimentos };

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

/** Lançamentos do mês "AAAA-MM" */
export function inM(m) {
  return S.tx.filter((t) => (t.m || t.date.slice(0, 7)) === m);
}

/** Partes de um gasto que são de outras pessoas: [{w: nome, v: valor}] */
export function ofs(x) {
  return x.os || (x.o ? [x.o] : []);
}

/** Soma das partes das outras pessoas */
export function ovs(x) {
  return sum(ofs(x).map((o) => ({ v: o.v })));
}

/** Cor de uma forma de pagamento (cartão, vale ou Pix/Débito/...) */
export function pc(n) {
  const f = S.cards.find((c) => c.n === n) || acharVale(n);
  return f ? f.c : CORES_PAGAMENTO[n] || '#94a3b8';
}

/** Formas de pagamento para escolher num lançamento (sem os cartões e vales arquivados, a não ser o atual) */
export function formasPagamento(atual) {
  return CASH.concat(S.cards.concat(S.vales || []).filter((c) => !c.arq || c.n === atual).map((c) => c.n)).sort(az);
}

/**
 * Parcelas seguintes de uma compra parcelada (ex.: para a 2/5, as 3/5, 4/5 e 5/5).
 * Compras novas têm um id de grupo (t.grp). As antigas são achadas pela data da
 * compra, pelo número de parcelas e pelo mês de cada uma.
 */
export function proximasParcelas(t) {
  if (!t.par) return [];
  const [i, n] = t.par.split('/').map(Number);
  if (!(i < n)) return [];
  const indice = (x) => +x.par.split('/')[0];
  if (t.grp) return S.tx.filter((x) => x.grp === t.grp && x.par && indice(x) > i).sort((a, b) => indice(a) - indice(b));
  const out = [];
  const mes = t.m || t.date.slice(0, 7);
  for (let j = i + 1; j <= n; j++) {
    let c = S.tx.filter(
      (x) => !x.grp && x.id !== t.id && x.par === j + '/' + n && x.date === t.date && (x.m || x.date.slice(0, 7)) === addM(mes, j - i)
    );
    if (c.length > 1) c = c.filter((x) => x.d === t.d);
    if (c.length > 1) c = c.filter((x) => x.pay === t.pay);
    if (c.length === 1) out.push(c[0]);
  }
  return out;
}

/**
 * Todos os números do mês. rapido = sem procurar o que ficou atrasado de outros meses
 * (c.atrasados só traz o que foi recebido em m): o saldo é o mesmo, para somar vários meses.
 */
export function calc(m, rapido) {
  const t = inM(m).concat(asTx(m));
  const ent = sum(t.filter((x) => x.k === 'in'));
  const inv = sum(t.filter((x) => x.k === 'inv' && x.v > 0));
  // Dinheiro tirado de uma meta (lançamento negativo): volta para o saldo, sem diminuir o "guardou".
  const ret = -sum(t.filter((x) => x.k === 'inv' && x.v < 0)) || 0;
  const sp = t.filter((x) => x.k === 'fixo' || x.k === 'var');
  const ct = {};
  S.cards.forEach((c) => {
    ct[c.n] = sum(sp.filter((x) => x.pay === c.n));
  });
  // O que foi pago com um vale não sai do seu dinheiro: fica em sp, mas fora de out.
  let out = sum(sp.filter((x) => !(x.pay in ct) && doBolso(x)));
  const vale = sum(sp.filter((x) => !doBolso(x)));
  S.cards.forEach((c) => {
    if (S.cp[m + '|' + c.n]) out += ct[c.n];
  });

  // O que outras pessoas devem: grupos deste mês e atrasados de meses anteriores.
  const grupos = gruposAReceber(m, sp);
  const atrasados = [];
  let rec = 0;
  let pen = 0;
  const recLst = [];
  // Conta o que foi pago em m (de qualquer mês) e devolve se houve algo
  const contarRecebidos = (g) => {
    const l = g.pgs.filter((p) => p.m === m);
    l.forEach((p) => {
      rec += p.v;
      recLst.push({ key: g.key, pg: p.id, w: g.w, v: p.v, as: g.as, nomes: g.nomes, date: p.dt, atrasoDe: g.m === m ? '' : g.m });
    });
    return l.length > 0;
  };
  grupos.forEach((g) => {
    contarRecebidos(g);
    pen += g.aberto;
  });
  (rapido ? mesesRecebidosEm(m) : mesesDivididos(addM(m, -1))).forEach((mm) => {
    gruposAReceber(mm).forEach((g) => {
      if (contarRecebidos(g) || (g.aberto > 0.004 && m <= mesAtual())) atrasados.push(g);
    });
  });
  const oth = {};
  grupos.forEach((g) => {
    oth[g.w] = (oth[g.w] || 0) + g.bruto;
  });

  const dvPag = [];
  (S.dividas || []).forEach((dv) => {
    pagamentosDivida(dv).forEach((pg) => {
      if (pg.m === m && !pg.ac) dvPag.push({ pessoa: dv.pessoa, v: pg.v, dt: pg.dt, id: pg.id, dividaId: dv.id, auto: pg.auto, parc: !!dv.parc });
    });
  });
  const dpx = t.filter((x) => x.k === 'divpag');
  const dvOut = sum(dvPag) + sum(dpx);
  out += dvOut;

  // Abatimentos marcados como "gasto meu": entram nos gastos do mês em que foram feitos,
  // mas não no saldo (o dinheiro que deixou de entrar já está fora do saldo).
  const abg = [];
  Object.keys(S.ab || {}).forEach((key) => {
    abatimentos(key).forEach((a) => {
      if (a.g && (a.dt || '').slice(0, 7) === m) abg.push({ id: a.id, key, w: key.split('|')[1], v: a.v, c: a.c || '', d: a.d || '', dt: a.dt });
    });
  });

  // Entradas fixas ainda não confirmadas neste mês (não entram no saldo)
  const prevLst = previstas(m, t);
  const prev = sum(prevLst);
  // E os gastos fixos ainda não anotados e os lembretes com valor (também fora do saldo e das faturas)
  const gprevLst = gastosPrevistos(m, t).concat(lembretesPrevistos(m));
  const gprev = sum(gprevLst.filter(doBolso));

  let emAberto = 0;
  S.cards.forEach((c) => {
    if (!S.cp[m + '|' + c.n]) emAberto += ct[c.n];
  });

  return {
    ent: ent + rec, inv, out, ret, saldo: ent + rec - out - inv + ret, ct, sp, t, oth, rec, pen, dvPag, dpx, dvOut, emAberto,
    recLst, grupos, atrasados, abg, prevLst, prev, gprevLst, gprev, vale,
  };
}

// ---------------------------------------------------------------------------
// O que outras pessoas devem (gastos divididos e repasses de assinaturas)
//
// Cada "grupo" é o que uma pessoa deve num mês: os gastos divididos manuais
// (chave "AAAA-MM|Nome") ou uma assinatura (chave "AAAA-MM|Nome|idAssinatura").
// O que já foi pago, abatido e o que falta de cada um: src/lib/recebidos.js.
// ---------------------------------------------------------------------------

// Quantos meses para trás o app procura o que não foi recebido (o mesmo em todas as páginas).
const MESES_ATRASO = 120;

const r2 = (v) => Math.round(v * 100) / 100;

export function chaveReceber(m, w, as) {
  return as ? m + '|' + w + '|' + as : m + '|' + w;
}

/**
 * Grupos a receber do mês m.
 * Cada grupo: {key, m, w, as, nomes, itens: [{x, o}], bruto} e o que fecharConta() acrescenta
 * (v = quanto deve, aberto = quanto falta, pgs = pagamentos...).
 */
export function gruposAReceber(m, sp) {
  if (!sp) sp = inM(m).concat(asTx(m)).filter((x) => x.k === 'fixo' || x.k === 'var');
  const G = {};
  const ordem = [];
  sp.forEach((x) => {
    if (x.est) return; // o que voltou para as outras pessoas entra como abatimento (estornos.js)
    ofs(x).forEach((o) => {
      const key = chaveReceber(m, o.w, x.as);
      let g = G[key];
      if (!g) {
        g = G[key] = { key, m, w: o.w, as: x.as || '', nomes: [], itens: [], bruto: 0 };
        ordem.push(key);
      }
      g.itens.push({ x, o });
      g.bruto += o.v;
      if (x.as && g.nomes.indexOf(x.d) < 0) g.nomes.push(x.d);
    });
  });
  // Pagou, mas os gastos foram apagados ou mudaram de mês: o dinheiro entrou, então continua aparecendo.
  (pagosPorMes()[m] || []).forEach((key) => {
    const [, w, as] = key.split('|');
    if (G[key] || as || !S.rc[key]) return;
    G[key] = { key, m, w, as: '', nomes: [], itens: [], bruto: 0 };
    ordem.push(key);
  });
  return ordem.map((key) => fecharConta(G[key]));
}

/** O repasse da pessoa w na assinatura a, no mês m: um grupo como os de cima */
export function repasse(a, w, m, v) {
  const x = { id: 'as:' + a.id + ':' + m, as: a.id, d: a.n };
  return fecharConta({ key: chaveReceber(m, w, a.id), m, w, as: a.id, nomes: [a.n], itens: [{ x, o: { w, v } }], bruto: v });
}

/** Meses até `ate` com algo dividido com alguém, do mais novo ao mais antigo */
export function mesesDivididos(ate) {
  const desde = addM(ate, -MESES_ATRASO + 1);
  const l = new Set();
  S.tx.forEach((t) => (t.os || t.o) && l.add(t.m || t.date.slice(0, 7)));
  Object.keys(pagosPorMes()).forEach((m) => l.add(m));
  (S.assin || []).forEach((a) => {
    if (a.ativo === false || !a.desde) return;
    for (let m = a.desde > desde ? a.desde : desde; m <= ate; m = addM(m, 1)) l.add(m);
  });
  return [...l].filter((m) => m <= ate && m >= desde).sort().reverse();
}

/** Meses anteriores a m com algo que só foi recebido em m */
function mesesRecebidosEm(m) {
  const l = Object.keys(S.rcMes || {})
    .filter((k) => S.rcMes[k] === m)
    .concat(Object.keys(S.rcPg || {}).filter((k) => S.rcPg[k].some((p) => p.m === m)))
    .filter((k) => S.rc[k] && k.slice(0, 7) < m);
  return [...new Set(l.map((k) => k.slice(0, 7)))].sort().reverse();
}

/** Grupos ainda não recebidos até o mês atual, do mais antigo ao mais novo */
export function gruposPendentes() {
  return mesesDivididos(mesAtual()).reverse().flatMap((m) => gruposAReceber(m).filter((g) => g.aberto > 0.004));
}

/**
 * Tudo o que cada pessoa te deve hoje, gastos divididos e assinaturas juntos:
 * { nome: { tot, div, as, it: [{ id, n, par, m, v, abat, pago, as }] } }. O abatimento de um
 * grupo desconta dos primeiros itens dele, então a soma dos itens é sempre o total.
 * pago = quanto deste item a pessoa já pagou.
 */
export function aReceber() {
  const P = {};
  gruposPendentes().forEach((g) => {
    const p = (P[g.w] = P[g.w] || { tot: 0, div: 0, as: 0, it: [] });
    p.tot = r2(p.tot + g.aberto);
    p[g.as ? 'as' : 'div'] = r2(p[g.as ? 'as' : 'div'] + g.aberto);
    let abat = g.desconto;
    g.abertos.forEach((a) => {
      const d = Math.min(abat, a.v);
      abat = r2(abat - d);
      const v = r2(a.v - d);
      if (v > 0.004) p.it.push({ id: g.key + '|' + a.x.id, n: a.x.d, par: a.x.par || '', m: g.m, v, abat: r2(d), pago: r2(a.o.v - a.v), as: g.as });
    });
  });
  return P;
}

/** Junta os itens de mesmo nome: [{ n, as, meses, v }] */
export function porNome(itens) {
  const l = [];
  itens.forEach((x) => {
    let g = l.find((y) => y.n === x.n && !y.as === !x.as);
    if (!g) l.push((g = { n: x.n, as: x.as, meses: [], v: 0 }));
    if (!g.meses.includes(x.m)) g.meses.push(x.m);
    g.v = r2(g.v + x.v);
  });
  return l;
}

/** Mensagem cobrando os itens escolhidos de aReceber()[w].it */
export function mensagemCobrar(w, itens) {
  if (!itens.length) return '';
  const l = porNome(itens);
  const linha = (g) => g.n + ' (' + mesesTxt(g.meses) + '): ' + R(g.v);
  const oi = 'Oi, ' + pnome(w) + '! Passando pra lembrar do ';
  const pix = msgPix() && '\n' + msgPix().trim();
  if (l.length === 1) return oi + 'pagamento de ' + linha(l[0]) + '.' + pix;
  return oi + 'que ficou pendente:\n' + l.map((g) => '• ' + linha(g)).join('\n') + '\nTotal: ' + R(sum(itens)) + '.' + pix;
}

// ---------------------------------------------------------------------------
// Dívidas
// ---------------------------------------------------------------------------

// S.dividas: [{id, pessoa, itens, pagamentos, tipo?, mensal?, dia?, parc?}]
//   tipo: 'emp' (alguém emprestou; padrão quando ausente), 'parc' (parcelado), 'pagou' (pagou por você)
//   itens: [{id, d, v, dt}] o que aumenta a dívida (emp/pagou)
//   pagamentos: [{id, v, dt, m, ps?, ac?}]  ps = meses das parcelas que o pagamento cobre (parc);
//     ac = acerto (abatido do que a pessoa te devia: não sai dinheiro, não entra no Mês)
//   mensal/dia: valor combinado por mês e dia (emp, opcional)
//   parc: {n, v, ini 'AAAA-MM', dia, antes, auto, autoDesde, pegou?}
//     antes = parcelas já pagas antes de cadastrar; auto = lança sozinha a parcela de cada mês
//     (a partir de autoDesde) em "Pagamentos de dívidas".

/** Situação de cada parcela: [{i, m, v, pago: 'antes' | 'auto' | id do pagamento | null}] */
export function parcelas(dv) {
  const p = dv.parc;
  if (!p) return [];
  const l = [];
  for (let i = 0; i < p.n; i++) l.push({ i: i + 1, m: addM(p.ini, i), v: p.v, pago: i < (p.antes || 0) ? 'antes' : null });
  const porMes = {};
  l.forEach((x) => (porMes[x.m] = x));
  dv.pagamentos.forEach((pg) => (pg.ps || []).forEach((m) => porMes[m] && !porMes[m].pago && (porMes[m].pago = pg.id)));
  if (p.auto) {
    // A parcela do mês só conta como paga a partir do dia dela.
    const cur = mesAtual();
    const hj = hoje();
    l.forEach((x) => {
      if (!x.pago && x.m >= (p.autoDesde || '') && (x.m < cur || (x.m === cur && diaNoMes(cur, p.dia) <= hj))) x.pago = 'auto';
    });
  }
  return l;
}

/** Pagamentos da dívida, com as parcelas lançadas sozinhas (auto) */
export function pagamentosDivida(dv) {
  const l = dv.pagamentos.slice();
  if (dv.parc && dv.parc.auto) {
    parcelas(dv).forEach((x) => {
      if (x.pago === 'auto') l.push({ id: 'auto' + x.m, v: x.v, dt: diaNoMes(x.m, dv.parc.dia), m: x.m, ps: [x.m], auto: 1 });
    });
  }
  return l;
}

/**
 * Dívidas atrasadas: parcelas vencidas (de qualquer mês), ou o combinado deste mês que
 * já passou do dia. [{dv, v, meses: ['AAAA-MM'...], dia}]
 */
export function dividasAtrasadas() {
  const hj = hoje();
  const cur = mesAtual();
  const l = [];
  (S.dividas || []).forEach((dv) => {
    const saldo = dividaSaldo(dv);
    if (saldo <= 0.004) return;
    if (dv.parc) {
      const x = parcelas(dv).filter((p) => !p.pago && (dv.parc.dia ? diaNoMes(p.m, dv.parc.dia) < hj : p.m < cur));
      if (x.length) l.push({ dv, v: r2(sum(x)), meses: x.map((p) => p.m), dia: dv.parc.dia || null });
    } else if (dv.tipo !== 'pagou' && dv.mensal > 0 && dv.dia) {
      const vence = diaNoMes(cur, dv.dia);
      const desde = dv.itens.map((i) => i.dt || '').sort()[0] || '';
      const pagou = dv.pagamentos.some((p) => p.m === cur && !p.ac);
      if (vence < hj && desde <= vence && !pagou) l.push({ dv, v: r2(Math.min(dv.mensal, saldo)), meses: [cur], dia: dv.dia });
    }
  });
  return l;
}

/**
 * Dívidas que pedem atenção agora, para a fase "Apagar o fogo":
 *   atrasada = o que já venceu (dividasAtrasadas);
 *   semCombinado = o que falta das dívidas sem valor por mês.
 * Financiamento ou empréstimo em dia não entra.
 */
export function dividasNoFogo() {
  let semCombinado = 0;
  (S.dividas || []).forEach((dv) => {
    const saldo = dividaSaldo(dv);
    if (saldo > 0.004 && !dv.parc && (dv.tipo === 'pagou' || !(dv.mensal > 0))) semCombinado += saldo;
  });
  return { atrasada: r2(sum(dividasAtrasadas())), semCombinado: r2(semCombinado) };
}

/** Quanto a dívida soma no total */
export function dividaTotal(dv) {
  return dv.parc ? dv.parc.n * dv.parc.v : sum(dv.itens);
}

export function dividaSaldo(dv) {
  if (dv.parc) return parcelas(dv).filter((x) => !x.pago).length * dv.parc.v;
  return sum(dv.itens) - sum(dv.pagamentos);
}

// ---------------------------------------------------------------------------
// Assinaturas
// ---------------------------------------------------------------------------

// Campos que podem mudar "a partir de um mês" (o histórico fica em a.prev).
// per: 'ano' = cobra uma vez por ano, no mês mc (1 a 12), e v é o valor do ano. Ausente = todo mês.
export const CFGK = ['v', 'parts', 'eu', 'eupos', 'modo', 'cartao', 'dia', 'per', 'mc'];

/** Configuração da assinatura válida no mês m */
export function cfgFor(a, m) {
  const ps = (a.prev || []).slice().sort((x, y) => (x.ate < y.ate ? -1 : 1));
  for (let i = 0; i < ps.length; i++) {
    // As fotos de antes do plano anual não têm per nem mc: eram mensais
    if (m <= ps[i].ate) return Object.assign({}, a, { per: undefined, mc: undefined }, ps[i].cfg);
  }
  return a;
}

export const ehAnual = (c) => c.per === 'ano';

/** Mês da próxima cobrança anual a partir de m (o próprio m, se é nele) */
const mesAnual = (c, m) => +m.slice(0, 4) + (+m.slice(5) > c.mc ? 1 : 0) + '-' + String(c.mc).padStart(2, '0');

/** Mês da próxima cobrança da assinatura, a partir de m: o próprio m nas mensais */
export function proxCobranca(a, m) {
  const c = cfgFor(a, m);
  return ehAnual(c) ? mesAnual(c, m) : m;
}

/** A assinatura cobra no mês m? (as mensais, sempre) */
export const cobraEm = (a, m) => proxCobranca(a, m) === m;

/** "12 de março", ou "março" sem dia definido */
export const diaMes = (c) => (c.dia ? c.dia + ' de ' : '') + MN[c.mc - 1].toLowerCase();

/** O nome é o do usuário (cadastrado em Ajustes)? */
export function isMe(n) {
  const me = S.me && S.me.nome;
  if (!me) return false;
  const a = norm(n);
  const b = norm(me);
  return a === b || a === b.split(' ')[0];
}

export function meNorm(n) {
  return n === 'Eu' || isMe(n) ? 'Eu' : n;
}

/** Primeiro nome */
export function pnome(w) {
  return String(w).split(' ')[0];
}

/** Participantes na ordem do rodízio, com "Eu" na posição certa */
export function aPeople(a) {
  const l = (a.parts || []).map(meNorm).filter((x, i, ar) => ar.indexOf(x) === i);
  if (a.eu && l.indexOf('Eu') < 0) l.splice(Math.min(Math.max((a.eupos || 1) - 1, 0), l.length), 0, 'Eu');
  return l;
}

/** Quem paga no mês m pela ordem do rodízio (nas anuais, um por ano) */
export function respAuto(a, m) {
  const c = cfgFor(a, m);
  const o = aPeople(c);
  if (!o.length) return '';
  const vez = (x) => (ehAnual(c) ? +mesAnual(c, x).slice(0, 4) : mIdx(x));
  return o[(((vez(m) - vez(a.ini || m)) % o.length) + o.length) % o.length];
}

/** Quem paga no mês m (considera trocas feitas à mão) */
export function respDe(a, m) {
  return meNorm(a.resp && a.resp[m] ? a.resp[m] : respAuto(a, m));
}

/** A assinatura entra nos gastos do mês m? */
export function asAtiva(a, m) {
  return a.ativo !== false && !!a.desde && m >= a.desde && !(a.fim && m >= a.fim) && cobraEm(a, m);
}

/** Quanto você paga de assinaturas nos 12 meses a partir de m: só a sua parte, e no rodízio só os seus meses */
export function assinaturasNoAno(m) {
  let v = 0;
  (S.assin || []).forEach((a) => {
    for (let i = 0; i < 12; i++) if (asAtiva(a, addM(m, i))) v += asCalc(a, addM(m, i)).sua;
  });
  return r2(v);
}

/** Quanto cada um paga da assinatura no mês m */
export function asCalc(a, m) {
  const c = cfgFor(a, m);
  let os = [];
  let r = '';
  if (c.modo === 'rodizio') {
    r = respDe(a, m);
    if (r && r !== 'Eu') os = [{ w: r, v: c.v }];
  } else if (c.modo === 'igual') {
    const pe = aPeople(c);
    if (pe.length) {
      const sh = Math.round((c.v / pe.length) * 100) / 100;
      os = pe.filter((q) => q !== 'Eu').map((q) => ({ w: q, v: sh }));
    }
  }
  const ot = sum(os.map((o) => ({ v: o.v })));
  return { resp: r, os, ot, sua: Math.round((c.v - ot) * 100) / 100, cfg: c };
}

/** Assinaturas como lançamentos do mês m (entram nos gastos fixos) */
export function asTx(m) {
  const out = [];
  (S.assin || []).forEach((a) => {
    if (!asAtiva(a, m)) return;
    const r = asCalc(a, m);
    const c = r.cfg;
    out.push({
      id: 'as:' + a.id + ':' + m, as: a.id, k: 'fixo', date: m + '-' + String(Math.min(c.dia || 1, 28)).padStart(2, '0'), m, d: a.n,
      c: 'Assinaturas', pay: c.cartao || S.defCard || '', par: '', v: c.v, paid: false, os: r.os.length ? r.os : undefined,
    });
  });
  return out;
}

/** Quando a assinatura cobra: { dt, dias que faltam } (null se não tem dia definido) */
export function nextCharge(a) {
  if (!a.dia) return null;
  const hj = hoje();
  const m = ehAnual(a) ? mesAnual(a, mesAtual()) : mesAtual();
  let dt = diaNoMes(m, a.dia);
  if (dt < hj) dt = diaNoMes(addM(m, ehAnual(a) ? 12 : 1), a.dia);
  return { dt, dias: Math.round((new Date(dt + 'T00:00') - new Date(hj + 'T00:00')) / 864e5) };
}

/** Texto do contrato: "contrato de 12 meses: jan/2026 a dez/2026 (faltam 3 meses)" */
export function contrato(a, ym) {
  if (!a.tempo) return 'contrato indeterminado';
  let s = 'contrato de ' + a.tempo + (a.tempo === 1 ? ' mês' : ' meses');
  if (a.cini) {
    const e = mkm(mIdx(a.cini) + a.tempo - 1);
    const f = mIdx(e) - mIdx(ym);
    s += ': ' + lbl(a.cini) + ' a ' + lbl(e) + (f > 0 ? ' (faltam ' + f + (f === 1 ? ' mês' : ' meses') + ')' : f === 0 ? ' (último mês)' : ' (já terminou)');
  }
  return s;
}

/** "jan, fev e mar/2026" */
export function mesesTxt(ms) {
  const ys = {};
  ms.forEach((m) => {
    ys[m.slice(0, 4)] = 1;
  });
  const multi = Object.keys(ys).length > 1;
  const n = ms.map((m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase() + (multi ? '/' + m.slice(2, 4) : ''));
  const t = n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] : n[0];
  return multi ? t : t + '/' + ms[0].slice(0, 4);
}

const venceDia = (dia) => (dia ? ' que vence dia ' + dia : '');

export function msgPix() {
  return S.me && S.me.pix ? ' Pix: ' + S.me.pix : '';
}

/** Mensagem de cobrança de uma assinatura no mês */
export function mensagemCobranca(a, w, ym) {
  const r = asCalc(a, ym);
  const o = r.os.find((q) => q.w === w);
  if (!o) return null;
  const v = repasse(a, w, ym, o.v).aberto;
  return (
    'Oi, ' + pnome(w) + '! Passando pra lembrar do pagamento do ' + a.n + ' (' + lbl(ym) + ')' + venceDia(r.cfg.dia) + '. ' +
    (r.cfg.modo === 'rodizio' ? (ehAnual(r.cfg) ? 'Este ano' : 'Este mês') + ' é a sua vez: ' : 'A sua parte: ') + R(v) + '.' +
    msgPix()
  );
}

// ---------------------------------------------------------------------------
// Jornada (design system Coffree): em qual fase a pessoa está no mês "m".
//   1. Apagar o fogo: o mês fica no vermelho (contando as faturas em aberto)
//      ou há dívida atrasada ou sem valor combinado (veja dividasNoFogo). As dívidas
//      são as de hoje, então só contam no mês atual.
//   2. Coar o mês: no azul, mas ainda sem 3 meses fechados seguidos no azul.
//   3. Encher o pote: 3 ou mais meses fechados seguidos no azul. A meta é
//      guardar/investir 10% das entradas do mês.
// "No azul" = saldo do mês menos as faturas em aberto >= 0. Só conta meses com
// algum lançamento; o mês atual só entra na contagem depois que fecha.
// ---------------------------------------------------------------------------

export const JORNADA_MESES = 3;
export const JORNADA_META = 0.1;

export function jornada(m) {
  const c = calc(m);
  const proj = c.saldo - c.emAberto;
  const fechado = m < mesAtual();
  const fogo = fechado ? { atrasada: 0, semCombinado: 0 } : dividasNoFogo();
  const divida = r2(fogo.atrasada + fogo.semCombinado);

  let seguidos = 0;
  let mm = fechado ? m : addM(m, -1);
  for (let i = 0; i < 60; i++, mm = addM(mm, -1)) {
    const x = mm === m ? c : calc(mm, true);
    if (x.ent < 0.005 && x.out < 0.005 && x.inv < 0.005) break; // mês sem dados
    if (x.saldo - x.emAberto < -0.004) break;
    seguidos++;
  }

  const meta = c.ent * JORNADA_META;
  let fase = 2;
  if (proj < -0.004 || divida > 0.004) fase = 1;
  else if (seguidos >= JORNADA_MESES) fase = 3;
  return { fase, proj, divida, ...fogo, seguidos, guardado: c.inv, meta, ent: c.ent };
}

/**
 * Preços da assinatura ao longo do tempo, a partir de a.prev:
 * [{ de: 'AAAA-MM' | null, ate: 'AAAA-MM' | null, v }] (períodos com o mesmo valor juntos).
 */
export function historicoPreco(a) {
  const ps = (a.prev || []).slice().sort((x, y) => (x.ate < y.ate ? -1 : 1));
  const per = [];
  let ini = a.ini || a.desde || null;
  ps.forEach((p) => {
    per.push({ de: ini, ate: p.ate, v: p.cfg && p.cfg.v != null ? p.cfg.v : a.v, anual: ehAnual(p.cfg || {}) });
    ini = addM(p.ate, 1);
  });
  per.push({ de: ini, ate: null, v: a.v, anual: ehAnual(a) });
  const out = [];
  per.forEach((x) => {
    const l = out[out.length - 1];
    if (l && l.anual === x.anual && Math.abs(l.v - x.v) < 0.005) l.ate = x.ate;
    else out.push({ ...x });
  });
  return out;
}

/** Mudanças de preço: [{ m: mês em que mudou, de, para }] (da mais antiga para a mais nova) */
export function mudancasPreco(a) {
  const h = historicoPreco(a);
  // De mensal para anual (ou o contrário) não é aumento: são valores de períodos diferentes
  return h.slice(1).map((x, i) => (x.anual === h[i].anual ? { m: x.de, de: h[i].v, para: x.v } : null)).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Ano: os 12 meses lado a lado, para a página Ano.
//   estado de cada mês: 'azul' / 'vermelho' (fechado, contando as faturas em aberto),
//   'aberto' (mês atual), 'vazio' (sem lançamentos) ou 'futuro'.
//   meta de guardar: S.ig[mês] quando definida; senão 10% das entradas (a da Jornada).
// ---------------------------------------------------------------------------

export function resumoAno(y) {
  const atual = mesAtual();
  const meses = [];
  const cat = {};
  const catOutros = {}; // de cada categoria, o que era das outras pessoas
  for (let i = 1; i <= 12; i++) {
    const m = y + '-' + String(i).padStart(2, '0');
    const c = calc(m);
    const gastos = sum(c.sp) - c.vale + sum(c.abg);
    const tem = c.ent > 0.004 || c.out > 0.004 || c.inv > 0.004 || gastos + c.vale > 0.004;
    const res = c.saldo - c.emAberto;
    let estado = 'futuro';
    if (m <= atual) estado = !tem ? 'vazio' : m === atual ? 'aberto' : res < -0.004 ? 'vermelho' : 'azul';
    const metaPropria = S.ig && S.ig[m] > 0 ? S.ig[m] : 0;
    const meta = metaPropria || c.ent * JORNADA_META;
    meses.push({ m, ent: c.ent, gastos, vale: c.vale, inv: c.inv, ret: c.ret, dvOut: c.dvOut, res, tem, estado, meta, metaPropria: !!metaPropria, rec: c.rec, outros: sum(c.sp.filter(doBolso).map((x) => ({ v: ovs(x) }))) });
    if (m <= atual) {
      c.sp.concat(c.abg).forEach((x) => {
        const k = x.c || 'Sem categoria';
        cat[k] = (cat[k] || 0) + x.v;
        catOutros[k] = (catOutros[k] || 0) + ovs(x);
      });
    }
  }
  const ate = meses.filter((x) => x.estado !== 'futuro');
  const tot = (k) => ate.reduce((s, x) => s + x[k], 0);
  let seq = 0;
  let melhorSeq = 0;
  meses.forEach((x) => {
    seq = x.estado === 'azul' ? seq + 1 : 0;
    melhorSeq = Math.max(melhorSeq, seq);
  });
  return {
    meses,
    ent: tot('ent'),
    gastos: tot('gastos'),
    vale: tot('vale'),
    inv: tot('inv'),
    ret: tot('ret'),
    dvOut: tot('dvOut'),
    sobra: ate.filter((x) => x.tem).reduce((s, x) => s + x.res, 0),
    fechados: meses.filter((x) => x.estado === 'azul' || x.estado === 'vermelho').length,
    noAzul: meses.filter((x) => x.estado === 'azul').length,
    melhorSeq,
    comDados: ate.filter((x) => x.tem).length,
    rec: tot('rec'),
    outros: tot('outros'),
    cat,
    catOutros,
  };
}

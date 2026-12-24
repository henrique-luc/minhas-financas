// O que cada pessoa já pagou do que te deve (gastos divididos e repasses de assinaturas).
//
// Cada chave é o que uma pessoa deve num mês: "AAAA-MM|Nome" (gastos divididos) ou
// "AAAA-MM|Nome|idAssinatura" (um repasse).
//   S.rc[chave]    data do último pagamento, ou false. É ele que liga: sem ele, nada abaixo vale.
//   S.rcMes[chave] mês em que entrou nas Entradas, quando não é o da chave (pago com atraso)
//   S.rcPg[chave]  os pagamentos: [{ id, dt, m, v, it, pt? }]
//       v  = dinheiro que chegou; dt = o dia ('' = não se sabe); m = mês em que entra nas Entradas
//       it = quanto de cada gasto ele quitou, { idDoLançamento: valor }. Com abatimento, soma mais que v
//       pt = gastos que já estavam na conta e ficaram faltando uma parte, ou tudo: [ids]
//   S.ab[chave]    abatimentos: [{ id, v, d, dt, g?, c?, de?, est? }]. de = chave em que a pessoa pagou a mais;
//       est = id do estorno que devolveu a parte dela (src/lib/estornos.js)
//
// Um gasto que não está em nenhum pagamento foi dividido depois, então fica em aberto. Sem S.rcPg a
// marca vale por tudo o que está na chave: é assim nas assinaturas, em que o repasse é um valor só.
// (Até a 2.16 era assim em tudo; o que já estava marcado virou pagamento em migrar(), no store.js.)

import { S } from './store.js';
import { chaveReceber, gruposAReceber, gruposPendentes } from './calc.js';
import { addM, hoje, mesAtual, mesTexto, sum, uid } from './util.js';

const MIN = 0.004;
const r2 = (v) => Math.round(v * 100) / 100;
const total = (it) => Object.values(it || {}).reduce((s, v) => s + v, 0);

/** Abatimentos de uma chave */
export const abatimentos = (chave) => (S.ab && S.ab[chave]) || [];

/** Tira um abatimento de uma chave. O que ele cobria volta a faltar. */
export function tirarAbatimento(chave, id) {
  const a = abatimentos(chave).find((x) => x.id === id);
  S.ab[chave] = abatimentos(chave).filter((x) => x.id !== id);
  if (!S.ab[chave].length) delete S.ab[chave];
  // Era a parte da pessoa num estorno (estornos.js): ela volta a dever, e o que voltou fica todo para você
  const e = a && a.est && S.tx.find((t) => t.id === a.est);
  if (!e || !e.os) return;
  const w = chave.split('|')[1];
  e.os = e.os.map((o) => (o.w === w ? { w, v: r2(o.v + a.v) } : o)).filter((o) => o.v < -MIN);
  if (!e.os.length) delete e.os;
}

// As chaves com pagamento de cada mês: { AAAA-MM: [chave] }. S.rcPg é trocado inteiro a cada mudança
// (gravarPagamentos), então a lista de um mesmo objeto não muda e pode ser guardada.
const indice = new WeakMap();
export function pagosPorMes() {
  if (!S.rcPg) return {};
  let r = indice.get(S.rcPg);
  if (!r) {
    r = {};
    Object.keys(S.rcPg).forEach((k) => (r[k.slice(0, 7)] = r[k.slice(0, 7)] || []).push(k));
    indice.set(S.rcPg, r);
  }
  return r;
}

function gravarPagamentos(chave, l) {
  const n = { ...S.rcPg };
  if (l && l.length) n[chave] = l;
  else delete n[chave];
  S.rcPg = n;
}

const pagamentosDe = (chave) => (S.rc[chave] && S.rcPg && S.rcPg[chave]) || [];

/** O que a pessoa pagou a mais nesta chave e já virou desconto em outra: [{ chave, a }] */
function descontosDe(chave) {
  const l = [];
  Object.keys(S.ab || {}).forEach((k) => S.ab[k].forEach((a) => a.de === chave && l.push({ chave: k, a })));
  return l;
}

/** Quanto os pagamentos quitaram de cada gasto: { id: valor } */
function quitado(pgs) {
  const q = {};
  pgs.forEach((p) => Object.keys(p.it || {}).forEach((id) => (q[id] = r2((q[id] || 0) + p.it[id]))));
  return q;
}

/** [{ x, v }] -> { id: valor } */
function porId(l) {
  const r = {};
  l.forEach(({ x, v }) => (r[x.id] = r2((r[x.id] || 0) + v)));
  return r;
}

/**
 * Completa um grupo do calc.js ({ key, m, w, as, itens: [{x, o}], bruto }) com o que já foi pago:
 *   abat, v       o abatido e quanto a pessoa deve no total (bruto - abatido)
 *   pago, aberto  quanto já pagou e quanto falta
 *   pgs           os pagamentos, com os gastos que cada um quitou (itens: [{x, o, v}]) e os abatimentos dele (abats)
 *   abertos       o que falta de cada gasto: [{ x, o, v, sit, era }]. sit = 'depois' (dividido depois de um
 *                 pagamento), 'mudou' (estava quitado e mudou de valor; era = o de antes), 'parte' ou '' (nada pago)
 *   desconto      quanto a soma de `abertos` passa de `aberto` (o que foi abatido); abats = esses abatimentos
 *   aMais         quanto pagou além da conta e ainda não virou desconto; descontos = o que já virou
 *   daSobra       o pagamento em que está o que passou da conta
 *   recebido      pagou e não falta nada
 */
export function fecharConta(g) {
  const ab = abatimentos(g.key);
  const marca = S.rc[g.key];
  let pgs = pagamentosDe(g.key);
  g.bruto = r2(g.bruto);
  g.abat = r2(sum(ab));
  g.v = r2(Math.max(0, g.bruto - g.abat));
  if (marca && !pgs.length) {
    pgs = [{ id: '', dt: typeof marca === 'string' ? marca : '', m: (S.rcMes && S.rcMes[g.key]) || g.m, v: g.v, it: porId(g.itens.map(({ x, o }) => ({ x, v: o.v }))) }];
  }

  g.descontos = descontosDe(g.key);
  g.pago = r2(sum(pgs));
  // O que veio de outra conta vale como dinheiro; o que foi descontado em outra deixa de valer aqui.
  const credito = sum(ab.filter((a) => a.de));
  const falta = r2(Math.max(0, g.bruto - g.abat + credito) - credito - g.pago + sum(g.descontos.map((d) => d.a)));
  g.aberto = Math.max(0, falta);
  g.aMais = Math.max(0, -falta);

  // O que falta de cada gasto
  const quit = quitado(pgs);
  const usar = { ...quit };
  g.abertos = g.itens.map(({ x, o }) => {
    const ja = Math.min(o.v, usar[x.id] || 0);
    usar[x.id] = (usar[x.id] || 0) - ja;
    return { x, o, v: r2(o.v - ja) };
  });
  let dif = r2(sum(g.abertos) - g.aberto);
  // Falta mais do que os gastos dizem (um abatimento desfeito, por exemplo): volta a cobrar dos últimos.
  for (let i = g.abertos.length - 1; i >= 0 && dif < -MIN; i--) {
    const a = g.abertos[i];
    const mais = Math.min(-dif, r2(a.o.v - a.v));
    a.v = r2(a.v + mais);
    dif = r2(dif + mais);
  }
  g.desconto = Math.max(0, dif);

  // O que cada pagamento quitou, com o valor de hoje dos gastos
  const resta = g.abertos.map((a) => r2(a.o.v - a.v));
  const fila = ab.slice();
  g.pgs = pgs.map((p) => {
    const tem = { ...p.it };
    const itens = [];
    g.itens.forEach(({ x, o }, i) => {
      const v = r2(Math.min(tem[x.id] || 0, resta[i]));
      if (v <= MIN) return;
      tem[x.id] -= v;
      resta[i] = r2(resta[i] - v);
      itens.push({ x, o, v });
    });
    const abats = [];
    let usa = r2(total(p.it) - p.v);
    while (fila.length && usa > MIN) {
      abats.push(fila[0]);
      usa = r2(usa - fila.shift().v);
    }
    return { ...p, itens, abats };
  });

  const situacao = ({ x, o }) => {
    if (!pgs.length) return '';
    const u = pgs.filter((p) => (p.it && x.id in p.it) || (p.pt || []).includes(x.id)).pop();
    if (!u) return 'depois';
    return !(u.pt || []).includes(x.id) && o.v > quit[x.id] + MIN ? 'mudou' : 'parte';
  };
  g.abertos = g.abertos.filter((a) => a.v > MIN || !pgs.length).map((a) => ({ ...a, sit: situacao(a), era: quit[a.x.id] || 0 }));
  g.abats = fila;
  if (g.pgs.length && g.aberto <= MIN) {
    // Não falta nada: o que foi abatido, ou coberto pela sobra de outro gasto, fica no último pagamento.
    const u = g.pgs[g.pgs.length - 1];
    u.itens = u.itens.concat(g.abertos.map(({ x, o, v }) => ({ x, o, v })));
    u.abats = u.abats.concat(fila);
    g.abertos = [];
    g.abats = [];
    g.desconto = 0;
  }
  const sobra = (p) => p.v + sum(p.abats) - sum(p.itens);
  g.daSobra = g.pgs.reduce((a, p) => (sobra(p) > sobra(a) + MIN ? p : a), g.pgs[g.pgs.length - 1]);
  g.recebido = g.pgs.length > 0 && g.aberto <= MIN;
  return g;
}

export const grupoDe = (chave) => gruposAReceber(chave.slice(0, 7)).find((g) => g.key === chave);

// ---------------------------------------------------------------------------
// Ações: mudam os dados. Quem chama faz o commit().
// ---------------------------------------------------------------------------

/** p = o último pagamento da chave (nada = não recebido) */
function marcar(chave, p) {
  S.rcMes = S.rcMes || {};
  S.rc[chave] = p ? p.dt || true : false;
  if (p && p.m !== chave.slice(0, 7)) S.rcMes[chave] = p.m;
  else delete S.rcMes[chave];
}

function guardar(chave, l) {
  gravarPagamentos(chave, l);
  marcar(chave, l[l.length - 1]);
}

/** Marca como recebido o que falta do grupo, nas Entradas do mês ym */
export function receber(g, ym, dt = hoje()) {
  const l = pagamentosDe(g.key);
  if (g.as && !l.length) marcar(g.key, { dt, m: ym });
  else guardar(g.key, l.concat({ id: uid(), dt, m: ym, v: g.aberto, it: porId(g.abertos) }));
}

/**
 * O que foi descontado em outro mês só vale enquanto a pessoa tiver pago a mais aqui. Se voltou a
 * faltar, tira os descontos (e o app oferece de novo o que sobrar). Devolve os que tirou.
 */
function conferirDescontos(chave) {
  const g = grupoDe(chave);
  return g && g.aberto <= MIN ? [] : tirarDescontos(chave);
}

/** Desfaz os descontos que saíram do que a pessoa pagou a mais nesta chave */
export function tirarDescontos(chave) {
  const l = descontosDe(chave);
  l.forEach((d) => tirarAbatimento(d.chave, d.a.id));
  return l;
}

/** Desfaz um pagamento (id '' = a marca da assinatura). Devolve a função que o traz de volta. */
export function desfazerPagamento(chave, id) {
  const l = pagamentosDe(chave);
  const marca = S.rc[chave];
  const mes = S.rcMes && S.rcMes[chave];
  guardar(chave, l.filter((p) => p.id !== id));
  const descontos = conferirDescontos(chave);
  return () => {
    if (l.length) guardar(chave, l);
    else marcar(chave, { dt: marca, m: mes || chave.slice(0, 7) });
    descontos.forEach((d) => (S.ab[d.chave] = abatimentos(d.chave).concat(d.a)));
    return true;
  };
}

/** O que foi abatido do grupo e os outros pagamentos ainda não usaram */
const abatLivre = (g, outros) => Math.max(0, g.abat - sum(outros.map((x) => ({ v: Math.max(0, total(x.it) - x.v) }))));

/**
 * Reparte v entre os gastos do grupo, na ordem em que foram anotados: primeiro os marcados (ids que a
 * pessoa disse que pagou), depois os que o pagamento p já conhecia. outros = os outros pagamentos.
 * Gasto que ele não conhecia e não coube fica de fora (continua como "anotado depois").
 */
function repartir(g, v, outros, p, marcados = []) {
  const quit = quitado(outros);
  let livre = r2(v + abatLivre(g, outros));
  const conhece = ({ x }) => !p || x.id in (p.it || {}) || (p.pt || []).includes(x.id);
  const vez = (q) => (marcados.includes(q.x.id) ? 0 : conhece(q) ? 1 : 2);
  const it = {};
  const pt = [];
  [0, 1, 2].flatMap((n) => g.itens.filter((q) => vez(q) === n)).forEach((q) => {
    const id = q.x.id;
    const falta = r2(Math.max(0, q.o.v - (quit[id] || 0)));
    if (falta <= MIN) return;
    const x = r2(Math.min(falta, livre));
    livre = r2(livre - x);
    if (x > MIN) it[id] = r2((it[id] || 0) + x);
    if (x < falta - MIN && (x > MIN || conhece(q))) pt.push(id);
  });
  return { it, pt: pt.length ? pt : undefined };
}

/** Quanto falta do grupo se o pagamento id for de v, sem contar o que já foi descontado em outro: > 0 falta, < 0 pagou a mais */
export function faltaCom(g, id, v) {
  const p = g.pgs.find((x) => x.id === id);
  return r2(g.aberto - g.aMais - sum(g.descontos.map((d) => d.a)) + p.v - v);
}

/**
 * Os gastos que o pagamento id pode ter quitado, e quanto de cada um ele quita se for de v:
 * [{ x, cheio, pago }]. Os que outro pagamento já quitou não entram.
 */
export function itensDoPagamento(g, id, v, marcados) {
  const l = pagamentosDe(g.key);
  const outros = l.filter((p) => p.id !== id);
  const quit = quitado(outros);
  const { it } = repartir(g, v, outros, l.find((p) => p.id === id), marcados);
  return g.itens.map(({ x, o }) => ({ x, cheio: r2(o.v - (quit[x.id] || 0)), pago: it[x.id] || 0 })).filter((q) => q.cheio > MIN);
}

/** De quanto é o pagamento id se ele quitar estes gastos inteiros (os de itensDoPagamento), já sem o que foi abatido */
export function valorDosItens(g, id, itens) {
  const outros = pagamentosDe(g.key).filter((p) => p.id !== id);
  return Math.max(0, r2(sum(itens.map((q) => ({ v: q.cheio }))) - abatLivre(g, outros)));
}

/**
 * Muda o valor, o dia e os gastos de um pagamento (o lápis). marcados = ids dos que a pessoa pagou (nada =
 * não mexeu neles). O mês em que o pagamento entra nas Entradas não muda.
 */
export function corrigirPagamento(g, id, { v, dt, marcados }) {
  const l = pagamentosDe(g.key);
  if (!l.length) {
    // Assinatura: a marca basta enquanto a pessoa tiver pago o valor certo.
    const p = { id: uid(), dt, m: g.pgs[0].m, v };
    if (Math.abs(v - g.v) <= MIN) marcar(g.key, p);
    else guardar(g.key, [{ ...p, ...repartir(g, v, []) }]);
    return;
  }
  const outros = l.filter((p) => p.id !== id);
  const igual = (p) => !marcados && Math.abs(p.v - v) <= MIN;
  guardar(g.key, l.map((p) => (p.id !== id ? p : igual(p) ? { ...p, dt } : { ...p, dt, v, ...repartir(g, v, outros, p, marcados) })));
  conferirDescontos(g.key);
}

/**
 * A pessoa w já pagou algo do mês m e agora vai dividir v do gasto `id` (vazio = gasto novo). null = não pagou nada.
 * { pago, dt (do último pagamento), n (quantos), tudo: não devia mais nada, fica: quanto desta parte fica em aberto }
 */
export function seDividir(w, m, id, v) {
  const g = grupoDe(chaveReceber(m, w));
  if (!g || !g.pgs.length) return null;
  const x = { id: id || 'novo' };
  const resto = g.itens.filter((q) => q.x.id !== x.id);
  const conta = (itens) => fecharConta({ key: g.key, m, w, as: '', nomes: [], itens, bruto: sum(itens.map((q) => q.o)) });
  const n = conta(resto.concat({ x, o: { w, v } }));
  const a = n.abertos.find((q) => q.x.id === x.id);
  return { pago: g.pago, dt: g.pgs[g.pgs.length - 1].dt, n: g.pgs.length, tudo: conta(resto).aberto <= MIN, fica: a ? r2(Math.min(a.v, n.aberto)) : 0 };
}

/** "Já me pagou esta parte também": soma a parte de w no gasto t ao último pagamento do mês dele */
export function incluirNoPagamento(t, w) {
  const chave = chaveReceber(t.m || t.date.slice(0, 7), w);
  const l = pagamentosDe(chave);
  const g = l.length ? grupoDe(chave) : null;
  const a = g && g.abertos.find((q) => q.x.id === t.id);
  if (!a) return;
  const u = l[l.length - 1];
  const pt = (u.pt || []).filter((id) => id !== t.id);
  guardar(chave, l.slice(0, -1).concat({
    ...u, v: r2(u.v + Math.min(a.v, g.aberto)), it: { ...u.it, [t.id]: r2((u.it[t.id] || 0) + a.v) }, pt: pt.length ? pt : undefined,
  }));
}

/**
 * Onde descontar o que a pessoa pagou a mais no grupo: { chave, m, v }. Primeiro no que ela já deve
 * (do mais antigo ao mais novo); sem nada em aberto, no próximo mês que ela ainda não pagou.
 */
export function ondeDescontar(g, valor = g.aMais) {
  const deve = gruposPendentes().find((x) => x.w === g.w && x.as === g.as && x.key !== g.key);
  if (deve) return { chave: deve.key, m: deve.m, v: r2(Math.min(valor, deve.aberto)) };
  const ini = [addM(g.m, 1), mesAtual()].sort()[1];
  for (let i = 0; i < 12; i++) {
    const m = addM(ini, i);
    const chave = chaveReceber(m, g.w, g.as);
    const x = gruposAReceber(m).find((y) => y.key === chave);
    if (x ? x.aberto > MIN : !g.as) return { chave, m, v: valor }; // assinatura: só no mês em que é a vez da pessoa
  }
  return { chave: chaveReceber(ini, g.w), m: ini, v: valor };
}

/** Desconta o que a pessoa pagou a mais. Não mexe nas Entradas: o dinheiro já entrou. Devolve ondeDescontar(g). */
export function descontar(g) {
  const x = ondeDescontar(g);
  S.ab = S.ab || {};
  S.ab[x.chave] = abatimentos(x.chave).concat({ id: uid(), v: x.v, d: 'pagou a mais em ' + mesTexto(g.m), dt: hoje(), de: g.key });
  return x;
}

/**
 * O mês passou e a pessoa não devia tanto quanto o desconto (ou não devia nada): o que sobrou segue para o
 * próximo, para não se perder. Quem pagou aquele mês tem o botão na linha do pagamento. Devolve se mudou algo.
 */
export function levarDescontos() {
  let levou = false;
  Object.keys(S.ab || {}).forEach((chave) => {
    const [m, w, as = ''] = chave.split('|');
    const l = abatimentos(chave).filter((a) => a.de);
    if (!l.length || m >= mesAtual()) return;
    const g = grupoDe(chave);
    if (g && g.pgs.length) return;
    let sobra = g ? g.aMais : sum(l);
    l.reverse().forEach((a) => {
      let v = r2(Math.min(sobra, a.v));
      if (v <= MIN) return;
      levou = true;
      sobra = r2(sobra - v);
      a.v = r2(a.v - v);
      if (a.v <= MIN) tirarAbatimento(chave, a.id);
      while (v > MIN) {
        const x = ondeDescontar({ key: chave, m, w, as }, v);
        S.ab[x.chave] = abatimentos(x.chave).concat({ ...a, id: uid(), v: x.v });
        v = r2(v - x.v);
      }
    });
  });
  return levou;
}

// ---------------------------------------------------------------------------
// Juntar duas pessoas (ajustes.js)
// ---------------------------------------------------------------------------

/** Antes de juntar: marca que vai se somar a um pagamento precisa dizer o que foi pago. Nas assinaturas, a marca basta. */
export function detalharMarcas(a, b) {
  Object.keys(S.rc).forEach((k) => {
    const [m, w, as] = k.split('|');
    if (!S.rc[k] || (w !== a && w !== b) || pagamentosDe(k).length) return;
    if (as && !pagamentosDe(chaveReceber(m, w === a ? b : a, as)).length) return;
    const g = grupoDe(k);
    guardar(k, g ? g.pgs.map(({ dt, m: mes, v, it }) => ({ id: uid(), dt, m: mes, v, it })) : []);
  });
}

/** Passa o que foi pago na chave `de` para a chave `para`. O que era da outra pessoa e não foi pago fica em aberto. */
export function moverRecebidos(de, para) {
  const l = pagamentosDe(para).concat(pagamentosDe(de)).sort((x, y) => (x.dt < y.dt ? -1 : x.dt > y.dt ? 1 : 0));
  const mes = (S.rcMes && S.rcMes[de]) || de.slice(0, 7);
  if (l.length) guardar(para, l);
  else if (!(para in S.rc)) marcar(para, S.rc[de] ? { dt: S.rc[de], m: mes } : null);
  else if (!S.rc[para] || !S.rc[de]) marcar(para); // assinatura dos dois: só vale se os dois repassaram
  gravarPagamentos(de);
  delete S.rc[de];
  if (S.rcMes) delete S.rcMes[de];
}

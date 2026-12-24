// Estorno: dinheiro que voltou de uma compra (devolução, cobrança errada, cashback). É um lançamento
// de gasto com valor NEGATIVO, no mês em que o dinheiro voltou: a fatura, a categoria e o total do
// mês diminuem, e ele não conta como entrada.
//
// tx.est = a compra que voltou: o id dela ou, se é parcelada, o grp das parcelas. 1 = "Outra compra"
//   (cashback, ou uma compra que não está no app).
// tx.os no estorno = a parte das outras pessoas no que voltou, negativa. Anda sempre junto de um
//   abatimento em S.ab['mês da compra|pessoa'] = { id, v, d, dt, est: id do estorno }, que diminui o
//   que ela te deve. Quem monta os grupos a receber (calc.js) pula os estornos, para não contar duas vezes.

import { S } from './store.js';
import { calc, chaveReceber, formasPagamento, ofs } from './calc.js';
import { mesAoEditar, mesDaCompra } from './faturas.js';
import { totaisPorCategoria } from './limites.js';
import { abatimentos, grupoDe } from './recebidos.js';
import { acharVale, compraNoVale, ehVale, vdDaCompra } from './vales.js';
import { R, addM, arrumarData, br, ev, hoje, mesAtual, sum, uid } from './util.js';

const MIN = 0.004;
const MESES = 6; // até quantos meses atrás uma compra aparece na lista
export const OUTRA = 'outra';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);
const ehCompra = (t) => (t.k === 'var' || t.k === 'fixo') && !t.est && t.v > 0;
const vezes = (t) => (t.par ? +t.par.split('/')[1] || 1 : 0);
/** A mesma para todas as parcelas de uma compra (as mais antigas não têm grp) */
const chaveDe = (t) => (t.par ? t.grp || [t.d, t.date, t.pay, vezes(t)].join('|') : t.id);

/** { id, t (o lançamento, ou a primeira parcela), itens, d, date, pay, c, k, n (parcelas, 0 = à vista), total, voltou, resta } */
function montar(id, itens, estornos) {
  const t = itens[0];
  const n = vezes(t);
  const total = n && itens.length < n ? r2(n * t.v) : r2(sum(itens)); // parcela apagada ou de antes do app: vale a compra inteira
  const voltou = r2(-sum(estornos.filter((e) => e.est === id)));
  return { id, t, itens, d: t.d, date: t.date, pay: t.pay || '', c: t.c || '', k: t.k, n, total, voltou, resta: r2(total - voltou) };
}

const estornosMenos = (menos) => S.tx.filter((t) => t.est && t.id !== menos);

/** A compra de um estorno, pelo que está em tx.est (null = não está mais no app). menos = estorno que não conta no que já voltou */
export function acharCompra(id, menos) {
  if (!id || id === 1 || id === OUTRA) return null;
  const itens = S.tx.filter((t) => ehCompra(t) && chaveDe(t) === id);
  return itens.length ? montar(id, itens, estornosMenos(menos)) : null;
}

/** A compra de que o lançamento t faz parte (null = entrada, assinatura, estorno...) */
export const compraDe = (t) => (ehCompra(t) && !t.as ? acharCompra(chaveDe(t)) : null);

/** Os estornos já anotados da compra x */
export const estornosDe = (x) => S.tx.filter((t) => t.est === x.id);

/**
 * As compras que podem ter voltado: as dos últimos meses, da mais nova à mais antiga, sem as que já voltaram
 * inteiras. sempre = id de uma que aparece mesmo assim; menos = o estorno que está sendo corrigido.
 */
export function comprasParaEstorno(sempre, menos) {
  const hj = hoje();
  const desde = addM(mesAtual(), -MESES) + '-01';
  const G = new Map();
  S.tx.forEach((t) => {
    if (!ehCompra(t)) return;
    const id = chaveDe(t);
    if (id !== sempre && (t.date < desde || t.date > hj)) return;
    if (G.has(id)) G.get(id).push(t);
    else G.set(id, [t]);
  });
  const estornos = estornosMenos(menos);
  return [...G].map(([id, itens]) => montar(id, itens, estornos))
    .filter((x) => x.id === sempre || x.resta > MIN)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/**
 * De quem é o que voltou, quando a compra era dividida: [{ w, v, cheia, meses: [{ m, v }], pagou }].
 * v = a parte da pessoa em `valor`, na proporção da compra; meses = onde ela deve isso (um por parcela);
 * pagou = ela já pagou, então o que voltou fica como "pagou a mais".
 */
export function partesDoEstorno(x, valor) {
  const P = {};
  x.itens.forEach((t) => ofs(t).forEach((o) => (P[o.w] = P[o.w] || []).push({ m: mesDe(t), v: o.v })));
  const f = Math.min(1, valor / x.total);
  // Arredonda a soma, e não uma por uma: assim as partes nunca passam do que voltou por um centavo
  let soma = 0;
  let foi = 0;
  return Object.keys(P).map((w) => {
    const cheia = sum(P[w]);
    soma += cheia * f;
    const v = r2(soma - foi);
    foi = r2(foi + v);
    let s = 0;
    let q = 0;
    const meses = P[w].map((y) => {
      s += y.v;
      const parte = r2((s * v) / cheia - q);
      q = r2(q + parte);
      return { m: y.m, v: parte };
    }).filter((y) => y.v > MIN);
    const pagou = meses.some((y) => {
      const g = grupoDe(chaveReceber(y.m, w));
      return !!g && g.pago > MIN && g.aberto < y.v - MIN;
    });
    return { w, v, cheia: r2(cheia), meses, pagou };
  }).filter((p) => p.v > MIN);
}

/** Refaz os abatimentos do estorno e, a partir de e.os. Se ele saiu da lista ou não desconta de ninguém, só tira. */
function acertarDescontos(e) {
  const x = e.os && S.tx.includes(e) ? acharCompra(e.est) : null;
  const novo = {};
  if (x) {
    partesDoEstorno(x, -e.v).filter((p) => e.os.some((o) => o.w === p.w)).forEach((p) =>
      p.meses.forEach((y) => {
        const k = chaveReceber(y.m, p.w);
        novo[k] = r2((novo[k] || 0) + y.v);
      })
    );
  }
  const dados = (v) => ({ v, d: 'estorno de ' + e.d, dt: e.date, est: e.id });
  Object.keys(S.ab || {}).forEach((k) => {
    if (!S.ab[k].some((a) => a.est === e.id)) return;
    // No mesmo lugar da lista: a ordem diz qual pagamento usou cada abatimento
    S.ab[k] = S.ab[k].map((a) => (a.est !== e.id ? a : k in novo ? { ...a, ...dados(novo[k]) } : null)).filter(Boolean);
    delete novo[k];
    if (!S.ab[k].length) delete S.ab[k];
  });
  Object.keys(novo).forEach((k) => {
    S.ab = S.ab || {};
    S.ab[k] = abatimentos(k).concat({ id: uid(), ...dados(novo[k]) });
  });
}

const ligarPartes = (e, partes) => {
  if (partes.length) e.os = partes.map((p) => ({ w: p.w, v: -p.v }));
  else delete e.os;
};

const acertarVale = (e) => {
  // De antes do saldo informado: ele já contava com o que voltou
  const vd = vdDaCompra(e.pay, e.date, { t: e, desconta: false });
  if (vd === undefined) delete e.vd;
  else e.vd = vd;
};

/**
 * Anota o estorno, ou muda o que tem este id. compra = o id dela em comprasParaEstorno() ou OUTRA (aí valem d e c).
 * v = quanto voltou (positivo); descontar = a parte das outras pessoas sai do que elas te devem.
 */
export function gravarEstorno({ id, compra, v, dt, m, d, c, pay, descontar = true }) {
  const x = acharCompra(compra, id);
  if (x && x.n && !x.t.grp) {
    x.id = uid(); // parcelas antigas: liga todas, para o estorno saber de quais é
    x.itens.forEach((t) => (t.grp = x.id));
  }
  let e = id && S.tx.find((t) => t.id === id);
  if (!e) S.tx.push((e = { id: uid(), k: 'var', par: '', paid: false }));
  Object.assign(e, x ? { k: x.k, d: x.d, c: x.c, est: x.id } : { k: 'var', d, c, est: 1 }, { date: dt, m, pay, v: -v });
  ligarPartes(e, x && descontar ? partesDoEstorno(x, v) : []);
  acertarVale(e);
  acertarDescontos(e);
  return e;
}

/** A compra t mudou (nome, categoria, cartão, divisão, mês, ou saiu uma parcela): os estornos dela acompanham. eraPay = o cartão de antes */
export function acertarEstornos(t, eraPay = t.pay) {
  if (!S.tx.some((e) => e.est && e.est !== 1)) return;
  const x = compraDe(t);
  if (!x) return;
  estornosDe(x).forEach((e) => {
    Object.assign(e, { d: x.d, c: x.c });
    if (e.pay === eraPay && t.pay !== eraPay) {
      e.m = mesAoEditar(e, { date: e.date, pay: t.pay, k: x.k });
      e.pay = t.pay;
      acertarVale(e);
    }
    e.k = x.k;
    if (e.os) ligarPartes(e, partesDoEstorno(x, -e.v));
    acertarDescontos(e);
  });
}

/** Os estornos que perdem o sentido se o lançamento t for apagado: os da compra dele, a não ser que fiquem outras parcelas */
export function estornosSoDe(t) {
  const x = compraDe(t);
  return x && x.itens.length === 1 ? estornosDe(x) : [];
}

/** Depois de apagar ou trazer de volta: os abatimentos seguem os estornos da lista, e os da compra seguem o que restou dela */
export function conferirEstornos(l) {
  l.forEach((t) => {
    if (t.est) return acertarDescontos(t);
    const resto = t.par && S.tx.find((q) => ehCompra(q) && chaveDe(q) === chaveDe(t));
    if (resto) acertarEstornos(resto);
  });
}

// ---------------------------------------------------------------------------
// O formulário (em Novo lançamento e na janela própria)
// ---------------------------------------------------------------------------

/** O que já vem preenchido. f = { compra: '' | OUTRA | id, para ('' = para onde a compra foi paga), v, dt, mes, d, c, descontar } */
export function formDoEstorno(e) {
  const x = acharCompra(e.est, e.id);
  const m = mesDe(e);
  return {
    compra: x ? x.id : OUTRA, para: e.pay, v: (-e.v).toFixed(2).replace('.', ','), dt: e.date, mes: m === mesDaCompra(e.pay, e.date) ? '' : m,
    d: e.d, c: e.c || '', descontar: !x || !!e.os || !partesDoEstorno(x, -e.v).length,
  };
}

/**
 * Lê o formulário: { x (a compra ou null), outra, pay, data, sugerido, destino, v, partes, erro }.
 * id = o estorno que está sendo corrigido; erro = o que falta para poder anotar ('' = nada).
 */
export function lerEstorno(f, id) {
  const outra = f.compra === OUTRA;
  const x = outra ? null : acharCompra(f.compra, id);
  const pays = formasPagamento();
  const pay = f.para || (x ? x.pay : [f.pay, S.defCard].find((n) => pays.includes(n)) || pays[0]);
  const data = arrumarData(f.dt || hoje());
  const sugerido = data ? mesDaCompra(pay, data) : mesAtual();
  const v = ev(f.v);
  let erro = '';
  if (!outra && !x) erro = 'Escolha qual compra voltou.';
  else if (!data) erro = 'Confira o ano da data.';
  else if (outra && !(f.d || '').trim()) erro = 'Preencha a descrição, como cashback.';
  else if (!(v > 0)) erro = 'Informe quanto voltou.';
  else if (x && v > x.resta + MIN) erro = x.voltou > MIN ? 'Dessa compra só falta voltar ' + R(x.resta) + '.' : 'Voltou mais do que a compra, que foi de ' + R(x.total) + '? Confira o valor.';
  else if (x && data < x.date) erro = 'O dia em que voltou é de antes da compra, que foi em ' + br(x.date) + '.';
  return { x, outra, pay, data, sugerido, destino: (!ehVale(pay) && f.mes) || sugerido, v, partes: x && v > 0 ? partesDoEstorno(x, v) : [], erro };
}

/** Grava o que lerEstorno() leu. Devolve o lançamento */
export const anotarEstorno = (f, r, id) =>
  gravarEstorno({ id, compra: r.x ? r.x.id : OUTRA, v: r.v, dt: r.data, m: r.destino, d: (f.d || '').trim(), c: f.c || '', pay: r.pay, descontar: f.descontar !== false });

/**
 * O que o estorno muda no mês m: { fatura: { antes, depois } | null, cat: { antes, depois } | null, vale: { muda, desde, fica } | null }.
 * id = o estorno que está sendo corrigido, que conta como se ainda não existisse.
 */
export function previaEstorno({ v, m, dt, pay, c, id }) {
  const k = calc(m, true);
  const e = id && S.tx.find((t) => t.id === id);
  const dele = (igual) => (e && mesDe(e) === m && igual ? -e.v : 0);
  const muda = (antes) => ({ antes: r2(antes), depois: r2(antes - v) });
  const vale = acharVale(pay);
  const nv = vale && compraNoVale(vale, dt, { t: e, desconta: false });
  return {
    fatura: S.cards.some((y) => y.n === pay) ? muda(k.ct[pay] + dele(e && e.pay === pay)) : null,
    cat: c ? muda((totaisPorCategoria(k).cat[c] || 0) + dele(e && e.c === c)) : null,
    vale: nv ? { muda: nv.muda, desde: nv.desde, fica: r2((nv.tem || 0) + v) } : null,
  };
}

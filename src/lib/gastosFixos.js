// Gastos fixos (aluguel, luz, internet): aparecem como "previstos" nos meses
// seguintes até você anotar que pagou. O previsto não entra no saldo nem na fatura.
//
// S.gasFixos = [{ id, d, v, dia, c, pay, ini: 'AAAA-MM', fim?: 'AAAA-MM' }]
//   ini/fim = primeiro e último mês, como em S.entFixas (entradasFixas.js). Fica numa lista
//   separada para uma versão antiga do app não mostrar o aluguel como dinheiro a receber.
//   so: 1 = "Gasto que vem", de uma vez só (IPVA, matrícula): ini e fim são o mesmo mês.
//     dd: 1 = a pessoa escolheu o dia (sem dd, o dia 1 é só para preencher: não tem data).
// S.entPulo['AAAA-MM|id'] = 1  -> não aparece previsto naquele mês (o mesmo mapa das entradas).
// tx.ef = id do gasto fixo de onde o lançamento veio (ou que ele criou).
// tx.pt = id do lançamento de que este é o resto: a compra passou do saldo do vale (vales.js).
// S.gasPerg = 1  -> a pergunta da primeira vez ("Quais se repetem?") já foi respondida.

import { S } from './store.js';
import { addM, mesAtual, norm, sum, uid } from './util.js';
import { mesDaCompra, mesSugerido } from './faturas.js';
import { acharLembrete } from './lembretes.js';
import { anotarEmPartes } from './vales.js';

const r2 = (v) => Math.round(v * 100) / 100;
const mesDe = (t) => t.m || t.date.slice(0, 7);
const ehGasto = (t) => t.k === 'fixo' || t.k === 'var';

export function gastoFixo(id) {
  return (S.gasFixos || []).find((e) => e.id === id);
}

/** O lançamento é de um gasto fixo que ainda repete depois do mês dele? */
export function gastoRepete(t) {
  const e = t.ef && gastoFixo(t.ef);
  return !!e && !e.so && (!e.fim || e.fim > mesDe(t));
}

/** Guarda um gasto de uma vez só, previsto no mês m, com ou sem dia (id: muda um que já existe) */
export function gastoQueVem({ id, d, v, m, pay, c, dia }) {
  S.gasFixos = S.gasFixos || [];
  let e = id && gastoFixo(id);
  if (!e) S.gasFixos.push((e = { id: uid(), so: 1 }));
  Object.assign(e, { d, v, pay, c, ini: m, fim: m, dia: dia || 1 });
  if (dia) e.dd = 1;
  else delete e.dd;
  return e;
}

/** Apaga um gasto que vem (se já foi anotado, o lançamento continua) */
export function apagarGastoQueVem(id) {
  S.gasFixos = (S.gasFixos || []).filter((e) => e.id !== id);
}

/** Já existe uma conta com esse nome que se repete todo mês? */
export const contaRepete = (nome) => (S.gasFixos || []).some((e) => !e.so && (!e.fim || e.fim >= mesAtual()) && norm(e.d) === norm(nome));

/** Contas que se repetem, criadas de uma vez (sem lançar nada): l = [{ d, v, dia, c, pay }], previstas do mês ini em diante */
export function criarContas(l, ini) {
  S.gasFixos = (S.gasFixos || []).concat(l.map(({ d, v, dia, c, pay }) => ({ id: uid(), ini, d, v, dia, c, pay })));
}

/** O último lançamento desse gasto fixo antes do mês m (sem m: o último de todos) */
function ultimo(id, m) {
  return S.tx.filter((t) => t.ef === id && (!m || mesDe(t) < m)).reduce((a, t) => (!a || mesDe(t) >= mesDe(a) ? t : a), null);
}

/** Liga ou desliga a repetição a partir de um gasto. mudarDia: o dia previsto segue a data dele. */
export function repetirGasto(t, repetir, mudarDia = true) {
  S.gasFixos = S.gasFixos || [];
  const m = mesDe(t);
  let e = t.ef && gastoFixo(t.ef);
  if (repetir) {
    const novo = !e;
    if (novo) {
      e = { id: uid(), ini: addM(m, 1) };
      S.gasFixos.push(e);
      t.ef = e.id;
    }
    // Mexer num mês antigo não muda o que vale daqui para a frente.
    const u = ultimo(e.id);
    if (!u || u === t || mesDe(u) <= m) {
      Object.assign(e, { d: t.d, v: t.v, c: t.c || '', pay: t.pay || '' });
      if (novo || mudarDia || !e.dia) e.dia = +t.date.slice(8, 10) || 1;
    }
    delete e.fim;
    delete e.so;
    if (e.ini > addM(m, 1)) e.ini = addM(m, 1);
  } else if (e && (!e.fim || e.fim > m)) {
    e.fim = m;
  }
}

/** Data da cobrança do dia `dia` que cai no mês m (no cartão pode ser de um mês antes: vale a fatura) */
function dataPrevista(m, dia, pay) {
  const em = (x) => {
    const [y, mo] = x.split('-').map(Number);
    return x + '-' + String(Math.min(dia || 1, new Date(y, mo, 0).getDate())).padStart(2, '0');
  };
  for (let i = 0; i <= 2; i++) {
    const dt = em(addM(m, -i));
    if (mesDaCompra(pay, dt) === m) return dt;
  }
  return em(m);
}

/** Divisão do último mês, na mesma proporção quando o valor muda */
export function divisaoPara(p, v) {
  if (!p.os.length || !(p.v > 0)) return [];
  if (Math.abs(p.v - v) < 0.005) return p.os.map((o) => ({ ...o }));
  return p.os.map((o) => ({ w: o.w, v: r2((o.v / p.v) * v) }));
}

/** O gasto inteiro: quando o vale não cobriu tudo, soma o lançamento com o resto dele */
function inteiro(t) {
  const l = [t, ...S.tx.filter((x) => x.pt === t.id)];
  if (l.length < 2) return t;
  const os = {};
  l.forEach((x) => (x.os || []).forEach((o) => (os[o.w] = r2((os[o.w] || 0) + o.v))));
  return { ...t, v: r2(sum(l)), os: Object.keys(os).map((w) => ({ w, v: os[w] })) };
}

/**
 * Gastos previstos do mês m, até anotar ou pular: [{id, d, v, c, pay, os, dia, date, m, so, sd}].
 * sd = de uma vez só e sem dia escolhido.
 * O valor, a categoria, o pagamento e a divisão vêm do último mês anotado. Um gasto
 * anotado à mão com o mesmo nome conta como pago, e um mês que já passou sem nenhum
 * lançamento não cobra nada.
 */
export function gastosPrevistos(m, lancamentosDoMes) {
  if (!(S.gasFixos || []).length) return [];
  if (m < mesAtual() && !lancamentosDoMes.some((t) => !t.as)) return [];
  const pulo = S.entPulo || {};
  return S.gasFixos
    .filter((e) => m >= e.ini && (!e.fim || m <= e.fim) && !pulo[m + '|' + e.id] && !(e.so && ultimo(e.id)))
    .map((e) => ({ e, b: inteiro(ultimo(e.id, m) || e) }))
    .filter(({ e, b }) => !lancamentosDoMes.some((t) => t.ef === e.id || (ehGasto(t) && !t.as && !t.par && !t.ef && !t.pt && !t.est && norm(t.d) === norm(b.d))))
    .map(({ e, b }) => ({
      id: e.id, d: b.d, v: b.v, c: b.c || '', pay: b.pay || '', os: b.os || (b.o ? [b.o] : []),
      dia: e.dia, date: dataPrevista(m, e.dia, b.pay), m, so: e.so, sd: e.so && !e.dd ? 1 : undefined,
    }));
}

/** Em que mês fica o gasto previsto p: no que estava previsto. Lembrete não é conta do mês: segue a data, ou a fatura */
export const mesDoPrevisto = (p, date, pay) => (p.lem ? mesSugerido('fixo', pay, date) : p.m);

/** O lançamento do gasto previsto p (de um lembrete também: p.lem, lembretes.js) */
export function previstoPago(p, { v, date, pay, vd, c }) {
  const os = divisaoPara(p, v);
  return {
    id: uid(), k: 'fixo', date, m: mesDoPrevisto(p, date, pay), d: p.d, c: c || p.c, pay, par: '', v, paid: false,
    ...(p.lem ? { lem: p.lem.id + '|' + p.lem.vez } : { ef: p.id }),
    os: os.length ? os : undefined, vd,
  };
}

/** Anota o gasto previsto p como pago. partes = [{ pay, v }] quando o vale não cobriu tudo */
export function pagarPrevisto(p, pago, partes) {
  const { v, pay } = pago;
  const t = previstoPago(p, pago);
  if (partes) anotarEmPartes(t, partes);
  else S.tx.push(t);
  if (p.lem) {
    const e = acharLembrete(p.lem.id);
    if (e && e.rep) e.v = v; // o valor novo vale para as próximas vezes
    return t;
  }
  // É o mais novo desse gasto: o valor e o pagamento dele valem daqui para a frente.
  if (mesDe(ultimo(p.id)) === p.m) Object.assign(gastoFixo(p.id), { v, pay });
  return t;
}

/**
 * Gasto fixo anotado à mão com o mesmo nome de um previsto do mês: é ele. Liga os dois,
 * para o valor novo valer no mês seguinte e não nascer uma repetição dobrada.
 */
export function ligarAoPrevisto(t) {
  const m = mesDe(t);
  const p = gastosPrevistos(m, S.tx.filter((x) => mesDe(x) === m)).find((x) => norm(x.d) === norm(t.d));
  if (p) t.ef = p.id;
  return !!p && !p.so;
}

/** Faz repetir os gastos escolhidos na pergunta da primeira vez, só do mês atual em diante. */
export function repetirEscolhidos(l) {
  l.forEach((t) => {
    repetirGasto(t, true);
    const e = gastoFixo(t.ef);
    if (e.ini < mesAtual()) e.ini = mesAtual();
  });
}

/**
 * Para a pergunta da primeira vez: gastos fixos anotados nos últimos 3 meses que ainda
 * não repetem, um por nome (o mais novo). [{t, marcado}] marcado = apareceu neste mês ou no anterior.
 */
export function candidatosARepetir() {
  const cur = mesAtual();
  const desde = addM(cur, -2);
  const por = {};
  S.tx.forEach((t) => {
    const m = mesDe(t);
    if (t.k !== 'fixo' || t.par || t.pt || t.est || !t.d || m < desde || m > cur) return;
    const n = norm(t.d);
    if (!por[n] || m >= mesDe(por[n])) por[n] = t;
  });
  const jaRepete = new Set((S.gasFixos || []).map((e) => norm(e.d)));
  return Object.keys(por)
    .filter((n) => !por[n].ef && !jaRepete.has(n))
    .map((n) => ({ t: por[n], marcado: mesDe(por[n]) >= addM(cur, -1) }))
    .sort((a, b) => b.t.v - a.t.v);
}

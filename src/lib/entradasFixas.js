// Entradas fixas (ex.: salário): aparecem como "previstas" nos meses seguintes
// até você confirmar que recebeu.
//
// S.entFixas = [{ id, d, v, dia, ini: 'AAAA-MM', fim?: 'AAAA-MM' }]
//   ini = primeiro mês em que aparece prevista; fim = último mês (depois disso para de repetir).
// S.entPulo['AAAA-MM|id'] = 1  -> não aparece prevista naquele mês.
// tx.ef = id da entrada fixa de onde o lançamento veio (ou que ele criou).

import { S } from './store.js';
import { addM, mesAtual, norm, uid } from './util.js';

const mesDe = (t) => t.m || t.date.slice(0, 7);

export function entradaFixa(id) {
  return (S.entFixas || []).find((e) => e.id === id);
}

/** O lançamento é de uma entrada fixa que ainda repete depois do mês dele? */
export function repeteTodoMes(t) {
  const e = t.ef && entradaFixa(t.ef);
  return !!e && (!e.fim || e.fim > mesDe(t));
}

/** "Chegou": anota a entrada prevista p nas Entradas */
export function confirmarPrevista(p, date = p.date) {
  S.tx.push({ id: uid(), k: 'in', date, m: p.date.slice(0, 7), d: p.d, c: '', pay: '', par: '', v: p.v, paid: false, ef: p.id });
}

/** Liga ou desliga a repetição a partir de um lançamento de entrada */
export function definirRepeticao(t, repetir) {
  S.entFixas = S.entFixas || [];
  const m = mesDe(t);
  const dia = +t.date.slice(8, 10) || 1;
  let e = t.ef && entradaFixa(t.ef);
  if (repetir) {
    if (!e) {
      e = { id: uid(), ini: addM(m, 1) };
      S.entFixas.push(e);
      t.ef = e.id;
    }
    e.d = t.d;
    e.v = t.v;
    e.dia = dia;
    delete e.fim;
    if (e.ini > addM(m, 1)) e.ini = addM(m, 1);
  } else if (e && (!e.fim || e.fim > m)) {
    e.fim = m;
  }
}

/**
 * Entradas previstas do mês m, até confirmar ou pular. Num mês que já passou, a que
 * foi anotada à mão com o mesmo nome conta como confirmada, e mês sem nenhum
 * lançamento (nunca usado, ou apagado) não cobra nada.
 */
export function previstas(m, lancamentosDoMes) {
  if (m < mesAtual() && !lancamentosDoMes.some((t) => !t.as)) return [];
  const pulo = S.entPulo || {};
  const anotada = (e) => m < mesAtual() && lancamentosDoMes.some((t) => t.k === 'in' && norm(t.d) === norm(e.d));
  return (S.entFixas || [])
    .filter((e) => m >= e.ini && (!e.fim || m <= e.fim) && !pulo[m + '|' + e.id] && !lancamentosDoMes.some((t) => t.ef === e.id) && !anotada(e))
    .map((e) => {
      const p = m.split('-').map(Number);
      const ultimo = new Date(p[0], p[1], 0).getDate();
      return { id: e.id, d: e.d, v: e.v, dia: e.dia, date: m + '-' + String(Math.min(e.dia || 1, ultimo)).padStart(2, '0') };
    });
}

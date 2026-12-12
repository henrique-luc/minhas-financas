// Ajudas dos testes: dados de mentira e "hoje" fixo.
import { mock } from 'node:test';
import { S, substituirDados } from '../src/lib/store.js';

/** Troca os dados do app pelos de teste (passando pela migração, como um backup restaurado). */
export function dados(extra = {}) {
  substituirDados({ tx: [], cp: {}, cards: [], seeded: 1, seedV: 3, dividas: [], assin: [], ...extra });
  return S;
}

/** Faz o app achar que hoje é a data dada ("AAAA-MM-DD"). Desfeito no fim de cada teste. */
export function hojeE(dia) {
  const [a, m, d] = dia.split('-').map(Number);
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(a, m - 1, d, 12) });
}

export function voltarRelogio() {
  mock.timers.reset();
}

let n = 0;
/** Lançamento: k 'in' (entrada), 'fixo'/'var' (gasto), 'inv' (guardado). */
export function tx(k, v, date, outros = {}) {
  return { id: 't' + ++n, k, v, date, d: outros.d || 'Teste', c: outros.c || 'Outros', pay: outros.pay || 'Pix', ...outros };
}

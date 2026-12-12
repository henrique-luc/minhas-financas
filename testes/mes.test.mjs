// Saldo do mês: entradas, gastos (cartão só conta quando a fatura é paga),
// guardado, divididos a receber e pagamentos de dívidas.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../src/lib/calc.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

test('saldo = entradas - gastos - guardado', () => {
  hojeE('2026-12-12');
  dados({ tx: [tx('in', 5000, '2026-12-05'), tx('var', 120, '2026-12-06'), tx('fixo', 800, '2026-12-10'), tx('inv', 500, '2026-12-11'), tx('var', 999, '2026-11-30')] });
  const c = calc('2026-12');
  assert.equal(c.ent, 5000);
  assert.equal(c.out, 920);
  assert.equal(c.inv, 500);
  assert.equal(c.saldo, 3580);
});

test('gasto no cartão só sai do saldo quando a fatura do mês é marcada como paga', () => {
  hojeE('2026-12-12');
  const S = dados({ cards: [{ n: 'Nubank', c: '#000000' }], tx: [tx('in', 1000, '2026-12-01'), tx('var', 300, '2026-12-02', { pay: 'Nubank' })] });
  let c = calc('2026-12');
  assert.equal(c.saldo, 1000);
  assert.equal(c.emAberto, 300);
  S.cp['2026-12|Nubank'] = true;
  c = calc('2026-12');
  assert.equal(c.saldo, 700);
  assert.equal(c.emAberto, 0);
});

test('gasto dividido: a parte da outra pessoa entra quando ela paga', () => {
  hojeE('2026-12-12');
  const S = dados({ tx: [tx('in', 1000, '2026-12-01'), tx('var', 120, '2026-12-03', { os: [{ w: 'Ana', v: 60 }] })] });
  let c = calc('2026-12');
  assert.equal(c.saldo, 880);
  assert.equal(c.pen, 60);
  S.rc['2026-12|Ana'] = '2026-12-10';
  c = calc('2026-12');
  assert.equal(c.saldo, 940);
  assert.equal(c.rec, 60);
  assert.equal(c.pen, 0);
});

test('dividido de outro mês recebido agora entra no mês em que foi recebido', () => {
  hojeE('2026-12-12');
  const S = dados({ tx: [tx('var', 100, '2026-10-03', { os: [{ w: 'Bia', v: 50 }] })] });
  assert.equal(calc('2026-12').atrasados.length, 1);
  S.rc['2026-10|Bia'] = '2026-12-02';
  S.rcMes = { '2026-10|Bia': '2026-12' };
  const c = calc('2026-12');
  assert.equal(c.rec, 50);
  assert.equal(calc('2026-10').rec, 0);
});

test('abatimento diminui o que a pessoa deve', () => {
  hojeE('2026-12-12');
  dados({ tx: [tx('var', 200, '2026-12-03', { os: [{ w: 'Ana', v: 100 }] })], ab: { '2026-12|Ana': [{ id: 'a1', v: 30, d: 'café', dt: '2026-12-04' }] } });
  const g = calc('2026-12').grupos[0];
  assert.equal(g.bruto, 100);
  assert.equal(g.v, 70);
});

test('pagamento de dívida sai do saldo do mês; acerto não', () => {
  hojeE('2026-12-12');
  dados({
    tx: [tx('in', 1000, '2026-12-01')],
    dividas: [{ id: 'd', pessoa: 'Mãe', itens: [{ id: 'i', v: 900, dt: '2026-10-01' }], pagamentos: [{ id: 'p1', v: 200, dt: '2026-12-05', m: '2026-12' }, { id: 'p2', v: 50, dt: '2026-12-06', m: '2026-12', ac: 1 }] }],
  });
  const c = calc('2026-12');
  assert.equal(c.dvOut, 200);
  assert.equal(c.saldo, 800);
});

test('assinatura em rodízio: o mês de outra pessoa vira valor a receber', () => {
  hojeE('2026-12-12');
  dados({ assin: [{ id: 'sp', n: 'Spotify', v: 40, cartao: '', dia: 5, vagas: 6, modo: 'rodizio', eu: false, parts: ['Ana'], ini: '2026-12', desde: '2026-12', resp: { '2026-12': 'Ana' }, ativo: true }] });
  const c = calc('2026-12');
  assert.equal(c.out, 40);
  assert.equal(c.pen, 40);
  assert.equal(c.grupos[0].key, '2026-12|Ana|sp');
});

test('assinatura cancelada ou que ainda não começou não entra', () => {
  hojeE('2026-12-12');
  const base = { n: 'Netflix', v: 50, modo: 'rodizio', parts: [], ini: '2026-12', resp: {}, ativo: true };
  dados({ assin: [{ id: 'a', ...base, desde: '2027-01' }, { id: 'b', ...base, desde: '2026-01', fim: '2026-12' }, { id: 'c', ...base, desde: '2026-01', ativo: false }] });
  assert.equal(calc('2026-12').out, 0);
});

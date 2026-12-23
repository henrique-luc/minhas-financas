// Gastos por dia (calendário do Mês).
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import { escalaDias, gastosPorDia, tomDoDia } from '../src/lib/dias.js';

afterEach(voltarRelogio);

const dia = (r, d) => r.dias[d - 1];

test('dias: por padrão só o dia a dia, pela data da compra', () => {
  hojeE('2026-12-10');
  dados({
    cards: [{ n: 'Nubank', c: '#111111', cl: 5, vc: 12 }],
    tx: [
      tx('var', 30, '2026-12-02'), tx('var', 20, '2026-12-02', { os: [{ w: 'Ana', v: 10 }] }),
      tx('var', 200, '2026-12-07', { m: '2027-01', pay: 'Nubank' }), // fatura de janeiro, compra de dezembro
      tx('var', 99, '2026-11-29', { m: '2026-12', pay: 'Nubank' }), // compra de novembro
      tx('fixo', 900, '2026-12-05'), tx('in', 3000, '2026-12-05'), tx('inv', 100, '2026-12-06'),
      tx('var', 50, '2026-12-09', { par: '1/3', grp: 'g' }),
    ],
  });
  const r = gastosPorDia('2026-12');
  assert.equal(r.dias.length, 31);
  assert.deepEqual([r.total, r.caro, r.zero], [250, 7, 8]); // 10 dias, com gasto em 2
  assert.deepEqual([dia(r, 2).v, dia(r, 2).itens.map((x) => [x.v, x.outros])], [50, [[30, 0], [20, 10]]]);
  assert.deepEqual([dia(r, 7).itens[0].fora, dia(r, 7).itens[0].cartao], ['2027-01', true]);
  assert.deepEqual([dia(r, 10).futuro, dia(r, 11).futuro], [false, true]);
  assert.equal(gastosPorDia('2026-11').total, 99);
});

test('dias: contar tudo junta contas fixas, assinaturas já cobradas e a compra parcelada inteira', () => {
  hojeE('2026-12-10');
  dados({
    tx: [
      tx('fixo', 900, '2026-12-05'),
      ...[1, 2, 3].map((i) => tx('var', 50, '2026-12-09', { d: 'Fone', par: i + '/3', grp: 'g', m: '2026-12' })),
      tx('var', 70, '2026-12-08', { d: 'Sofá', par: '4/10' }),
    ],
    assin: [
      { id: 'a', n: 'Netflix', v: 40, dia: 3, desde: '2026-01', ini: '2026-01', parts: [], modo: 'dividir', eu: true, ativo: true },
      { id: 'b', n: 'Spotify', v: 20, dia: 25, desde: '2026-01', ini: '2026-01', parts: [], modo: 'dividir', eu: true, ativo: true },
    ],
    ab: { '2026-11|Ana': [{ id: 'x', v: 15, g: 1, c: 'Lazer', dt: '2026-12-04' }] },
  });
  assert.equal(gastosPorDia('2026-12').total, 15); // abatimento marcado como gasto
  const r = gastosPorDia('2026-12', true);
  assert.deepEqual([3, 4, 5, 8, 9, 25].map((d) => dia(r, d).v), [40, 15, 900, 70, 150, 0]);
  assert.deepEqual([dia(r, 9).itens.length, dia(r, 9).itens[0].par, dia(r, 8).itens[0].par], [1, 'em 3x', 'parcela 4/10']);
  assert.equal(r.caro, 5);
});

test('dias: gasto já anotado num dia que ainda vem aparece; mês vazio não quebra', () => {
  hojeE('2026-12-10');
  dados({ tx: [tx('var', 80, '2026-12-20')] });
  assert.equal(dia(gastosPorDia('2026-12'), 20).futuro, false);
  const jan = gastosPorDia('2027-01');
  assert.deepEqual([jan.total, jan.caro, jan.zero], [0, 0, 0]);
  assert.equal(gastosPorDia('2027-02').dias.length, 28);
});

test('dias: a escala vem do dia comum dos últimos 3 meses fechados', () => {
  hojeE('2026-12-10');
  dados({ tx: [] });
  assert.deepEqual(escalaDias(), [50, 100, 200]);
  for (let d = 1; d <= 9; d++) S.tx.push(tx('var', d === 9 ? 900 : 40 + d, '2026-11-0' + d));
  S.tx.push(tx('var', 5000, '2026-12-01'), tx('var', 5000, '2026-08-01'), tx('fixo', 1500, '2026-11-02'));
  assert.deepEqual(escalaDias(), [45, 90, 180]);
  assert.deepEqual([0, 10, 45, 46, 90, 180, 181].map((v) => tomDoDia(v, escalaDias())), [0, 1, 1, 2, 2, 3, 4]);
});

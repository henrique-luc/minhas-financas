// Cartão fidelidade: um carimbo por mês fechado no azul.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import { comanda } from '../src/lib/coado.js';
import { cartaoDoAno, numeroDoCarimbo, ultimoCarimbo, verCarimbos } from '../src/lib/fidelidade.js';

afterEach(voltarRelogio);

const mes = (m, sobra) => [tx('in', 1000, m + '-05'), tx('var', 1000 - sobra, m + '-10')];
const estados = (y) => cartaoDoAno(y).meses.map((x) => x.estado);

test('cartão: estado de cada mês, quantos carimbos e a melhor sequência', () => {
  hojeE('2026-11-15');
  dados({ tx: [...mes('2026-03', 200), ...mes('2026-04', -50), ...mes('2026-05', 10), ...mes('2026-06', 20), ...mes('2026-07', 0), ...mes('2026-11', 300)] });
  assert.deepEqual(estados('2026'), ['vazio', 'vazio', 'azul', 'vermelho', 'azul', 'azul', 'azul', 'vazio', 'vazio', 'vazio', 'aberto', 'futuro']);
  const c = cartaoDoAno('2026');
  assert.deepEqual([c.carimbos, c.fechados, c.melhor, c.cheio], [4, 5, { n: 3, de: '2026-05', ate: '2026-07' }, false]);
  assert.deepEqual([c.meses[2].v, c.meses[3].v], [200, -50]);
  assert.deepEqual(['2026-03', '2026-05', '2026-07'].map(numeroDoCarimbo), [1, 2, 4]);
  // O mesmo carimbo da comanda
  c.meses.slice(0, 10).forEach((x) => assert.equal(!!(comanda(x.m) || {}).selo, x.estado === 'azul', x.m));
});

test('cartão: conta prevista sem confirmar segura o carimbo; no vermelho, só uma entrada', () => {
  hojeE('2026-12-15');
  dados({
    tx: [...mes('2026-10', 100), ...mes('2026-11', -80)],
    gasFixos: [{ id: 'luz', d: 'Luz', v: 90, dia: 8, c: 'Luz', pay: 'Pix', ini: '2026-10' }],
  });
  assert.deepEqual(estados('2026').slice(9, 11), ['conferir', 'vermelho']);
  assert.equal(cartaoDoAno('2026').fechados, 1);
  S.entFixas = [{ id: 'sal', d: 'Freela', v: 500, dia: 5, ini: '2026-11' }];
  assert.equal(estados('2026')[10], 'conferir');
  S.entPulo = { '2026-10|luz': 1 };
  assert.equal(estados('2026')[9], 'azul');
});

test('cartão: mês só com assinatura é de antes de usar o app', () => {
  hojeE('2026-12-15');
  dados({ tx: mes('2026-11', 100), assin: [{ id: 'a', n: 'Netflix', v: 40, dia: 3, desde: '2026-01', ini: '2026-01', parts: [], modo: 'dividir', eu: true, ativo: true }] });
  assert.deepEqual([estados('2026')[0], estados('2026')[10], cartaoDoAno('2026').fechados], ['vazio', 'azul', 1]);
});

test('cartão: o carimbo novo é visto uma vez só; cartão cheio com 12', () => {
  hojeE('2027-01-04');
  dados({ tx: Array.from({ length: 12 }, (_, i) => mes('2026-' + String(i + 1).padStart(2, '0'), 50)).flat() });
  assert.deepEqual([cartaoDoAno('2026').cheio, numeroDoCarimbo('2026-12'), ultimoCarimbo()], [true, 12, '2026-12']);
  S.carimbo = '2026-11';
  assert.equal(verCarimbos('2027'), false); // o cartão de 2027 não mostra o de dezembro
  assert.deepEqual([verCarimbos('2026'), S.carimbo, verCarimbos('2026')], [true, '2026-12', false]);
  dados({ tx: [] });
  assert.deepEqual([verCarimbos(), S.carimbo, verCarimbos()], [true, '0', false]);
});

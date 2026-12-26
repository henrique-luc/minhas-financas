// A comanda do ano: como o ano fechou, os carimbos e o que marcou.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import { comanda } from '../src/lib/coado.js';
import { comandaDoAno, temComandaDoAno } from '../src/lib/comandaAno.js';
import { painelAno } from '../src/lib/ano.js';

afterEach(voltarRelogio);

const MESES = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
/** Um ano inteiro: entra 1000 por mês, e gasta em Mercado e Lazer */
const ano = (y, mercado, lazer) => MESES.flatMap((m) => [tx('in', 1000, `${y}-${m}-05`), tx('var', mercado, `${y}-${m}-10`, { c: 'Mercado' }), tx('var', lazer, `${y}-${m}-12`, { c: 'Lazer' })]);

test('comanda do ano: só de ano que já fechou e teve alguma coisa', () => {
  hojeE('2026-12-26');
  dados({ tx: ano('2026', 500, 100) });
  assert.deepEqual([comandaDoAno('2026'), comandaDoAno('2025'), temComandaDoAno('2026')], [null, null, false]);
  hojeE('2027-01-02');
  assert.equal(comandaDoAno('2026').sobra, 4800);
  assert.equal(comandaDoAno('2025'), null);
});

test('comanda do ano: as contas fecham e são a soma das comandas dos meses', () => {
  hojeE('2027-01-02');
  dados({
    cards: [{ n: 'Azul', c: '#000' }],
    tx: [...ano('2026', 500, 100), tx('var', 300, '2026-07-20', { pay: 'Azul' }), tx('inv', 200, '2026-08-08', { meta: 'g1' }), tx('inv', 150, '2026-10-08', { meta: 'g1' }), tx('inv', -350, '2026-11-03', { meta: 'g1' })],
    goals: [{ id: 'g1', n: 'Praia', t: 350, dep: [], cr: '2026-08' }],
    dividas: [{ id: 'd', pessoa: 'Ana', itens: [{ id: 'i', d: 'Empréstimo', v: 250, dt: '2026-08-01' }], pagamentos: [{ id: 'p', v: 250, m: '2026-09', dt: '2026-09-10' }] }],
  });
  const x = comandaDoAno('2026');
  const lm = MESES.map((m) => comanda('2026-' + m));
  for (const k of ['entrou', 'voltou', 'gastos', 'dividas', 'saiu', 'guardou', 'sobra']) assert.equal(x[k], lm.reduce((s, c) => s + c[k], 0), k);
  assert.equal(Math.round((x.entrou + x.voltou - x.saiu - x.guardou) * 100), Math.round(x.sobra * 100));
  assert.equal(x.sobra, painelAno('2026').sobra);
  assert.deepEqual([x.voltou, x.guardou, x.metas, x.cheias], [350, 350, ['Praia'], [{ n: 'Praia', v: 350 }]]);
  assert.deepEqual(x.quitadas.map((d) => [d.pessoa, d.m]), [['Ana', '2026-09']]);
  assert.deepEqual([x.cartao.cheio, x.fim, x.antes, x.primeiros, x.conferir], [true, 12, null, null, []]);
  assert.deepEqual(x.melhor, { m: '2026-11', v: 750 });
  assert.equal(x.maior.c, 'Mercado');
});

test('comanda do ano: comparação com o ano anterior e onde gastou menos, só com a sua parte', () => {
  hojeE('2027-02-10');
  dados({ tx: [...ano('2025', 500, 300), ...ano('2026', 500, 100)] });
  let x = comandaDoAno('2026');
  assert.deepEqual([x.antes, x.menos, x.media], [{ y: '2025', dif: 200 }, { c: 'Lazer', v: 200 }, 400]);
  assert.deepEqual([x.maior.c, x.maior.v, x.maior.med], ['Mercado', 6000, 500]);
  // Metade do Lazer de 2025 era da Ana: a minha parte era 150, então caiu 50
  S.tx.filter((t) => t.c === 'Lazer' && t.date < '2026').forEach((t) => (t.os = [{ w: 'Ana', v: 150 }]));
  x = comandaDoAno('2026');
  assert.deepEqual(x.menos, { c: 'Lazer', v: 50 });
  // Diferença pequena não é notícia
  S.tx.filter((t) => t.c === 'Lazer' && t.date < '2026').forEach((t) => (t.os = [{ w: 'Ana', v: 195 }]));
  assert.equal(comandaDoAno('2026').menos, null);
});

test('comanda do ano: quando faltou, no primeiro ano e com conta por confirmar', () => {
  hojeE('2027-01-10');
  dados({
    tx: [tx('in', 1000, '2026-08-05'), tx('var', 1500, '2026-08-10', { c: 'Carro' }), tx('in', 1000, '2026-11-05'), tx('var', 900, '2026-11-10', { c: 'Mercado' }), tx('in', 1000, '2026-12-05'), tx('var', 950, '2026-12-10', { c: 'Mercado' })],
    gasFixos: [{ id: 'luz', d: 'Luz', v: 90, dia: 8, c: 'Luz', pay: 'Pix', ini: '2026-12' }],
  });
  let x = comandaDoAno('2026');
  assert.deepEqual([x.sobra, x.xicara.modo, x.primeiros, x.conferir, x.cartao.carimbos], [-350, 'seca', ['2026-08', '2026-12'], ['2026-12'], 1]);
  assert.deepEqual([x.maior.c, x.maior.v, x.melhor], ['Mercado', 1850, { m: '2026-11', v: 100 }]);
  S.entPulo = { '2026-12|luz': 1 };
  x = comandaDoAno('2026');
  assert.deepEqual([x.conferir, x.cartao.carimbos, x.fim], [[], 2, 2]);
  // Um mês só: não há "melhor mês"
  dados({ tx: [tx('in', 1000, '2026-12-05')] });
  x = comandaDoAno('2026');
  assert.deepEqual([x.primeiros, x.melhor, x.menos, x.maior, x.sobra], [['2026-12', '2026-12'], null, null, null, 1000]);
});

test('comanda do ano: o que foi pago com vale fica fora do que saiu', () => {
  hojeE('2027-01-10');
  dados({
    vales: [{ id: 'v', n: 'Vale', c: '#000', sd: [{ dt: '2026-12-01', v: 900 }], rec: [{ m: '2026-12', v: 900, dia: 1 }] }],
    tx: [tx('in', 1000, '2026-12-05'), tx('var', 200, '2026-12-10', { c: 'Mercado' }), tx('var', 600, '2026-12-11', { c: 'Restaurante', pay: 'Vale' })],
  });
  const x = comandaDoAno('2026');
  assert.deepEqual([x.gastos, x.vale, x.sobra, x.maior.c, x.maior.v], [200, 600, 800, 'Mercado', 200]);
});

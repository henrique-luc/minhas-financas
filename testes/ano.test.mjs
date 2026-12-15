// Página Ano: totais do ano, meses no azul/vermelho, meta de guardar e categorias.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { resumoAno } from '../src/lib/calc.js';
import { painelAno } from '../src/lib/ano.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

test('ano: totais, estado de cada mês e melhor sequência no azul', () => {
  hojeE('2026-05-15');
  dados({
    tx: [
      tx('in', 3000, '2026-01-05'), tx('var', 1000, '2026-01-10', { c: 'Mercado' }),
      tx('in', 3000, '2026-02-05'), tx('var', 3500, '2026-02-10', { c: 'Mercado' }), // vermelho
      tx('in', 3000, '2026-03-05'), tx('fixo', 1200, '2026-03-10', { c: 'Casa' }), tx('inv', 300, '2026-03-20'),
      tx('in', 3000, '2026-04-05'), tx('var', 500, '2026-04-10', { c: 'Mercado' }),
      tx('in', 3000, '2026-05-05'), // mês atual
      tx('var', 999, '2026-07-10', { c: 'Futuro' }), // futuro: não entra nos totais
    ],
  });
  const r = resumoAno('2026');
  assert.deepEqual(r.meses.slice(0, 7).map((x) => x.estado), ['azul', 'vermelho', 'azul', 'azul', 'aberto', 'futuro', 'futuro']);
  assert.equal(r.ent, 15000);
  assert.equal(r.gastos, 6200);
  assert.equal(r.inv, 300);
  assert.equal(r.sobra, 15000 - 6200 - 300);
  assert.equal(r.fechados, 4);
  assert.equal(r.noAzul, 3);
  assert.equal(r.melhorSeq, 2);
  assert.deepEqual(r.cat, { Mercado: 5000, Casa: 1200 });
});

test('ano: fatura em aberto deixa o mês no vermelho', () => {
  hojeE('2026-03-15');
  dados({ cards: [{ n: 'Nubank', c: '#000000' }], tx: [tx('in', 1000, '2026-01-05'), tx('var', 1500, '2026-01-10', { pay: 'Nubank' })] });
  assert.equal(resumoAno('2026').meses[0].estado, 'vermelho');
});

test('ano: meta de guardar é 10% das entradas, ou a definida no mês', () => {
  hojeE('2026-12-12');
  dados({ tx: [tx('in', 4000, '2026-01-05'), tx('in', 5000, '2026-02-05')], ig: { '2026-02': 800 } });
  const [jan, fev] = resumoAno('2026').meses;
  assert.equal(jan.meta, 400);
  assert.equal(jan.metaPropria, false);
  assert.equal(fev.meta, 800);
  assert.equal(fev.metaPropria, true);
});

test('painel do ano: entradas fixas x avulsas, tipos de gasto, cartões e médias', () => {
  hojeE('2026-04-15');
  dados({
    cards: [{ n: 'Nubank', c: '#7A3FC4' }],
    cp: { '2026-01|Nubank': 1, '2026-02|Nubank': 1, '2026-03|Nubank': 1 },
    tx: [
      tx('in', 3000, '2026-01-05', { ef: 'sal' }), tx('in', 500, '2026-01-20'),
      tx('fixo', 1000, '2026-01-10', { c: 'Casa' }), tx('var', 400, '2026-01-12', { c: 'Mercado', pay: 'Nubank' }),
      tx('in', 3000, '2026-02-05', { ef: 'sal' }),
      tx('var', 300, '2026-02-12', { c: 'Mercado', pay: 'Nubank', par: '1/2' }),
      tx('in', 3000, '2026-03-05', { ef: 'sal' }), tx('var', 900, '2026-03-12', { c: 'Mercado', pay: 'Nubank' }),
    ],
  });
  const p = painelAno('2026');
  assert.deepEqual(p.entDe, { fixas: 9000, avulsas: 500, rec: 0 });
  assert.deepEqual(p.tipos, { fixos: 1000, dia: 1300, parcelados: 300, assinaturas: 0 });
  assert.deepEqual(p.cartoes.map((c) => [c.n, c.v]), [['Nubank', 1600]]);
  assert.deepEqual(p.fatMax, { n: 'Nubank', m: '2026-03', v: 900 });
  assert.equal(p.nMed, 3); // jan, fev e mar fecharam
  assert.equal(p.med.gastos, 2600 / 3);
  assert.equal(p.maisCaro.m, '2026-01');
  assert.deepEqual(p.cats.map((c) => c.k), ['Mercado', 'Casa']);
  assert.deepEqual(p.cats[0].meses.slice(0, 4), [400, 300, 900, 0]);
});

test('painel do ano: divididos e o que já está comprometido para o ano que vem', () => {
  hojeE('2026-11-10');
  dados({
    tx: [
      tx('in', 3000, '2026-10-05'),
      tx('var', 200, '2026-10-12', { os: [{ w: 'Ana', v: 100 }] }),
      tx('var', 300, '2026-11-12', { os: [{ w: 'Pedro', v: 150 }] }),
      tx('var', 600, '2027-01-10', { d: 'Geladeira', par: '3/4', grp: 'g1' }),
      tx('var', 600, '2027-02-10', { d: 'Geladeira', par: '4/4', grp: 'g1' }),
    ],
    rc: { '2026-10|Ana': '2026-10-20' },
    dividas: [{ id: 'd1', pessoa: 'Banco', itens: [], pagamentos: [], tipo: 'parc', parc: { n: 10, v: 100, ini: '2026-06', dia: 5, antes: 5 } }],
  });
  const p = painelAno('2026');
  assert.deepEqual([p.div.pagou, p.div.recebeu, p.div.falta], [250, 100, 150]);
  assert.deepEqual(p.div.faltaDe, ['Pedro']);
  const c = p.proximo;
  assert.equal(c.y, '2027');
  assert.deepEqual(c.parc.map((x) => [x.d, x.v, x.n, x.de, x.ate]), [['Geladeira', 1200, 2, '2027-01', '2027-02']]);
  // parcelas de jun/26 a mar/27; 5 pagas antes (jun a out); 2027 tem jan, fev e mar
  assert.deepEqual(c.dvs.map((x) => [x.pessoa, x.v, x.n, x.ate]), [['Banco', 300, 3, '2027-03']]);
  assert.equal(c.total, 1500);
});

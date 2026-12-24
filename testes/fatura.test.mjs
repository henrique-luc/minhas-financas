// Fatura de um cartão: as compras dela, de quem é cada parte e a conferência com o banco.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirFatura, diaParaAnotar, fatura, mesesDaFatura, periodoDaFatura, vencimento } from '../src/lib/comprasFatura.js';
import { mesDaCompra } from '../src/lib/faturas.js';
import { calc } from '../src/lib/calc.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const CARTOES = [{ n: 'Nubank', c: '#000', cl: 3, vc: 10 }, { n: 'Inter', c: '#111', cl: 25, vc: 5 }, { n: 'C6', c: '#222', cl: 31, vc: 8 }, { n: 'Sem dia', c: '#333' }];
const nu = (v, date, d, o = {}) => tx('var', v, date, { d, pay: 'Nubank', m: '2026-12', ...o });

test('período da fatura: os mesmos dias em que a compra cai nela', () => {
  dados({ cards: CARTOES });
  assert.deepEqual(periodoDaFatura(CARTOES[0], '2026-12'), { de: '2026-11-03', ate: '2026-12-02' });
  assert.deepEqual(periodoDaFatura(CARTOES[1], '2026-12'), { de: '2026-10-25', ate: '2026-11-24' });
  assert.deepEqual(periodoDaFatura(CARTOES[2], '2027-04'), { de: '2027-02-28', ate: '2027-03-30' });
  assert.equal(periodoDaFatura(CARTOES[3], '2026-12'), null);
  // Confere com a regra que manda cada compra para a fatura: dentro do período cai nela, um dia fora não cai
  for (const c of CARTOES.slice(0, 3)) {
    for (const m of ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04']) {
      const { de, ate } = periodoDaFatura(c, m);
      const dia = (dt, n) => { const d = new Date(dt + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
      assert.deepEqual([dia(de, -1), de, ate, dia(ate, 1)].map((dt) => mesDaCompra(c.n, dt) === m), [false, true, true, false], c.n + ' ' + m);
    }
  }
});

test('vencimento: dias que faltam ou que já passaram', () => {
  hojeE('2026-12-06');
  assert.deepEqual(vencimento(CARTOES[0], '2026-12'), { dia: 10, dias: 4 });
  assert.deepEqual(vencimento(CARTOES[1], '2026-12'), { dia: 5, dias: -1 });
  assert.deepEqual(vencimento(CARTOES[0], '2027-01'), { dia: 10, dias: 35 });
  assert.equal(vencimento(CARTOES[3], '2026-12'), null);
});

test('fatura: total, a sua parte e a de cada pessoa, com as assinaturas do cartão', () => {
  const S = dados({
    cards: CARTOES,
    tx: [
      nu(200, '2026-11-09', 'Cafeteira', { par: '1/3', os: [{ w: 'Ana', v: 100 }] }),
      nu(180, '2026-11-22', 'Restaurante', { os: [{ w: 'Ana', v: 60 }, { w: 'Bia', v: 60 }] }),
      tx('in', 500, '2026-12-01', { pay: 'Nubank' }), // entrada não é compra
      tx('var', 90, '2026-11-26', { pay: 'Inter', m: '2027-01' }),
    ],
    assin: [{ id: 'nf', n: 'Netflix', v: 40, dia: 1, cartao: 'Nubank', desde: '2026-10', ini: '2026-10', parts: ['Ana'], modo: 'igual', eu: true, eupos: 1, ativo: true }],
  });
  const f = fatura('Nubank', '2026-12');
  assert.deepEqual([f.total, f.outros, f.sua, f.itens.length, f.paga], [420, 240, 180, 3, false]);
  assert.deepEqual(f.pessoas, [{ w: 'Ana', v: 180 }, { w: 'Bia', v: 60 }]);
  assert.equal(f.total, calc('2026-12').ct.Nubank); // o mesmo número do cartão Faturas
  S.cp['2026-12|Nubank'] = true;
  assert.equal(fatura('Nubank', '2026-12').paga, true);
  hojeE('2026-12-06');
  assert.deepEqual(mesesDaFatura('Nubank', '2026-12'), ['2026-10', '2027-01']);
  assert.deepEqual(mesesDaFatura('Sem dia', '2026-12'), ['2026-12', '2027-01']);
});

test('anotar uma compra na fatura: o dia já cai nela', () => {
  dados({ cards: CARTOES });
  hojeE('2026-12-06');
  assert.equal(diaParaAnotar('Nubank', '2027-01'), '2026-12-06'); // hoje já é da próxima
  assert.equal(diaParaAnotar('Nubank', '2026-12'), '2026-12-02'); // a de dezembro já fechou: o último dia dela
  assert.equal(diaParaAnotar('Nubank', '2027-03'), '2027-02-03'); // ainda vai abrir
  assert.equal(diaParaAnotar('Sem dia', '2026-12'), '2026-12-06');
  assert.equal(diaParaAnotar('Sem dia', '2026-11'), '2026-11-01');
});

test('conferir com o banco: bate, falta aqui ou tem a mais', () => {
  const compras = [nu(24.9, '2026-11-28', 'Uber'), nu(150, '2026-11-18', 'Posto'), nu(62.4, '2026-11-14', 'Farmácia')];
  const S = dados({ cards: CARTOES, tx: compras });
  const c = (v) => conferirFatura('Nubank', '2026-12', v);
  assert.equal(c(237.3).dif, 0);
  assert.deepEqual(c(262.2), { dif: 24.9, repetidas: [], igual: null, vizinha: null });
  // Falta aqui, e a compra desse valor ficou na fatura seguinte (a parcela de outra compra não serve de pista)
  S.tx.push(nu(24.9, '2026-11-05', 'Curso', { m: '2027-01', par: '2/3' }), nu(24.9, '2026-12-03', 'Padaria', { m: '2027-01' }));
  assert.deepEqual([c(262.2).vizinha.t.d, c(262.2).vizinha.m], ['Padaria', '2027-01']);
  // Tem a mais: uma compra desse valor, uma anotada duas vezes ou nada que explique
  assert.equal(c(87.3).igual.d, 'Posto');
  assert.deepEqual([c(200).dif, c(200).igual, c(200).repetidas], [-37.3, null, []]);
  S.tx.push(nu(24.9, '2026-11-29', 'uber '));
  const r = c(237.3);
  assert.equal(r.dif, -24.9);
  assert.deepEqual(r.repetidas, [{ d: 'Uber', v: 24.9, dts: ['2026-11-28', '2026-11-29'] }]);
  assert.equal(r.igual, null);
});

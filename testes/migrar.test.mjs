// Dados salvos por versões antigas precisam continuar abrindo do mesmo jeito.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S, substituirDados } from '../src/lib/store.js';

test('datas com ano 0026 são corrigidas em lançamentos, dívidas e recebimentos', () => {
  substituirDados({
    seeded: 1, seedV: 3, cards: [],
    tx: [{ id: 'a', k: 'var', v: 10, date: '0026-10-22', d: 'x', os: [{ w: 'Ana', v: 5 }] }, { id: 'b', k: 'var', v: 8, date: '2026-09-03', d: 'y', os: [{ w: 'Bia', v: 4 }] }],
    dividas: [{ id: 'd', pessoa: 'Ana', itens: [{ id: 'i', v: 100, dt: '0026-01-05' }], pagamentos: [{ id: 'p', v: 10, dt: '0026-02-01', m: '0026-02' }] }],
    rc: { '2026-10|Ana': '0026-10-22', '2026-09|Bia': true },
  });
  assert.equal(S.tx[0].date, '2026-10-22');
  assert.equal(S.dividas[0].itens[0].dt, '2026-01-05');
  assert.equal(S.dividas[0].pagamentos[0].dt, '2026-02-01');
  assert.equal(S.dividas[0].pagamentos[0].m, '2026-02');
  assert.equal(S.rc['2026-10|Ana'], '2026-10-22');
  assert.equal(S.rc['2026-09|Bia'], true);
});

test('dívida antiga em S.mae vira uma dívida com a Mãe', () => {
  substituirDados({
    seeded: 1, seedV: 3, tx: [], cards: [],
    mae: [
      { t: 'pagar', d: 'Geladeira', v: 300, paid: true },
      { t: 'pagar', d: 'Conserto', v: 200 },
      { t: 'outro', d: 'Ignorar', v: 5 },
    ],
  });
  assert.equal(S.dividas.length, 1);
  const dv = S.dividas[0];
  assert.equal(dv.pessoa, 'Mãe');
  assert.deepEqual(dv.itens.map((i) => [i.d, i.v]), [['Geladeira', 300], ['Conserto', 200]]);
  assert.equal(dv.pagamentos.length, 1);
  assert.equal(dv.pagamentos[0].v, 300);
});

test('streamings antigos (S.str) viram assinaturas em rodízio', () => {
  substituirDados({
    seeded: 1, seedV: 3, tx: [], cards: [],
    str: [{ id: 's1', n: 'Spotify', v: 40, who: ['', 'Ana', 'Bia'] }],
  });
  const a = S.assin[0];
  assert.equal(a.n, 'Spotify');
  assert.equal(a.modo, 'rodizio');
  assert.equal(a.vagas, 6);
  assert.deepEqual(a.parts, ['Ana', 'Bia']);
  assert.deepEqual(a.resp, { '2026-02': 'Ana', '2026-03': 'Bia' });
  assert.equal(a.ini, '2026-02');
});

test('cartões antigos guardados só com o nome ganham cor', () => {
  substituirDados({ seeded: 1, seedV: 3, tx: [], cards: ['Nubank'] });
  assert.equal(S.cards[0].n, 'Nubank');
  assert.match(S.cards[0].c, /^#[0-9A-F]{6}$/i);
});

test('dados já migrados não mudam ao migrar de novo', () => {
  substituirDados({ seeded: 1, seedV: 3, tx: [{ id: 'a', k: 'in', v: 5, date: '2026-01-01', d: 'x' }], cards: [] });
  const antes = JSON.stringify(S);
  substituirDados(JSON.parse(antes));
  assert.equal(JSON.stringify(S), antes);
});

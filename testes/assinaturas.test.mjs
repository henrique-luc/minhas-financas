// Assinatura anual: cobra inteira, uma vez por ano, só no mês dela.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { asAtiva, asCalc, assinaturasNoAno, calc, cfgFor, mudancasPreco, nextCharge, proxCobranca, respDe } from '../src/lib/calc.js';
import { avisos, dispensar } from '../src/lib/avisos.js';
import { comprometido } from '../src/lib/ano.js';
import { oQueAcaba, proximosMeses } from '../src/lib/proximos.js';
import { buscarTudo } from '../src/lib/busca.js';
import { dados, hojeE, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const as = (n, v, o = {}) => ({ id: n, n, v, dia: 12, cartao: 'Pix', desde: '2026-12', ini: '2026-12', parts: [], modo: 'sozinho', eu: true, eupos: 1, ativo: true, resp: {}, ...o });
const prime = (o) => as('Prime', 120, { per: 'ano', mc: 3, ...o });

test('anual: entra inteira, só no mês em que cobra', () => {
  hojeE('2026-12-06');
  const S = dados({ assin: [prime()] });
  const a = S.assin[0];
  assert.deepEqual(['2026-12', '2027-02', '2027-03', '2027-04', '2028-03'].map((m) => asAtiva(a, m)), [false, false, true, false, true]);
  assert.deepEqual([calc('2026-12').out, calc('2027-03').out], [0, 120]);
  assert.deepEqual(nextCharge(a), { dt: '2027-03-12', dias: 96 });
  assert.deepEqual([proxCobranca(a, '2027-03'), proxCobranca(a, '2027-04')], ['2027-03', '2028-03']);
  assert.equal(comprometido('2027').assin, 120);
  assert.deepEqual(proximosMeses(4).meses.map((m) => m.totSai), [0, 0, 120, 0]);
  assert.deepEqual(buscarTudo('prime', '2026-12').assin.map((x) => [x.v, x.n, x.anual]), [[120, 0, true]]);
});

test('você paga no ano: soma mês a mês, e no rodízio só os seus', () => {
  hojeE('2026-12-06');
  dados({
    assin: [
      as('Spotify', 34.9, { modo: 'rodizio', parts: ['Ana', 'Bia'] }), as('iCloud', 14.9), as('Netflix', 40, { modo: 'igual', parts: ['Ana'] }),
      as('Antivírus', 120, { per: 'ano', mc: 12, modo: 'igual', parts: ['Ana'] }), prime({ v: 166.8 }), as('Velha', 10, { fim: '2026-12' }),
    ],
  });
  assert.equal(assinaturasNoAno('2026-12'), 785.2); // 4 x 34,90 + 12 x 14,90 + 12 x 20 + 60 + 166,80
});

test('de mensal para anual: os meses que já passaram continuam como estavam', () => {
  hojeE('2027-02-06');
  const S = dados({
    // a foto do mensal é de antes do plano anual existir: não tem per nem mc
    assin: [prime({ desde: '2026-10', ini: '2026-10', prev: [{ ate: '2027-01', cfg: { v: 15, parts: [], eu: true, eupos: 1, modo: 'sozinho', cartao: 'Pix', dia: 5 } }] })],
  });
  const a = S.assin[0];
  assert.deepEqual(['2026-10', '2027-01', '2027-02', '2027-03'].map((m) => calc(m).out), [15, 15, 0, 120]);
  assert.equal(cfgFor(a, '2027-01').per, undefined);
  assert.deepEqual(mudancasPreco(a), []); // 15 por mês e 120 por ano não se comparam
});

test('rodízio anual: um por ano, a partir da primeira cobrança', () => {
  hojeE('2026-12-06');
  const S = dados({ assin: [prime({ modo: 'rodizio', parts: ['Ana'], eupos: 1 })] });
  const a = S.assin[0];
  assert.deepEqual(['2027-03', '2028-03', '2029-03'].map((m) => respDe(a, m)), ['Eu', 'Ana', 'Eu']);
  assert.deepEqual([asCalc(a, '2027-03').sua, asCalc(a, '2028-03').sua], [120, 0]);
  assert.equal(respDe(a, '2026-12'), 'Eu'); // a vez é a da próxima cobrança
});

test('aviso: a anual avisa 7 dias antes; a mensal, só na véspera', () => {
  dados({ assin: [prime(), as('iCloud', 10)] });
  const l = () => avisos().filter((x) => x.tipo === 'assin').map((x) => [x.a.n, x.anual, x.dias]);
  hojeE('2027-03-04');
  assert.deepEqual(l(), []);
  hojeE('2027-03-05');
  assert.deepEqual(l(), [['Prime', true, 7]]);
  hojeE('2027-03-11');
  assert.deepEqual(l(), [['Prime', true, 1], ['iCloud', false, 1]]);
  dispensar(avisos().find((x) => x.anual).chave);
  assert.deepEqual(l(), [['iCloud', false, 1]]);
  hojeE('2027-03-12');
  assert.deepEqual(l(), []); // o "Ok" vale até ela cobrar
});

test('anual que acaba: libera a parte de cada mês', () => {
  hojeE('2026-12-06');
  dados({ assin: [prime({ fim: '2027-02' })] });
  assert.deepEqual(oQueAcaba(3).map((x) => [x.nome, x.m, x.v]), [['Prime', '2027-01', 10]]);
});

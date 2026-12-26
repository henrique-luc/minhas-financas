// O prêmio do cartão fidelidade: escolher, juntar, liberar, usar e levar para o ano seguinte.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import { calc } from '../src/lib/calc.js';
import { desfazerUso, levarPremio, noMeio, opcoesDeCarimbos, paraOPremio, premioDe, premioNoCartao, salvarPremio, tirarPremio, usarPremio } from '../src/lib/premio.js';

afterEach(voltarRelogio);

/** Um mês por letra, de janeiro em diante: a = no azul, v = no vermelho, . = nada */
const meses = (y, s) => [...s].flatMap((c, i) => {
  const m = y + '-' + String(i + 1).padStart(2, '0');
  return c === '.' ? [] : [tx('in', 1000, m + '-05'), tx('var', c === 'a' ? 500 : 1200, m + '-10')];
});
const ver = (y) => {
  const x = premioNoCartao(y);
  return x && [x.estado, x.falta, x.restam];
};

test('prêmio: do convite até ser liberado', () => {
  hojeE('2026-10-15');
  dados({ tx: meses('2026', 'aaaaaavaa') });
  assert.deepEqual([ver('2026'), premioNoCartao('2026').para, premioNoCartao('2025')], [['convite', 0, 3], '2026', null]);
  salvarPremio('2026', { n: 'Um jantar', q: 10, v: 150 });
  assert.deepEqual([S.premio, ver('2026')], [{ 2026: { n: 'Um jantar', q: 10, v: 150 } }, ['andando', 2, 3]]);
  // Sem o valor, o lembrete sai
  salvarPremio('2026', { n: 'Um jantar', q: 12, v: 0 });
  assert.deepEqual([premioDe('2026'), ver('2026'), premioNoCartao('2026').levar], [{ n: 'Um jantar', q: 12 }, ['apertado', 4, 3], 1]);
  salvarPremio('2026', { n: 'Um jantar', q: 7 });
  assert.deepEqual([ver('2026'), premioNoCartao('2026').em], [['liberado', 0, 3], '2026-08']);
  tirarPremio('2026');
  assert.equal(ver('2026')[0], 'convite');
  S.premioNao = '2026';
  assert.equal(premioNoCartao('2026'), null);
  hojeE('2027-01-05');
  assert.equal(ver('2027')[0], 'convite'); // volta no ano seguinte
});

test('prêmio: no fim do ano, o convite já é para o ano seguinte', () => {
  hojeE('2026-12-26');
  dados({ tx: meses('2026', '..........va') });
  assert.equal(premioNoCartao('2026').para, '2027');
  salvarPremio('2027', { n: 'Um jantar', q: 10 });
  const x = premioNoCartao('2026');
  assert.deepEqual([x.estado, x.y, x.p.n], ['marcado', '2027', 'Um jantar']);
  hojeE('2027-01-05');
  assert.deepEqual([ver('2027'), premioNoCartao('2026')], [['andando', 10, 12], null]);
});

test('prêmio: quantos carimbos dá para pedir', () => {
  hojeE('2026-10-15');
  dados({ tx: meses('2026', 'aaaaaavaa') }); // 8 carimbos e 3 meses pela frente
  assert.deepEqual(opcoesDeCarimbos('2026'), { opcoes: [10, 11], max: 11, sugerido: 10 });
  assert.deepEqual(opcoesDeCarimbos('2026', 12).opcoes, [10, 11, 12]); // o que já estava escolhido continua na lista
  assert.deepEqual(opcoesDeCarimbos('2027'), { opcoes: [6, 8, 10, 12], max: 12, sugerido: 10 });
  dados({ tx: meses('2026', '.......av') }); // 1 carimbo e 3 meses
  assert.deepEqual(opcoesDeCarimbos('2026'), { opcoes: [2, 3, 4], max: 4, sugerido: 4 });
  hojeE('2026-01-10');
  dados();
  assert.deepEqual(opcoesDeCarimbos('2026').opcoes, [6, 8, 10, 12]);
  hojeE('2026-02-10');
  dados({ tx: meses('2026', 'v') });
  assert.deepEqual([opcoesDeCarimbos('2026', 7).opcoes, opcoesDeCarimbos('2026', 6).opcoes], [[7, 8, 10, 11], [6, 8, 10, 11]]);
});

test('prêmio: usar anota o gasto, e desfazer tira os dois', () => {
  hojeE('2026-12-19');
  dados({ cards: [{ n: 'Azul', c: '#000', cl: 10, vc: 20 }], tx: meses('2026', 'aaaaaavaaaa') });
  salvarPremio('2026', { n: 'Um jantar', q: 10, v: 150 });
  assert.equal(usarPremio('2026', { dt: '2026-12-19', v: 148, gasto: { c: 'Lazer', pay: 'Azul' } }), '2027-01'); // a fatura de dezembro já fechou
  const t = S.tx[S.tx.length - 1];
  assert.deepEqual([t.d, t.v, t.c, t.pay, t.m, t.k], ['Um jantar', 148, 'Lazer', 'Azul', '2027-01', 'var']);
  assert.equal(calc('2027-01').emAberto, 148);
  let x = premioNoCartao('2026');
  assert.deepEqual([x.estado, x.custou, x.p.uso], ['usado', 148, '2026-12-19']);
  t.v = 160; // corrigiu no lápis
  assert.equal(premioNoCartao('2026').custou, 160);
  const n = S.tx.length;
  const r = desfazerUso('2026');
  assert.deepEqual([r.gasto, S.tx.length, premioDe('2026'), ver('2026')[0]], [true, n - 1, { n: 'Um jantar', q: 10, v: 150 }, 'liberado']);
  assert.equal(r.desfazer(), true);
  x = premioNoCartao('2026');
  assert.deepEqual([S.tx.length, x.estado, x.custou], [n, 'usado', 160]);
  // O gasto apagado no Mês não desfaz o prêmio
  S.tx = S.tx.filter((q) => q.id !== t.id);
  assert.deepEqual([premioNoCartao('2026').estado, premioNoCartao('2026').custou, desfazerUso('2026').gasto], ['usado', 148, false]);
  // Sem anotar o gasto
  assert.equal(usarPremio('2026', { dt: '2026-12-19', v: 0, gasto: null }), '');
  assert.deepEqual([S.tx.length, premioNoCartao('2026').custou], [n - 1, 0]);
});

test('prêmio: o que faltou vai para o ano seguinte, e dá para desfazer', () => {
  hojeE('2027-01-05');
  dados({ tx: meses('2026', 'vavvvavvvaaa'), premio: { 2026: { n: 'O cinema', q: 6 } } });
  assert.deepEqual([ver('2026'), premioNoCartao('2026').levar], [['faltou', 1, 0], 1]);
  const volta = levarPremio('2026');
  assert.deepEqual([S.premio, premioNoCartao('2026'), ver('2027')], [{ 2027: { n: 'O cinema', q: 6 } }, null, ['andando', 6, 12]]);
  volta();
  assert.deepEqual(S.premio, { 2026: { n: 'O cinema', q: 6 } });
  // Dois anos depois não dá mais para levar
  hojeE('2028-01-05');
  assert.equal(premioNoCartao('2026').levar, 0);
});

test('prêmio: mês por confirmar no ano que passou ainda pode dar o carimbo', () => {
  hojeE('2027-01-05');
  dados({ tx: meses('2026', 'aaaaaaaaaaaa'), premio: { 2026: { n: 'O cinema', q: 12 } }, gasFixos: [{ id: 'luz', d: 'Luz', v: 90, dia: 8, c: 'Luz', pay: 'Pix', ini: '2026-12' }] });
  assert.deepEqual(ver('2026'), ['andando', 1, 1]);
  S.entPulo = { '2026-12|luz': 1 };
  assert.deepEqual([ver('2026')[0], premioNoCartao('2026').em], ['liberado', '2026-12']);
});

test('prêmio: o nome no meio da frase', () => {
  assert.deepEqual(['Um jantar', 'Uma massagem', 'O cinema', 'PlayStation', 'Ouro'].map(noMeio), ['um jantar', 'uma massagem', 'o cinema', 'PlayStation', 'Ouro']);
  assert.deepEqual([paraOPremio('Um jantar'), paraOPremio('Jantar fora')], ['para um jantar', 'para o prêmio: Jantar fora']);
});

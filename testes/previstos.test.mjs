// Gastos fixos previstos e avisos do Mês.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { calc } from '../src/lib/calc.js';
import { candidatosARepetir, gastoRepete, ligarAoPrevisto, pagarPrevisto, repetirEscolhidos, repetirGasto } from '../src/lib/gastosFixos.js';
import { avisos, dispensar } from '../src/lib/avisos.js';
import { renomearCartao, trocarCategoria } from '../src/lib/ajustes.js';

afterEach(voltarRelogio);
const cartoes = () => [{ n: 'Nubank', c: '#111111', cl: 10, vc: 17 }, { n: 'Inter', c: '#222222', cl: 25, vc: 5 }];
const ver = (m) => calc(m).gprevLst.map((p) => [p.d, p.v, p.date]);

test('gasto fixo aparece previsto, fora do saldo, e o valor pago vale para o mês seguinte', () => {
  hojeE('2026-12-20');
  const luz = tx('fixo', 180, '2026-11-15', { d: 'Luz', c: 'Contas', os: [{ w: 'Ana', v: 90 }] });
  const S = dados({ tx: [luz, tx('in', 1000, '2026-12-01')] });
  repetirGasto(luz, true);
  assert.equal(gastoRepete(luz), true);
  assert.deepEqual(ver('2026-11'), []);
  assert.deepEqual(ver('2026-12'), [['Luz', 180, '2026-12-15']]);
  assert.deepEqual(ver('2027-02'), [['Luz', 180, '2027-02-15']]);
  assert.deepEqual([calc('2026-12').saldo, calc('2026-12').gprev], [1000, 180]);

  const t = pagarPrevisto(calc('2026-12').gprevLst[0], { v: 200, date: '2026-12-20', pay: 'Pix' });
  assert.deepEqual([t.m, t.k, t.c, t.os], ['2026-12', 'fixo', 'Contas', [{ w: 'Ana', v: 100 }]]);
  assert.deepEqual(ver('2026-12'), []);
  assert.equal(calc('2026-12').saldo, 800);
  assert.deepEqual(ver('2027-01'), [['Luz', 200, '2027-01-15']]); // o dia continua o combinado

  // Mexer em novembro não muda o previsto de janeiro; apagar dezembro volta ao previsto.
  luz.v = 150;
  repetirGasto(luz, true);
  assert.deepEqual(ver('2027-01'), [['Luz', 200, '2027-01-15']]);
  S.tx = S.tx.filter((x) => x !== t);
  assert.deepEqual(ver('2026-12'), [['Luz', 150, '2026-12-15']]);
  S.entPulo = { ['2026-12|' + luz.ef]: 1 };
  assert.deepEqual(ver('2026-12'), []);
  repetirGasto(luz, false);
  assert.deepEqual(ver('2027-01'), []);
});

test('gasto fixo no cartão: a data prevista é a que cai na fatura do mês', () => {
  hojeE('2026-12-20');
  const net = tx('fixo', 100, '2026-11-08', { d: 'Internet', pay: 'Inter', m: '2026-12' });
  dados({ cards: cartoes(), tx: [net] });
  repetirGasto(net, true);
  assert.deepEqual(ver('2027-01'), [['Internet', 100, '2026-12-08']]);
  assert.equal(calc('2027-01').ct.Inter, 0); // não soma na fatura
  renomearCartao('Inter', 'Laranja');
  trocarCategoria('Outros', 'Contas');
  const p = calc('2027-01').gprevLst[0];
  assert.deepEqual([p.pay, p.c], ['Laranja', 'Contas']);
});

test('anotado à mão com o mesmo nome é o previsto do mês, sem dobrar', () => {
  hojeE('2026-12-20');
  const luz = tx('fixo', 180, '2026-11-15', { d: 'Luz' });
  const S = dados({ tx: [luz] });
  repetirGasto(luz, true);
  const outra = tx('fixo', 210, '2026-12-18', { d: ' LUZ' });
  assert.equal(ligarAoPrevisto(outra), true);
  repetirGasto(outra, true, false);
  S.tx.push(outra);
  assert.equal(S.gasFixos.length, 1);
  assert.deepEqual(ver('2026-12'), []);
  assert.deepEqual(ver('2027-01'), [[' LUZ', 210, '2027-01-15']]);
  assert.equal(ligarAoPrevisto(tx('fixo', 5, '2026-12-18', { d: 'Gás' })), false);
});

test('pergunta da primeira vez: um por nome, sem parcelas, e não cobra meses que passaram', () => {
  hojeE('2026-12-20');
  const l = [
    tx('fixo', 1500, '2026-11-10', { d: 'Aluguel' }), tx('fixo', 1600, '2026-12-10', { d: 'Aluguel' }),
    tx('fixo', 90, '2026-10-10', { d: 'Academia' }), tx('fixo', 50, '2026-12-01', { d: 'Sofá', par: '1/3' }),
    tx('var', 70, '2026-12-02', { d: 'Mercado' }), tx('fixo', 30, '2026-06-02', { d: 'Velho' }), tx('in', 1, '2026-11-02'),
  ];
  dados({ tx: l });
  const c = candidatosARepetir();
  assert.deepEqual(c.map((x) => [x.t.d, x.t.v, x.marcado]), [['Aluguel', 1600, true], ['Academia', 90, false]]);
  repetirEscolhidos(c.map((x) => x.t));
  assert.deepEqual(ver('2026-11'), []);
  assert.deepEqual(ver('2026-12').map((x) => x[0]), ['Academia']);
  assert.deepEqual(ver('2027-01').map((x) => x[0]), ['Aluguel', 'Academia']);
  assert.deepEqual(candidatosARepetir(), []);
});

test('avisos: fatura vencendo, vencida, do mês que vem e antigas', () => {
  const tipos = () => avisos().map((a) => [a.tipo, a.cartao || '', a.dias ?? a.m ?? a.l.length]);
  const S = dados({ cards: cartoes(), tx: [tx('var', 194, '2026-12-01', { pay: 'Nubank' }), tx('var', 60, '2026-12-01', { pay: 'Inter', m: '2027-01' })] });
  hojeE('2026-12-13');
  assert.deepEqual(tipos(), []);
  hojeE('2026-12-14');
  assert.deepEqual(tipos(), [['fatura', 'Nubank', 3]]);
  hojeE('2026-12-20');
  assert.deepEqual(tipos(), [['fatura', 'Nubank', -3]]);
  S.cp['2026-12|Nubank'] = true;
  assert.deepEqual(tipos(), []);
  hojeE('2027-01-02'); // Inter vence dia 5
  assert.deepEqual(tipos(), [['fatura', 'Inter', 3]]);
  S.cp['2026-12|Nubank'] = false;
  assert.deepEqual(tipos()[1], ['antiga', 'Nubank', '2026-12']);
  hojeE('2026-12-31');
  S.tx[1].m = '2027-01';
  S.cards[1].vc = 2;
  assert.deepEqual(tipos(), [['fatura', 'Nubank', -14], ['fatura', 'Inter', 2]]);
  // Mais de duas viram uma linha; com mais de 3 meses, some.
  hojeE('2027-04-20');
  S.tx = ['2026-12', '2027-01', '2027-02', '2027-03'].map((m) => tx('var', 10, m + '-01', { pay: 'Nubank', m }));
  assert.deepEqual(tipos(), [['antigas', '', 3]]);
});

test('avisos: dívida com parcelas de meses anteriores e previsto esquecido', () => {
  hojeE('2026-12-20');
  dados({
    tx: [tx('var', 5, '2026-11-02')],
    entFixas: [{ id: 'vale', d: 'Vale', v: 500, dia: 5, ini: '2026-11', fim: '2026-11' }],
    dividas: [
      { id: 'f', pessoa: 'Banco', tipo: 'parc', itens: [], pagamentos: [], parc: { n: 10, v: 400, ini: '2026-11', dia: 15, antes: 0 } },
      { id: 'b', pessoa: 'Bia', itens: [{ id: 'i', v: 700, dt: '2026-10-01' }], pagamentos: [], mensal: 300, dia: 28 },
    ],
  });
  const l = avisos();
  assert.deepEqual(l.map((a) => a.tipo), ['divida', 'confirmar']);
  assert.deepEqual([l[0].v, l[0].meses], [800, ['2026-11', '2026-12']]);
  assert.deepEqual([l[1].m, l[1].l[0].d], ['2026-11', 'Vale']);
});

test('avisos: assinatura que cobra amanhã, até o Ok, mesmo na virada do mês', () => {
  const a = { id: 'net', n: 'Netflix', v: 50, dia: 1, cartao: 'Nubank', desde: '2026-10', ini: '2026-10', ativo: true, parts: [], modo: 'sozinho' };
  const S = dados({ cards: cartoes(), cp: { '2026-10|Nubank': true, '2026-11|Nubank': true, '2026-12|Nubank': true, '2027-01|Nubank': true }, assin: [a] });
  hojeE('2026-12-31');
  assert.deepEqual(avisos().map((x) => [x.tipo, x.v]), [['assin', 50]]);
  dispensar(avisos()[0].chave);
  assert.deepEqual(avisos(), []);
  hojeE('2027-01-31');
  assert.equal(avisos().filter((x) => x.tipo === 'assin').length, 1); // próxima cobrança avisa de novo
  S.assin[0].fim = '2027-02';
  assert.equal(avisos().filter((x) => x.tipo === 'assin').length, 0); // encerrada não cobra
});

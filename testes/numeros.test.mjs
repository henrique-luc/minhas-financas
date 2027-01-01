// Contas corrigidas na 2.10.1 (grupo "Números errados").
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { S } from '../src/lib/store.js';
import { calc, jornada } from '../src/lib/calc.js';
import { agendaMes } from '../src/lib/dividas.js';
import { previstas } from '../src/lib/entradasFixas.js';
import { mesAoEditar, mesDaCompra, mesSugerido } from '../src/lib/faturas.js';
import { anosComDados, planilha, quandoPaga } from '../src/lib/ajustes.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const CARTOES = [{ n: 'Nubank', c: '#000', cl: 10, vc: 17 }, { n: 'Inter', c: '#111', cl: 25, vc: 5 }, { n: 'C6', c: '#222', cl: 31, vc: 8 }, { n: 'Sem dia', c: '#333' }];

test('fatura: a compra entra no mês em que a fatura vence', () => {
  dados({ cards: CARTOES });
  assert.equal(mesDaCompra('Nubank', '2026-12-09'), '2026-12');
  assert.equal(mesDaCompra('Nubank', '2026-12-10'), '2027-01');
  // Fecha dia 25 e vence dia 5: sempre no mês seguinte, ou no outro.
  assert.equal(mesDaCompra('Inter', '2026-12-24'), '2027-01');
  assert.equal(mesDaCompra('Inter', '2026-12-25'), '2027-02');
  // Fecha dia 31: em fevereiro, fecha no último dia.
  assert.equal(mesDaCompra('C6', '2027-02-27'), '2027-03');
  assert.equal(mesDaCompra('C6', '2027-02-28'), '2027-04');
  assert.equal(mesDaCompra('Sem dia', '2026-12-31'), '2026-12');
  // Só gasto segue a fatura.
  assert.equal(mesSugerido('in', 'Nubank', '2026-12-20'), '2026-12');
  assert.equal(mesSugerido('var', 'Nubank', '2026-12-20'), '2027-01');
});

test('lista de cartões: quando se paga a compra feita hoje', () => {
  dados({ cards: CARTOES.concat({ n: 'Só fecha', c: '#444', cl: 28 }, { n: 'Fim do mês', c: '#555', cl: 20, vc: 31 }) });
  const frases = () => S.cards.map(quandoPaga);
  hojeE('2026-12-24');
  assert.deepEqual(frases(), ['Comprou hoje, paga em 17/01', 'Comprou hoje, paga em 05/01', 'Comprou hoje, paga em 08/01', 'Falta o dia em que fecha', 'Comprou hoje, entra na fatura de dezembro', 'Comprou hoje, paga em 31/01']);
  hojeE('2027-01-28');
  assert.deepEqual(frases().slice(1), ['Comprou hoje, paga em 05/03', 'Comprou hoje, paga em 08/02', 'Falta o dia em que fecha', 'Comprou hoje, entra na fatura de fevereiro', 'Comprou hoje, paga em 28/02']);
});

test('editar: trocar a data, o cartão ou nada', () => {
  dados({ cards: CARTOES });
  const t = { k: 'var', pay: 'Pix', date: '2026-12-12', m: '2026-12', v: 10 };
  const e = (x) => mesAoEditar(t, { date: t.date, pay: t.pay, k: t.k, ...x });
  assert.equal(e({}), '2026-12');
  assert.equal(e({ date: '2026-11-30' }), '2026-11');
  assert.equal(e({ pay: 'Nubank' }), '2027-01');
  assert.equal(e({ pay: 'Nubank', date: '2026-12-02' }), '2026-12');
  // Lançado antes da 2.10.1, fora da fatura sugerida: só anda se a data mudar de mês.
  const velho = { k: 'var', pay: 'Nubank', date: '2026-12-12', m: '2026-12', v: 10 };
  assert.equal(mesAoEditar(velho, { date: '2026-12-12', pay: 'Nubank', k: 'var' }), '2026-12');
  assert.equal(mesAoEditar(velho, { date: '2026-12-13', pay: 'Nubank', k: 'var' }), '2026-12');
  assert.equal(mesAoEditar(velho, { date: '2026-11-13', pay: 'Nubank', k: 'var' }), '2026-11');
});

test('editar: a parcela continua no mês dela', () => {
  dados({ cards: CARTOES });
  const p3 = { k: 'var', pay: 'Nubank', par: '3/5', date: '2026-12-12', m: '2027-03', v: 10 };
  assert.equal(mesAoEditar(p3, { date: '2026-12-12', pay: 'Nubank', k: 'var' }), '2027-03');
  assert.equal(mesAoEditar(p3, { date: '2026-12-02', pay: 'Nubank', k: 'var' }), '2027-02');
  assert.equal(mesAoEditar(p3, { date: '2026-12-12', pay: 'Pix', k: 'var' }), '2027-02');
});

const emp = (x = {}) => ({ id: 'e', pessoa: 'Mãe', itens: [{ id: 'i', v: 1200, dt: '2026-10-01' }], pagamentos: [], ...x });
const fin = (x = {}) => ({ id: 'f', pessoa: 'Banco', tipo: 'parc', itens: [], pagamentos: [], parc: { n: 10, v: 400, ini: '2026-12', dia: 20, antes: 0, ...x } });

test('jornada: dívida atrasada ou sem combinado é fogo; em dia, não', () => {
  hojeE('2026-12-19');
  const tres = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m) => tx('in', 3000, m + '-01'));
  const fase = (dividas) => jornada((dados({ tx: tres, dividas }), '2026-12'));
  assert.equal(fase([]).fase, 3);
  assert.equal(fase([fin()]).fase, 3); // vence amanhã
  let j = fase([fin({ dia: 18 })]);
  assert.deepEqual([j.fase, j.atrasada, j.semCombinado], [1, 400, 0]);
  assert.equal(fase([fin({ dia: 18, auto: true, autoDesde: '2026-12' })]).fase, 3); // lançada sozinha
  j = fase([emp()]);
  assert.deepEqual([j.fase, j.atrasada, j.semCombinado], [1, 0, 1200]);
  assert.equal(fase([emp({ mensal: 300, dia: 25 })]).fase, 3);
  assert.equal(fase([emp({ mensal: 300, dia: 5 })]).atrasada, 300);
  assert.equal(fase([emp({ mensal: 300, dia: 5, pagamentos: [{ id: 'p', v: 300, dt: '2026-12-05', m: '2026-12' }] })]).fase, 3);
  assert.equal(fase([emp({ pagamentos: [{ id: 'p', v: 1200, dt: '2026-12-05', m: '2026-12' }] })]).fase, 3); // quitada
  // Mês que já passou não é julgado pelas dívidas de hoje.
  dados({ tx: tres, dividas: [emp()] });
  assert.equal(jornada('2026-11').fase, 3);
});

test('entrada prevista continua no mês que passou até confirmar ou pular', () => {
  hojeE('2027-01-03');
  const S = dados({ tx: [tx('var', 50, '2026-12-10')], entFixas: [{ id: 'sal', d: 'Salário', v: 3000, dia: 5, ini: '2026-11' }] });
  const ver = (m) => calc(m).prevLst.map((p) => p.d);
  assert.deepEqual(ver('2026-12'), ['Salário']);
  assert.deepEqual(ver('2026-11'), []); // mês sem nenhum lançamento não cobra
  assert.deepEqual(ver('2027-01'), ['Salário']);
  assert.equal(calc('2026-12').ent, 0);
  S.tx.push(tx('in', 3000, '2026-12-05', { d: ' salario ' })); // anotada à mão
  assert.deepEqual(ver('2026-12'), []);
  S.tx.pop();
  S.entPulo = { '2026-12|sal': 1 };
  assert.deepEqual(previstas('2026-12', S.tx), []);
});

test('empréstimo combinado some dos meses depois de quitado', () => {
  hojeE('2026-12-19');
  const S = dados({ dividas: [emp({ itens: [{ id: 'i', v: 700, dt: '2026-11-01' }], mensal: 300, dia: 5 })] });
  const v = (m) => agendaMes(m).map((x) => x.v);
  assert.deepEqual([v('2026-12'), v('2027-01'), v('2027-02'), v('2027-03'), v('2028-06')], [[300], [300], [100], [], []]);
  // Pagando dezembro, os meses seguintes não mudam.
  S.dividas[0].pagamentos.push({ id: 'p', v: 300, dt: '2026-12-05', m: '2026-12' });
  assert.deepEqual([v('2027-01'), v('2027-02'), v('2027-03')], [[300], [100], []]);
});

test('planilha: assinaturas, dívidas pagas e recebidos entram, e os totais batem com o Mês', () => {
  hojeE('2026-12-19');
  dados({
    cards: CARTOES,
    tx: [tx('in', 3000, '2026-12-01', { d: 'Salário' }), tx('var', 100, '2026-12-03', { d: 'Pizza', os: [{ w: 'Ana', v: 40 }] }), tx('divpag', 70, '2026-12-04', { d: 'Pago antigo' })],
    rc: { '2026-12|Ana': '2026-12-06' },
    assin: [{ id: 'a', n: 'Netflix', v: 50, dia: 8, cartao: 'Nubank', desde: '2025-11', ini: '2025-11', ativo: true }],
    dividas: [emp({ pagamentos: [{ id: 'p', v: 300, dt: '2026-12-05', m: '2026-12' }, { id: 'q', v: 20, dt: '2026-12-05', m: '2026-12', ac: 1 }] })],
  });
  const l = planilha('2026').split('\r\n').slice(1).map((x) => x.split(';'));
  const dez = l.filter((x) => x[1] === 'dez/2026').map((x) => [x[2], x[3], x[7], x[9]]);
  assert.deepEqual(dez, [
    ['Salário', 'Entrada', '3000,00', '3000,00'],
    ['Pizza', 'Gasto variável', '100,00', '60,00'],
    ['Pago antigo', 'Pagamento de dívida', '70,00', '70,00'],
    ['Pagamento para Mãe', 'Pagamento de dívida', '300,00', '300,00'],
    ['Recebido de Ana', 'Recebido de outra pessoa', '40,00', ''],
    ['Netflix', 'Assinatura', '50,00', '50,00'],
  ]);
  assert.equal(l.filter((x) => x[2] === 'Netflix').length, 12);
  assert.deepEqual(anosComDados(), ['2026', '2025']);
  assert.equal(planilha('').split('\r\n').filter((x) => x.includes('Netflix')).length, 14);
});

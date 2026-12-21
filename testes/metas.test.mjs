// Metas: quanto tem, ritmo e previsão, tirar dinheiro e comprar sem descontar duas vezes.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, resumoAno } from '../src/lib/calc.js';
import {
  apagarGuardado, comprarItem, criarMeta, desfazerCompra, excluirMeta, guardado, guardadoAntes, historico, listaCompras, mudarGuardadoAntes, painelMetas, situacao, tirarDaMeta, apagarAnotacao,
} from '../src/lib/metas.js';
import { mesDaCompra } from '../src/lib/faturas.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const meta = (id, t, outros = {}) => ({ id, n: 'Meta ' + id, t, dep: [], ...outros });
const guardou = (v, date, id) => tx('inv', v, date, { meta: id });

test('meta: soma lançamentos ligados e o que já estava anotado nas versões antigas', () => {
  hojeE('2026-12-15');
  const S = dados({
    goals: [meta('a', 1000, { dep: [{ id: 'x', d: '2026-01-10', v: 200 }] })],
    tx: [guardou(300, '2026-11-05', 'a'), guardou(50, '2026-12-05', undefined), guardou(99, '2027-01-05', 'a')],
  });
  assert.equal(guardado(S.goals[0]), 500); // sem meta e mês futuro não contam
  assert.equal(situacao(S.goals[0]).falta, 500);
  assert.equal(situacao(S.goals[0]).pct, 50);
});

test('ritmo: média dos últimos 3 meses, previsão e quanto precisa por mês', () => {
  hojeE('2026-12-15');
  const S = dados({
    goals: [meta('n', 3000, { pz: '2027-03', dep: [{ id: 'x', d: '2026-06-01', v: 700, a: 1 }] }), meta('v', 8000, { pz: '2027-07', dep: [{ id: 'y', d: '2026-06-01', v: 700, a: 1 }] })],
    tx: [
      guardou(400, '2026-10-05', 'n'), guardou(400, '2026-11-05', 'n'), guardou(400, '2026-12-05', 'n'),
      guardou(300, '2026-07-05', 'v'), guardou(400, '2026-08-05', 'v'), guardou(350, '2026-10-05', 'v'), guardou(450, '2026-11-05', 'v'), guardou(250, '2026-12-10', 'v'),
    ],
  });
  const n = situacao(S.goals[0]);
  assert.deepEqual([n.guardado, n.ritmo, n.chega, n.precisa, n.estado], [1900, 400, '2027-03', 366.67, 'ok']);
  const v = situacao(S.goals[1]);
  assert.deepEqual([v.guardado, v.ritmo, v.chega, v.precisa, v.estado], [2450, 350, '2028-04', 792.86, 'baixo']);
});

test('ritmo: o mês atual vazio não derruba a média', () => {
  hojeE('2026-12-01');
  const S = dados({ goals: [meta('a', 5000)], tx: [guardou(300, '2026-09-05', 'a'), guardou(300, '2026-10-05', 'a'), guardou(300, '2026-11-05', 'a')] });
  assert.equal(situacao(S.goals[0]).ritmo, 300);
  assert.equal(situacao(S.goals[0]).estado, 'livre');
});

test('ritmo: meta antiga com um depósito só divide pelos 3 meses; meta nova, pelos meses que tem', () => {
  hojeE('2026-12-15');
  const S = dados({
    goals: [meta('a', 600, { pz: '2026-11', dep: [{ id: 'x', d: '2026-05-01', v: 225 }] }), meta('b', 600, { cr: '2026-11' })],
    tx: [guardou(225, '2026-11-05', 'a'), guardou(100, '2026-12-05', 'b')],
  });
  const a = situacao(S.goals[0]);
  assert.deepEqual([a.ritmo, a.chega, a.estado], [75, '2027-02', 'passou']);
  assert.equal(situacao(S.goals[1]).ritmo, 50);
});

test('casos especiais: começou agora, parada, prazo passou e chegou', () => {
  hojeE('2026-12-15');
  const S = dados({
    goals: [meta('nova', 1600, { cr: '2026-12' }), meta('parada', 2400, { pz: '2027-08' }), meta('passou', 600, { pz: '2026-11' }), meta('chegou', 500), meta('zero', 500, { cr: '2026-10' })],
    tx: [guardou(200, '2026-12-05', 'nova'), guardou(600, '2026-03-05', 'parada'), guardou(225, '2026-11-05', 'passou'), guardou(500, '2026-11-05', 'chegou')],
  });
  assert.deepEqual(S.goals.map((g) => situacao(g).estado), ['nova', 'parada', 'passou', 'chegou', 'parada']);
  assert.equal(situacao(S.goals[0]).chega, '');
  assert.equal(situacao(S.goals[3]).chegouEm, '2026-11');
  const p = painelMetas();
  assert.deepEqual(p.abertas.map((s) => s.g.id), ['passou', 'nova', 'parada', 'zero']);
  assert.deepEqual(p.concluidas.map((s) => s.g.id), ['chegou']);
  assert.equal(p.comMeta, 200);
});

test('painel: guardado com e sem meta no mês, gráfico e próxima a chegar', () => {
  hojeE('2026-12-15');
  dados({
    goals: [meta('a', 1000), meta('b', 1000)],
    tx: [guardou(100, '2026-11-05', 'a'), guardou(100, '2026-12-05', 'a'), guardou(400, '2026-11-08', 'b'), guardou(400, '2026-12-08', 'b'), tx('inv', 150, '2026-12-12')],
  });
  const p = painelMetas();
  assert.deepEqual([p.comMeta, p.semMeta, p.guardado, p.total], [500, 150, 1000, 2000]);
  assert.equal(p.proxima.g.id, 'b');
  assert.deepEqual(p.grafico.map((x) => x.v), [0, 0, 0, 0, 500, 500]);
  assert.equal(p.media, 500);
});

test('tirar dinheiro para usar: volta para o saldo e não conta como "guardou" negativo', () => {
  hojeE('2026-12-15');
  const S = dados({ goals: [meta('a', 5000)], tx: [tx('in', 1000, '2026-12-01'), guardou(800, '2026-11-05', 'a'), guardou(200, '2026-12-05', 'a')] });
  assert.equal(calc('2026-12').saldo, 800);
  assert.equal(tirarDaMeta(S.goals[0], 1500, '2026-12-15', 'usar'), false); // mais do que tem
  assert.equal(tirarDaMeta(S.goals[0], 500, '2026-12-15', 'usar'), true);
  const c = calc('2026-12');
  assert.equal(guardado(S.goals[0]), 500);
  assert.deepEqual([c.saldo, c.inv, c.ret], [1300, 200, 500]);
  assert.equal(resumoAno('2026').inv, 1000);
  assert.equal(resumoAno('2026').ret, 500);
});

test('passar para outra meta ou deixar sem meta: o saldo não muda e dá para desfazer', () => {
  hojeE('2026-12-15');
  const S = dados({ goals: [meta('a', 5000), meta('b', 5000)], tx: [guardou(800, '2026-12-05', 'a')] });
  const [a, b] = S.goals;
  const antes = calc('2026-12').saldo;
  tirarDaMeta(a, 300, '2026-12-15', 'b');
  tirarDaMeta(a, 100, '2026-12-15', 'sem');
  assert.deepEqual([guardado(a), guardado(b)], [400, 300]);
  assert.equal(calc('2026-12').saldo, antes);
  apagarAnotacao(b.dep[0].id);
  assert.deepEqual([guardado(a), guardado(b)], [700, 0]);
});

test('comprar com o dinheiro da meta: só sai do saldo o que faltou', () => {
  hojeE('2026-12-18');
  const S = dados({
    goals: [meta('n', 3000)], lista: [{ id: 'i', n: 'Notebook', p: 'Alta', c: 3000, dt: '2027-03', ok: false, meta: 'n' }],
    tx: [tx('in', 5000, '2026-12-01'), guardou(1900, '2026-11-05', 'n')],
  });
  comprarItem(S.lista[0], { v: 3000, dt: '2026-12-18', m: '2026-12', c: 'Outros', pay: 'Pix', daMeta: true });
  const c = calc('2026-12');
  assert.equal(c.saldo, 5000 - 1100);
  assert.equal(c.sp.reduce((s, x) => s + x.v, 0), 3000); // a compra aparece inteira nos gastos
  assert.equal(S.lista[0].ok, true);
  assert.equal(situacao(S.goals[0]).estado, 'usada');
  assert.equal(guardado(S.goals[0]), 0);
});

test('comprar: sobra da meta fica sem meta; com o dinheiro do mês a meta não volta ao saldo', () => {
  hojeE('2026-12-18');
  const item = { id: 'i', n: 'Notebook', p: 'Alta', c: 3000, dt: '', ok: false, meta: 'n' };
  const base = () => dados({ goals: [meta('n', 3000)], lista: [{ ...item }], tx: [guardou(3000, '2026-11-05', 'n')] });
  let S = base();
  comprarItem(S.lista[0], { v: 2600, dt: '2026-12-18', m: '2026-12', c: '', pay: 'Pix', daMeta: true });
  assert.equal(calc('2026-12').saldo, 0);
  assert.equal(guardado(S.goals[0]), 0);
  assert.equal(historico(S.goals[0]).find((x) => x.tipo === 'semmeta').v, -400);
  S = base();
  comprarItem(S.lista[0], { v: 2600, dt: '2026-12-18', m: '2026-12', c: '', pay: 'Pix', daMeta: false });
  assert.equal(calc('2026-12').saldo, -2600);
  assert.equal(calc('2026-12').ret, 0);
});

test('desfazer a compra: o gasto sai e o dinheiro volta para a meta', () => {
  hojeE('2026-12-18');
  const S = dados({ goals: [meta('n', 3000)], lista: [{ id: 'i', n: 'Notebook', p: 'Alta', c: 3000, dt: '', ok: false, meta: 'n' }], tx: [guardou(3000, '2026-11-05', 'n')] });
  comprarItem(S.lista[0], { v: 2600, dt: '2026-12-18', m: '2026-12', c: '', pay: 'Pix', n: 2, daMeta: true });
  assert.equal(S.tx.length, 4);
  desfazerCompra(S.lista[0]);
  assert.equal(S.tx.length, 1);
  assert.equal(guardado(S.goals[0]), 3000);
  assert.equal(situacao(S.goals[0]).estado, 'chegou');
  assert.deepEqual(S.lista[0], { id: 'i', n: 'Notebook', p: 'Alta', c: 3000, dt: '', ok: false, meta: 'n' });
});

test('excluir a saída de uma meta já usada reabre a meta', () => {
  hojeE('2026-12-18');
  const S = dados({ goals: [meta('c', 500)], tx: [guardou(500, '2026-12-05', 'c')] });
  tirarDaMeta(S.goals[0], 500, '2026-12-18', 'usar');
  apagarGuardado(S.tx.find((t) => t.v < 0).id);
  assert.equal(S.goals[0].fim, undefined);
  assert.equal(guardado(S.goals[0]), 500);
});

test('comprar parcelado: as parcelas somam o valor pago e seguem nos meses seguintes', () => {
  hojeE('2026-12-18');
  const S = dados({ lista: [{ id: 'i', n: 'Sofá', p: 'Média', c: 1000, dt: '', ok: false }] });
  comprarItem(S.lista[0], { v: 1000, dt: '2026-12-18', m: '2027-01', c: '', pay: 'Pix', n: 3 });
  assert.deepEqual(S.tx.map((t) => [t.m, t.par, t.v]), [['2027-01', '1/3', 333.34], ['2027-02', '2/3', 333.33], ['2027-03', '3/3', 333.33]]);
});

test('compra no cartão depois do fechamento cai na fatura seguinte', () => {
  hojeE('2026-12-18');
  dados({ cards: [{ n: 'Nubank', c: '#000', cl: 10 }, { n: 'Inter', c: '#111' }] });
  assert.equal(mesDaCompra('Nubank', '2026-12-18'), '2027-01');
  assert.equal(mesDaCompra('Nubank', '2026-12-09'), '2026-12');
  assert.equal(mesDaCompra('Inter', '2026-12-18'), '2026-12');
  assert.equal(mesDaCompra('Pix', '2026-12-18'), '2026-12');
});

test('usar todo o dinheiro de uma meta que chegou: continua em Concluídas', () => {
  hojeE('2026-12-18');
  const S = dados({ goals: [meta('c', 2000)], tx: [guardou(2000, '2026-12-05', 'c')] });
  tirarDaMeta(S.goals[0], 2000, '2026-12-18', 'usar');
  assert.equal(painelMetas().concluidas[0].estado, 'usada');
});

test('virar meta e excluir meta: o item e os lançamentos do Mês continuam', () => {
  hojeE('2026-12-18');
  const S = dados({ goals: [], lista: [{ id: 'i', n: 'Cadeira', p: 'Alta', c: 1200, dt: '2027-02-15', ok: false }, { id: 'j', n: 'Air fryer', p: 'Média', c: 450, dt: '', ok: false }] });
  assert.equal(listaCompras().total, 1650);
  const g = criarMeta({ n: 'Cadeira', t: 1200, pz: '2027-02', cor: '#E17055', antes: 100, item: S.lista[0] });
  assert.equal(guardadoAntes(g), 100);
  mudarGuardadoAntes(g, 0);
  assert.equal(guardado(g), 0);
  assert.equal(listaCompras().total, 450); // o que virou meta não soma
  S.tx.push(guardou(200, '2026-12-05', g.id));
  excluirMeta(g);
  assert.equal(S.goals.length, 0);
  assert.equal(S.tx.length, 1);
  assert.equal(S.tx[0].meta, undefined);
  assert.equal(calc('2026-12').inv, 200);
  assert.equal(S.lista[0].meta, undefined);
});

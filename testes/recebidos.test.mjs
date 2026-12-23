// O "recebido" guarda o que a pessoa pagou: o que for dividido depois fica em aberto.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { aReceber, calc, gruposPendentes, mensagemCobrar, mensagemCobranca, repasse } from '../src/lib/calc.js';
import { painelAno } from '../src/lib/ano.js';
import { planilha, renomearPessoa } from '../src/lib/ajustes.js';
import { buscarTudo } from '../src/lib/busca.js';
import { acertar } from '../src/lib/dividas.js';
import { aindaPrevisto } from '../src/lib/previsao.js';
import {
  abatimentos, corrigirPagamento, descontar, desfazerPagamento, faltaCom, grupoDe, incluirNoPagamento, itensDoPagamento, levarDescontos, ondeDescontar, receber, seDividir, tirarDescontos, valorDosItens,
} from '../src/lib/recebidos.js';

afterEach(voltarRelogio);
const DEZ = '2026-12|Ana';
/** Gasto de quem a parte da pessoa é v */
const parte = (d, v, date, outros = {}) => tx('var', v * 2, date, { d, os: [{ w: outros.w || 'Ana', v }], ...outros });
const nomes = (l) => l.map((q) => [q.x.d, q.v]);
const jaPagouDezembro = () => {
  hojeE('2026-12-10');
  const S = dados({ tx: [parte('Mercado', 96, '2026-12-02'), parte('Farmácia', 42, '2026-12-05'), parte('Feira', 78, '2026-12-08')] });
  receber(grupoDe(DEZ), '2026-12');
  hojeE('2026-12-23');
  return S;
};

test('dividido depois que a pessoa pagou: só o novo fica em aberto', () => {
  const S = jaPagouDezembro();
  assert.deepEqual([calc('2026-12').rec, calc('2026-12').pen, grupoDe(DEZ).recebido], [216, 0, true]);
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  const g = grupoDe(DEZ);
  assert.deepEqual([g.v, g.pago, g.aberto, g.aMais, g.recebido], [246, 216, 30, 0, false]);
  assert.deepEqual(g.abertos.map((a) => [a.x.d, a.v, a.sit]), [['Padaria', 30, 'depois']]);
  assert.deepEqual(nomes(g.pgs[0].itens), [['Mercado', 96], ['Farmácia', 42], ['Feira', 78]]);
  const c = calc('2026-12');
  assert.deepEqual([c.rec, c.pen, c.recLst.map((x) => [x.v, x.date])], [216, 30, [[216, '2026-12-10']]]);
  // Cobrar, previsão e Ano só com o que falta
  assert.equal(aReceber().Ana.tot, 30);
  assert.match(mensagemCobrar('Ana', aReceber().Ana.it), /do pagamento de Padaria \(dez\/2026\): R\$\s30,00/);
  assert.deepEqual(aindaPrevisto('2026-12').voltaLst, [{ w: 'Ana', v: 30, itens: ['Padaria'] }]);
  const { div } = painelAno('2026');
  assert.deepEqual([div.pagou, div.recebeu, div.falta, div.faltaDe], [246, 216, 30, ['Ana']]);
});

test('o que falta tem um check só dele, e cada um pode ser desfeito', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  receber(grupoDe(DEZ), '2026-12');
  let g = grupoDe(DEZ);
  assert.deepEqual([g.pgs.map((p) => [p.v, p.dt, nomes(p.itens).length]), g.aberto, S.rc[DEZ]], [[[216, '2026-12-10', 3], [30, '2026-12-23', 1]], 0, '2026-12-23']);
  // Desfaz o primeiro: o segundo continua
  const volta = desfazerPagamento(DEZ, g.pgs[0].id);
  g = grupoDe(DEZ);
  assert.deepEqual([g.pago, g.aberto, nomes(g.abertos).map((x) => x[0])], [30, 216, ['Mercado', 'Farmácia', 'Feira']]);
  volta();
  assert.deepEqual([grupoDe(DEZ).pago, grupoDe(DEZ).aberto], [246, 0]);
  // Desfaz os dois: volta a ser como quem nunca pagou
  grupoDe(DEZ).pgs.forEach((p) => desfazerPagamento(DEZ, p.id));
  assert.deepEqual([S.rc[DEZ], S.rcPg[DEZ], calc('2026-12').pen, grupoDe(DEZ).abertos[0].sit], [false, undefined, 246, '']);
});

test('dados de antes: a marca vira um pagamento com o que já estava lá, e os números não mudam', () => {
  hojeE('2026-12-23');
  const antigos = () => ({
    tx: [
      parte('Mercado', 96, '2026-12-02', { id: 'a' }), parte('Pizza', 50, '2026-11-05', { id: 'b' }), parte('Livro', 40, '2026-11-08', { id: 'c' }),
      parte('Uber', 15, '2026-10-08', { id: 'd', w: 'Bia' }),
    ],
    ab: { '2026-11|Ana': [{ id: 'x', v: 20, d: 'almoço', dt: '2026-11-20' }] },
    rc: { [DEZ]: '2026-12-10', '2026-11|Ana': '2026-12-03', '2026-10|Bia': true, '2026-09|Ana': '2026-09-30', '2026-12|Ana|as1': '2026-12-01' },
    rcMes: { '2026-11|Ana': '2026-12' },
    assin: [{ id: 'as1', n: 'Música', v: 20, modo: 'rodizio', eu: false, parts: ['Ana'], ini: '2026-12', desde: '2026-12', ativo: true, resp: {} }],
  });
  const S = dados(antigos());
  assert.deepEqual(S.rcPg['2026-11|Ana'].map(({ dt, m, v, it }) => ({ dt, m, v, it })), [{ dt: '2026-12-03', m: '2026-12', v: 70, it: { b: 50, c: 40 } }]);
  assert.deepEqual([S.rcPg['2026-10|Bia'][0].dt, S.rc['2026-10|Bia']], ['', true]);
  assert.deepEqual([S.rc['2026-09|Ana'], S.rcPg['2026-12|Ana|as1'], S.rc['2026-12|Ana|as1']], [false, undefined, '2026-12-01']); // sem gasto nenhum; assinatura
  // Dezembro recebeu 96 (dele), 70 (de novembro) e 20 (assinatura)
  assert.deepEqual([calc('2026-12').rec, calc('2026-11').rec, calc('2026-10').rec, gruposPendentes().length], [186, 0, 15, 0]);
  assert.deepEqual([calc('2026-12', true).saldo, calc('2026-11', true).saldo], [calc('2026-12').saldo, calc('2026-11').saldo]);
  // Abrir de novo não muda nada, e o que for dividido agora fica em aberto
  const pg = JSON.stringify(S.rcPg);
  const T = dados(JSON.parse(JSON.stringify(S)));
  assert.equal(JSON.stringify(T.rcPg), pg);
  T.tx.push(parte('Padaria', 30, '2026-11-28'));
  assert.deepEqual(gruposPendentes().map((g) => [g.key, g.aberto]), [['2026-11|Ana', 30]]);
});

test('desmarcado ou marcado de novo numa versão antiga (que não conhece os pagamentos): vale a marca', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  const abrir = (rc) => dados(JSON.parse(JSON.stringify({ ...S, rc })));
  assert.deepEqual([abrir({ [DEZ]: '2026-12-10' }).rcPg[DEZ].length, grupoDe(DEZ).aberto], [1, 30]); // nada mudou
  assert.deepEqual([abrir({ [DEZ]: false }).rcPg[DEZ], grupoDe(DEZ).aberto], [undefined, 246]);
  assert.deepEqual([abrir({ [DEZ]: '2026-12-23' }).rcPg[DEZ][0].v, grupoDe(DEZ).aberto], [246, 0]);
});

test('lápis: com um crédito maior que a conta, tudo o que a pessoa pagar é a mais', () => {
  const S = dados({ tx: [parte('Luz', 30, '2026-12-08')], ab: { [DEZ]: [{ id: 'c', v: 50, d: '', dt: '2026-12-01', de: '2026-11|Ana' }] }, rc: { [DEZ]: '2026-12-10' }, rcPg: { [DEZ]: [{ id: 'p', dt: '2026-12-10', m: '2026-12', v: 10, it: {} }] } });
  const g = grupoDe(DEZ);
  assert.deepEqual([S.rcPg[DEZ].length, g.aberto, g.aMais, faltaCom(g, 'p', 10), faltaCom(g, 'p', 25)], [1, 0, 30, -30, -45]);
});

test('o mês virou: em janeiro aparece só o que falta, e recebido lá entra em janeiro', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'), parte('Mercado', 84, '2027-01-03'));
  hojeE('2027-01-05');
  let c = calc('2027-01');
  assert.deepEqual(c.grupos.concat(c.atrasados).map((g) => [g.key, g.aberto]), [['2027-01|Ana', 84], [DEZ, 30]]);
  assert.equal(aReceber().Ana.tot, 114);
  receber(c.atrasados[0], '2027-01');
  c = calc('2027-01');
  assert.deepEqual([c.rec, c.recLst.map((x) => [x.v, x.atrasoDe])], [30, [[30, '2026-12']]]);
  assert.deepEqual([calc('2026-12').rec, calc('2027-01', true).rec, calc('2026-12', true).rec], [216, 30, 216]);
  assert.deepEqual(grupoDe(DEZ).pgs.map((p) => p.m), ['2026-12', '2027-01']);
  assert.deepEqual(buscarTudo('ana', 'x').meses.map((x) => [x.m, x.itens.filter((i) => i.tag === 'recebido').map((i) => i.v)]), [['2027-01', [30]], ['2026-12', [216]]]);
  assert.match(planilha('2027'), /05\/01\/2027;jan\/2027;Recebido de Ana;Recebido de outra pessoa;;;;30,00/);
});

test('lápis: pagou outro valor, e o resto fica em aberto na ordem em que foi anotado', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  const pg = grupoDe(DEZ).pgs[0].id;
  assert.deepEqual([faltaCom(grupoDe(DEZ), pg, 216), faltaCom(grupoDe(DEZ), pg, 100), faltaCom(grupoDe(DEZ), pg, 250)], [30, 146, -4]);
  corrigirPagamento(grupoDe(DEZ), pg, { v: 100, dt: '2026-12-09' });
  let g = grupoDe(DEZ);
  assert.deepEqual([g.pago, g.aberto, S.rc[DEZ]], [100, 146, '2026-12-09']);
  assert.deepEqual(g.abertos.map((a) => [a.x.d, a.v, a.sit]), [['Farmácia', 38, 'parte'], ['Feira', 78, 'parte'], ['Padaria', 30, 'depois']]);
  assert.deepEqual(aReceber().Ana.it.map((x) => [x.n, x.v, x.pago]), [['Farmácia', 38, 4], ['Feira', 78, 0], ['Padaria', 30, 0]]);
  // Pagou tudo, até o que veio depois
  corrigirPagamento(g, pg, { v: 246, dt: '2026-12-09' });
  g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.aMais, g.pgs[0].itens.length], [0, 0, 4]);
  // Só o dia
  corrigirPagamento(g, pg, { v: 246, dt: '2026-12-11' });
  assert.deepEqual([S.rcPg[DEZ][0].dt, S.rcPg[DEZ][0].v, calc('2026-12').recLst[0].date], ['2026-12-11', 246, '2026-12-11']);
  // Dado de antes com um item que entrou depois: corrigir o valor deixa o último em aberto
  corrigirPagamento(g, pg, { v: 216, dt: '2026-12-11' });
  assert.deepEqual(nomes(grupoDe(DEZ).abertos), [['Padaria', 30]]);
});

test('lápis: um gasto do meio da lista não foi pago (já estava marcado antes da 2.17)', () => {
  // Marca da 2.16 com tudo junto, e abatimentos: Luz entrou depois, mas nasceu paga
  const S = jaPagouDezembro();
  dados(JSON.parse(JSON.stringify({ ...S, rcPg: undefined, ab: { [DEZ]: [{ id: 'a1', v: 50, d: 'Mercado', dt: '2026-12-09' }] } })));
  let g = grupoDe(DEZ);
  const p = g.pgs[0];
  const [mercado, farmacia, feira] = g.itens.map((q) => q.x.id);
  assert.deepEqual([p.v, g.aberto, calc('2026-12').rec], [166, 0, 166]);
  // Desmarcar a Farmácia (42) tira só ela do valor
  const l = itensDoPagamento(g, p.id, p.v, p.itens.map((q) => q.x.id));
  assert.deepEqual(l.map((q) => [q.x.d, q.cheio, q.pago]), [['Mercado', 96, 96], ['Farmácia', 42, 42], ['Feira', 78, 78]]);
  const v = valorDosItens(g, p.id, l.filter((q) => q.x.id !== farmacia));
  assert.equal(v, 124);
  corrigirPagamento(g, p.id, { v, dt: '2026-12-10', marcados: [mercado, feira] });
  g = grupoDe(DEZ);
  assert.deepEqual([g.pago, g.aberto, nomes(g.abertos), nomes(g.pgs[0].itens)], [124, 42, [['Farmácia', 42]], [['Mercado', 96], ['Feira', 78]]]);
  assert.deepEqual([g.abertos[0].sit, g.pgs[0].abats.map((a) => a.v), g.desconto], ['parte', [50], 0]);
  assert.deepEqual([calc('2026-12').rec, aReceber().Ana.it.map((x) => [x.n, x.v])], [124, [['Farmácia', 42]]]);
  // Abrir de novo mostra a Farmácia desmarcada; digitar mais do que os marcados cobre o que sobrou
  const ids = g.pgs[0].itens.map((q) => q.x.id);
  assert.deepEqual(itensDoPagamento(g, p.id, 124, ids).map((q) => q.pago), [96, 0, 78]);
  assert.deepEqual(itensDoPagamento(g, p.id, 134, ids).map((q) => q.pago), [96, 10, 78]);
  assert.deepEqual(itensDoPagamento(g, p.id, 100, ids).map((q) => q.pago), [96, 0, 54]);
  // Pagou depois: dois pagamentos, e o primeiro só mexe no que é dele
  receber(g, '2026-12', '2026-12-23');
  g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.pgs.map((q) => q.v), itensDoPagamento(g, p.id, 124, ids).map((q) => q.x.d)], [0, [124, 42], ['Mercado', 'Feira']]);
  // Marcar de volta, com tudo num pagamento só
  desfazerPagamento(DEZ, g.pgs[1].id);
  g = grupoDe(DEZ);
  const todos = itensDoPagamento(g, p.id, 124, ids);
  corrigirPagamento(g, p.id, { v: valorDosItens(g, p.id, todos), dt: '2026-12-10', marcados: todos.map((q) => q.x.id) });
  assert.deepEqual([grupoDe(DEZ).aberto, grupoDe(DEZ).pago], [0, 166]);
});

test('lápis: marcar também o que foi anotado depois; desmarcado, ele continua como "anotado depois"', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  let g = grupoDe(DEZ);
  const p = g.pgs[0].id;
  const id = (d) => g.itens.find((q) => q.x.d === d).x.id;
  const todos = itensDoPagamento(g, p, 216, g.pgs[0].itens.map((q) => q.x.id));
  assert.deepEqual(todos.map((q) => q.pago), [96, 42, 78, 0]);
  corrigirPagamento(g, p, { v: valorDosItens(g, p, todos), dt: '2026-12-10', marcados: todos.map((q) => q.x.id) });
  g = grupoDe(DEZ);
  assert.deepEqual([g.pago, g.aberto], [246, 0]);
  corrigirPagamento(g, p, { v: 204, dt: '2026-12-10', marcados: [id('Mercado'), id('Feira'), id('Padaria')] });
  assert.deepEqual(grupoDe(DEZ).abertos.map((a) => [a.x.d, a.v, a.sit]), [['Farmácia', 42, 'parte']]);
  // Trocar um gasto por outro sem mudar o valor também vale
  S.tx.push(parte('Luz', 42, '2026-12-23'));
  g = grupoDe(DEZ);
  corrigirPagamento(g, p, { v: 204, dt: '2026-12-10', marcados: [id('Farmácia'), id('Feira'), id('Padaria')] });
  assert.deepEqual(grupoDe(DEZ).abertos.map((a) => [a.x.d, a.v, a.sit]), [['Mercado', 42, 'parte'], ['Luz', 42, 'depois']]);
});

test('gasto já pago que aumentou: só a diferença; que diminuiu: desconta no mês seguinte', () => {
  const S = jaPagouDezembro();
  S.tx[1].os[0].v = 57; // Farmácia, de 42 para 57
  let g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.abertos.map((a) => [a.x.d, a.v, a.sit, a.era])], [15, [['Farmácia', 15, 'mudou', 42]]]);
  assert.deepEqual(nomes(g.pgs[0].itens)[1], ['Farmácia', 42]);
  S.tx[1].os[0].v = 30;
  g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.aMais, g.recebido, nomes(g.pgs[0].itens)[1]], [0, 12, true, ['Farmácia', 30]]);
  assert.deepEqual([calc('2026-12').rec, aReceber().Ana], [216, undefined]); // o dinheiro que entrou não muda
  // Descontar em janeiro: vira abatimento lá, e aqui fica resolvido
  S.tx.push(parte('Mercado', 84, '2027-01-03'));
  assert.deepEqual(ondeDescontar(g), { chave: '2027-01|Ana', m: '2027-01', v: 12 });
  descontar(g);
  assert.deepEqual([grupoDe(DEZ).aMais, grupoDe(DEZ).descontos.length, grupoDe('2027-01|Ana').aberto], [0, 1, 72]);
  assert.deepEqual([calc('2026-12').rec, calc('2027-01').rec, calc('2027-01').pen, calc('2027-01').abg.length], [216, 0, 72, 0]);
  // Desfazer o pagamento de dezembro tira o desconto junto; desfazer o desfazer traz os dois de volta
  const volta = desfazerPagamento(DEZ, S.rcPg[DEZ][0].id);
  assert.deepEqual([grupoDe(DEZ).aberto, grupoDe('2027-01|Ana').aberto, S.ab['2027-01|Ana']], [204, 84, undefined]);
  volta();
  assert.deepEqual([grupoDe(DEZ).aMais, grupoDe('2027-01|Ana').aberto], [0, 72]);
  tirarDescontos(DEZ);
  assert.deepEqual([grupoDe(DEZ).aMais, grupoDe('2027-01|Ana').aberto], [12, 84]);
});

test('dois pagamentos: o que passou da conta fica no pagamento em que sobrou', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  receber(grupoDe(DEZ), '2026-12');
  const onde = () => {
    const g = grupoDe(DEZ);
    return [g.pgs.indexOf(g.daSobra), g.aMais];
  };
  assert.deepEqual(onde(), [1, 0]); // nada sobrou: o último
  S.tx[0].os[0].v = 90; // Mercado, do primeiro pagamento
  assert.deepEqual(onde(), [0, 6]);
  descontar(grupoDe(DEZ));
  assert.deepEqual(onde(), [0, 0]);
  S.tx[3].os[0].v = 12; // Padaria, do segundo
  assert.deepEqual(onde(), [1, 18]);
});

test('pagou a mais: desconta primeiro do que já está atrasado, e a sobra não se perde', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Bolo', 5, '2026-11-20'));
  S.tx[0].os[0].v = 84;
  descontar(grupoDe(DEZ)); // 12 a mais: 5 para o atrasado de novembro
  assert.deepEqual([grupoDe('2026-11|Ana').aberto, grupoDe(DEZ).aMais, aReceber().Ana], [0, 7, undefined]);
  descontar(grupoDe(DEZ)); // o resto vai para janeiro, que ainda está vazio
  assert.deepEqual([abatimentos('2027-01|Ana').map((a) => [a.v, a.de]), grupoDe(DEZ).aMais], [[[7, DEZ]], 0]);
  // Em janeiro ela só deve 4: sobram 3, que passam para fevereiro
  S.tx.push(parte('Café', 4, '2027-01-09'));
  hojeE('2027-01-10');
  const jan = grupoDe('2027-01|Ana');
  assert.deepEqual([jan.aberto, jan.aMais], [0, 3]);
  descontar(jan);
  assert.deepEqual([grupoDe('2027-01|Ana').aMais, abatimentos('2027-02|Ana')[0].v], [0, 3]);
});

test('o desconto que não foi usado até o fim do mês segue para o próximo', () => {
  const S = jaPagouDezembro();
  S.tx[0].os[0].v = 81; // pagou 15 a mais
  descontar(grupoDe(DEZ));
  hojeE('2027-01-31');
  assert.equal(levarDescontos(), false); // janeiro ainda não acabou
  // Janeiro acabou sem nada dividido com ela: vai tudo para fevereiro
  hojeE('2027-02-03');
  assert.equal(levarDescontos(), true);
  assert.deepEqual([S.ab['2027-01|Ana'], abatimentos('2027-02|Ana').map((a) => [a.v, a.de])], [undefined, [[15, DEZ]]]);
  assert.equal(levarDescontos(), false);
  // Em fevereiro ela só deve 4: os outros 11 vão para março, e dezembro continua resolvido
  S.tx.push(parte('Café', 4, '2027-02-10'));
  assert.deepEqual([grupoDe('2027-02|Ana').aberto, grupoDe('2027-02|Ana').aMais, aReceber().Ana], [0, 11, undefined]);
  hojeE('2027-03-01');
  assert.equal(levarDescontos(), true);
  assert.deepEqual([abatimentos('2027-02|Ana').map((a) => a.v), abatimentos('2027-03|Ana').map((a) => a.v)], [[4], [11]]);
  assert.deepEqual([grupoDe(DEZ).aMais, grupoDe(DEZ).descontos.map((d) => [d.chave, d.a.v])], [0, [['2027-02|Ana', 4], ['2027-03|Ana', 11]]]);
  // Com algo atrasado, desconta primeiro dele
  S.tx.push(parte('Bolo', 5, '2027-01-20'), parte('Suco', 2, '2027-02-20'));
  hojeE('2027-04-02');
  assert.equal(levarDescontos(), true);
  assert.deepEqual([abatimentos('2027-01|Ana').map((a) => a.v), abatimentos('2027-02|Ana').map((a) => a.v), abatimentos('2027-03|Ana').length, abatimentos('2027-04|Ana').map((a) => a.v)], [[5], [4, 2], 0, [4]]);
  assert.deepEqual([aReceber().Ana, grupoDe(DEZ).aMais], [undefined, 0]);
});

test('assinatura grátis dividida (valor zero) não atrapalha', () => {
  hojeE('2026-12-23');
  dados({ assin: [{ id: 'as1', n: 'Teste grátis', v: 0, modo: 'igual', eu: true, parts: ['Ana'], ini: '2026-12', desde: '2026-12', ativo: true, resp: {} }] });
  const g = grupoDe('2026-12|Ana|as1');
  assert.deepEqual([g.aberto, g.recebido, g.abertos.length, aReceber().Ana], [0, false, 1, undefined]);
});

test('no mesmo mês, o que sobrou de um gasto cobre o outro', () => {
  const S = jaPagouDezembro();
  S.tx[0].os[0].v = 81; // sobraram 15
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  let g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.aMais, g.desconto, nomes(g.abertos)], [15, 0, 15, [['Padaria', 30]]]);
  assert.deepEqual(aReceber().Ana.it.map((x) => [x.n, x.v]), [['Padaria', 15]]);
  S.tx[3].os[0].v = 15;
  g = grupoDe(DEZ);
  assert.deepEqual([g.recebido, g.abertos, nomes(g.pgs[0].itens).pop()], [true, [], ['Padaria', 15]]);
});

test('gasto apagado ou que mudou de mês: o que entrou continua nas Entradas', () => {
  const S = jaPagouDezembro();
  const feira = S.tx.pop();
  assert.deepEqual([grupoDe(DEZ).aMais, calc('2026-12').rec], [78, 216]);
  S.tx = [];
  let c = calc('2026-12');
  assert.deepEqual([c.rec, c.grupos.map((g) => [g.key, g.v, g.pago, g.aMais, g.itens.length])], [216, [[DEZ, 0, 216, 216, 0]]]);
  assert.equal(aReceber().Ana, undefined);
  // Mudou para janeiro: lá fica em aberto e dá para descontar
  S.tx = [{ ...feira, m: '2027-01' }];
  descontar(grupoDe(DEZ));
  assert.deepEqual([grupoDe('2027-01|Ana').aberto, grupoDe(DEZ).aMais], [0, 0]);
  desfazerPagamento(DEZ, S.rcPg[DEZ][0].id);
  c = calc('2026-12');
  assert.deepEqual([c.rec, c.grupos.length, grupoDe('2027-01|Ana').aberto], [0, 0, 78]);
});

test('abatimento depois do pagamento desconta do que está em aberto; desfeito, volta a faltar', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Padaria', 30, '2026-12-22'));
  S.ab = { [DEZ]: [{ id: 'x', v: 10, d: 'café', dt: '2026-12-22' }] };
  let g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.desconto, g.abats.length, g.pgs[0].abats.length], [20, 10, 1, 0]);
  receber(g, '2026-12');
  g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, calc('2026-12').rec, g.pgs[1].abats.length, g.pgs[0].abats.length], [0, 236, 1, 0]);
  S.ab = {};
  g = grupoDe(DEZ);
  assert.deepEqual([g.aberto, g.abertos.map((a) => [a.x.d, a.v, a.sit])], [10, [['Padaria', 10, 'parte']]]);
  assert.deepEqual(nomes(g.pgs[1].itens), [['Padaria', 20]]);
  // Acerto com a dívida só usa o que falta
  S.dividas = [{ id: 'd', pessoa: 'Ana', itens: [{ id: 'i', v: 100, dt: '2026-12-01' }], pagamentos: [] }];
  assert.equal(acertar(S.dividas[0], '2026-12'), 10);
  assert.equal(grupoDe(DEZ).aberto, 0);
});

test('ao dividir: avisa que já pagou, e a parte pode entrar junto no que foi pago', () => {
  const S = jaPagouDezembro();
  assert.deepEqual(seDividir('Ana', '2026-12', undefined, 30), { pago: 216, dt: '2026-12-10', n: 1, tudo: true, fica: 30 });
  assert.equal(seDividir('Ana', '2027-01', undefined, 30), null);
  assert.equal(seDividir('Bia', '2026-12', undefined, 30), null);
  // Mudar a divisão de um gasto já pago: só o que passa do que ela pagou
  assert.deepEqual([seDividir('Ana', '2026-12', S.tx[0].id, 100).fica, seDividir('Ana', '2026-12', S.tx[0].id, 96).fica, seDividir('Ana', '2026-12', S.tx[0].id, 90).fica], [4, 0, 0]);
  const t = parte('Padaria', 30, '2026-12-22');
  S.tx.push(t);
  incluirNoPagamento(t, 'Ana');
  const g = grupoDe(DEZ);
  assert.deepEqual([g.pgs.length, g.pago, g.aberto, S.rc[DEZ], calc('2026-12').rec], [1, 246, 0, '2026-12-10', 246]);
  // Quem ainda não pagou o mês não é marcado por engano
  const u = parte('Cinema', 20, '2027-01-04');
  S.tx.push(u);
  incluirNoPagamento(u, 'Ana');
  assert.deepEqual([S.rc['2027-01|Ana'], grupoDe('2027-01|Ana').aberto], [undefined, 20]);
});

test('assinatura: a marca vale pelo repasse inteiro, e dá para anotar que pagou só uma parte', () => {
  hojeE('2026-12-23');
  const a = { id: 'as1', n: 'Filmes', v: 40, modo: 'igual', eu: true, parts: ['Ana'], ini: '2026-12', desde: '2026-12', ativo: true, resp: {} };
  const S = dados({ assin: [a] });
  const k = '2026-12|Ana|as1';
  receber(grupoDe(k), '2026-12');
  assert.deepEqual([S.rc[k], S.rcPg[k], calc('2026-12').rec, repasse(a, 'Ana', '2026-12', 20).recebido], ['2026-12-23', undefined, 20, true]);
  a.v = 44; // mudou o preço: continua valendo inteiro, como sempre foi
  assert.deepEqual([calc('2026-12').rec, calc('2026-12').pen], [22, 0]);
  corrigirPagamento(grupoDe(k), '', { v: 22, dt: '2026-12-20' });
  assert.deepEqual([S.rc[k], S.rcPg[k]], ['2026-12-20', undefined]);
  corrigirPagamento(grupoDe(k), '', { v: 15, dt: '2026-12-20' });
  assert.deepEqual([grupoDe(k).aberto, calc('2026-12').rec, calc('2026-12').pen], [7, 15, 7]);
  assert.match(mensagemCobranca(a, 'Ana', '2026-12'), /A sua parte: R\$\s7,00\./);
  receber(grupoDe(k), '2026-12');
  assert.deepEqual([grupoDe(k).aberto, calc('2026-12').rec], [0, 22]);
  grupoDe(k).pgs.forEach((p) => desfazerPagamento(k, p.id));
  assert.deepEqual([S.rc[k], S.rcPg[k], calc('2026-12').pen], [false, undefined, 22]);
  const volta = (receber(grupoDe(k), '2026-12'), desfazerPagamento(k, ''));
  volta();
  assert.equal(S.rc[k], '2026-12-23');
});

test('juntar duas pessoas: o que cada uma pagou se soma, e o que faltava continua faltando', () => {
  const S = jaPagouDezembro();
  S.tx.push(parte('Cinema', 25, '2026-12-12', { w: 'Aninha' }), parte('Doce', 9, '2026-11-12', { w: 'Aninha' }));
  renomearPessoa('Aninha', 'Ana');
  assert.deepEqual([grupoDe(DEZ).pago, nomes(grupoDe(DEZ).abertos)], [216, [['Cinema', 25]]]); // só a Ana tinha pago
  assert.equal(grupoDe('2026-11|Ana').aberto, 9);

  const T = jaPagouDezembro();
  T.tx.push(parte('Cinema', 25, '2026-12-12', { w: 'Aninha' }), parte('Show', 40, '2027-01-08', { w: 'Aninha' }));
  receber(grupoDe('2026-12|Aninha'), '2026-12', '2026-12-05');
  T.tx[4].os[0].v = 32;
  T.tx[3].os[0].v = 20;
  descontar(grupoDe('2026-12|Aninha'));
  renomearPessoa('Aninha', 'Ana');
  const g = grupoDe(DEZ);
  assert.deepEqual([g.pgs.map((p) => p.dt), g.pago, g.aberto, g.aMais, T.rc[DEZ], T.rc['2026-12|Aninha']], [['2026-12-05', '2026-12-10'], 241, 0, 0, '2026-12-10', undefined]);
  assert.deepEqual([g.descontos.length, grupoDe('2027-01|Ana').aberto], [1, 27]);
});

test('milhares de combinações: nenhum real aparece nem some', () => {
  hojeE('2027-02-15');
  let semente = 7;
  const sorteio = (n) => (semente = (semente * 48271) % 2147483647) % n;
  const perto = (a, b, o) => assert.ok(Math.abs(a - b) < 0.006, o + ': ' + a + ' e ' + b);
  const MESES = ['2026-12', '2027-01', '2027-02'];
  for (let rodada = 0; rodada < 60; rodada++) {
    const S = dados();
    const feito = [];
    for (let passo = 0; passo < 45; passo++) {
      const m = MESES[sorteio(3)];
      const chave = m + '|Ana';
      const g = grupoDe(chave);
      const v = (sorteio(9000) + 50) / 100;
      const qual = sorteio(11);
      const t = S.tx[sorteio(S.tx.length || 1)];
      feito.push(qual.toString(11));
      if (qual <= 1) S.tx.push(parte('Gasto ' + passo, v, m + '-05', { m }));
      else if (qual === 2 && t) t.os[0].v = v;
      else if (qual === 3 && t) S.tx = S.tx.filter((x) => x !== t);
      else if (qual === 4 && g && g.aberto > 0.004) receber(g, MESES[Math.max(MESES.indexOf(m), sorteio(3))]);
      else if (qual === 5 && g && g.pgs.length) desfazerPagamento(chave, g.pgs[sorteio(g.pgs.length)].id);
      else if (qual === 6 && g && g.pgs.length) corrigirPagamento(g, g.pgs[sorteio(g.pgs.length)].id, { v, dt: '2027-02-10' });
      else if (qual === 7 && g && g.aberto > 0.02) S.ab = { ...S.ab, [chave]: abatimentos(chave).concat({ id: 'a' + passo, v: Math.round(g.aberto * 50) / 100, d: '', dt: '2027-02-10' }) };
      else if (qual === 8 && g && g.aMais > 0.004) descontar(g);
      else if (qual === 9) levarDescontos();
      else if (qual === 10 && g && g.pgs.length) {
        // Escolhe os gastos pagos no lápis: os marcados ficam pagos inteiros
        const p = g.pgs[sorteio(g.pgs.length)];
        const l = itensDoPagamento(g, p.id, p.v, p.itens.map((q) => q.x.id)).filter(() => sorteio(3));
        const novo = valorDosItens(g, p.id, l);
        if (novo > 0.004) {
          corrigirPagamento(g, p.id, { v: novo, dt: '2027-02-11', marcados: l.map((q) => q.x.id) });
          const y = grupoDe(chave);
          if (!y.descontos.length && !abatimentos(chave).length) assert.ok(!y.abertos.some((a) => l.some((q) => q.x.id === a.x.id)), 'rodada ' + rodada + ', passos ' + feito.join('') + ' (marcado e em aberto)');
        }
      }

      const onde = 'rodada ' + rodada + ', passos ' + feito.join('');
      let saldo = 0;
      let deve = 0;
      const gs = MESES.concat('2027-03', '2027-04').map((x) => [x, grupoDe(x + '|Ana')]);
      gs.forEach(([x, y]) => {
        const meus = sum(abatimentos(x + '|Ana').filter((a) => !a.de));
        const bruto = y ? y.bruto : 0;
        if (y) {
          assert.ok(y.aberto >= 0 && y.aMais >= 0 && !(y.aberto > 0.004 && y.aMais > 0.004), onde);
          perto(sum(y.abertos) - y.desconto, y.pgs.length || y.aberto > 0.004 ? y.aberto : sum(y.abertos) - y.desconto, onde + ' (o que falta de cada gasto)');
          perto(sum(y.pgs.flatMap((p) => p.itens)) + sum(y.abertos), bruto, onde + ' (cada gasto aparece uma vez)');
          assert.equal(y.pgs.flatMap((p) => p.abats).length + y.abats.length, abatimentos(y.key).length, onde + ' (abatimentos)');
        }
        const credito = sum(abatimentos(x + '|Ana').filter((a) => a.de));
        saldo += y ? y.aberto - y.aMais : -credito;
        deve += Math.max(0, bruto - meus) - (y ? y.pago : 0);
      });
      perto(saldo, deve, onde + ' (o que falta, menos o que pagou a mais)');
      perto(sum(MESES.map((x) => ({ v: calc(x).rec }))), sum(Object.keys(S.rcPg || {}).filter((k) => S.rc[k]).flatMap((k) => S.rcPg[k])), onde + ' (Entradas)');
      MESES.forEach((x) => perto(calc(x).saldo, calc(x, true).saldo, onde + ' (cálculo rápido)'));
      const p = aReceber().Ana;
      perto(p ? p.tot : 0, sum(gs.filter(([x, y]) => y && x <= '2027-02').map(([, y]) => ({ v: y.aberto }))), onde + ' (Cobrar)');
      if (p) perto(sum(p.it), p.tot, onde + ' (itens de Cobrar)');
    }
  }
});

function sum(l) {
  return l.reduce((s, x) => s + x.v, 0);
}

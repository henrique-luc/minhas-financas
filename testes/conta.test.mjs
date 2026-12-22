// Saldo da conta, cobrança num total só e busca em todos os meses.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { aReceber, calc, mensagemCobrar } from '../src/lib/calc.js';
import { pessoas } from '../src/lib/ajustes.js';
import { deveAMim } from '../src/lib/dividas.js';
import { anotarDiferenca, contaHoje, contaNoMes, informarConta } from '../src/lib/conta.js';
import { buscarTudo, filtroBusca } from '../src/lib/busca.js';
import { ev } from '../src/lib/util.js';

afterEach(voltarRelogio);
// Só os totais, conferindo antes que as linhas mostradas somam exatamente até eles
const conta = (m) => {
  const { partes: p, falta: f, informado, ...c } = contaNoMes(m);
  const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.011, m + ': ' + a + ' x ' + b);
  const meio = c.quando === 'atual' ? c.hoje : c.quando === 'passado' ? c.fim : c.ini;
  if (p) perto(c.ini + p.entrou - p.saiu - p.guardou, meio);
  if (f) perto(meio + f.entrou - f.saiu - f.guardou - f.faturas + f.volta - f.dividas - f.dia, c.fim);
  return c;
};
const limpo = (t) => t.replace(/\u00a0/g, ' ');
const cartoes = () => [{ n: 'Nubank', c: '#111111', cl: 14, vc: 23 }];

test('conta: soma o que acontece depois de informar e leva para o mês seguinte', () => {
  hojeE('2026-12-10');
  const S = dados({ cards: cartoes(), tx: [tx('in', 4000, '2026-12-05'), tx('var', 350, '2026-12-08', { pay: 'Nubank' })] });
  assert.equal(contaHoje(), null);
  assert.equal(contaNoMes('2026-12'), null);
  informarConta(3260);
  assert.equal(contaHoje(), 3260);
  S.tx.push(tx('var', 60, '2026-12-10'));
  assert.equal(contaHoje(), 3200); // Pix sai na hora; o cartão, só na fatura
  assert.deepEqual(conta('2026-12'), { quando: 'atual', ini: -740, hoje: 3200, fim: 2850 });
  assert.deepEqual(contaNoMes('2026-11'), { antes: '2026-12' });
  assert.equal(conta('2027-01').ini, 2850);
  S.cp['2026-12|Nubank'] = true;
  assert.equal(contaHoje(), 2850);
  hojeE('2027-01-03');
  S.tx.push(tx('in', 100, '2027-01-02'));
  assert.equal(contaHoje(), 2950);
  assert.deepEqual(conta('2026-12'), { quando: 'passado', ini: -740, fim: 2850 });
});

test('cálculo rápido dá o mesmo saldo, com recebidos atrasados', () => {
  hojeE('2026-12-10');
  dados({
    tx: [tx('var', 90, '2026-10-01', { os: [{ w: 'Ana', v: 30 }] }), tx('var', 60, '2026-11-01', { os: [{ w: 'Bia', v: 20 }] }), tx('in', 10, '2026-12-01')],
    rc: { '2026-10|Ana': '2026-12-02' }, rcMes: { '2026-10|Ana': '2026-12' },
  });
  for (const m of ['2026-10', '2026-11', '2026-12']) assert.equal(calc(m, true).saldo, calc(m).saldo);
  assert.equal(calc('2026-12', true).saldo, 40);
});

test('conta: data futura só conta no dia, e o que foi pago adiantado conta já', () => {
  hojeE('2026-12-10');
  const S = dados({ cards: cartoes(), tx: [tx('var', 100, '2026-12-28'), tx('var', 40, '2026-12-09', { m: '2027-01' }), tx('var', 80, '2026-12-20', { pay: 'Nubank', m: '2027-01' })] });
  informarConta(1000);
  assert.equal(contaHoje(), 1000);
  assert.equal(conta('2026-12').fim, 900); // só falta o do dia 28; os 40 de janeiro já saíram
  assert.equal(conta('2027-01').fim, 820); // tudo pago: 1000 - 100 - 80
  S.cp['2027-01|Nubank'] = true; // pagou a fatura de janeiro antes
  assert.equal(contaHoje(), 920);
  assert.equal(conta('2027-01').fim, 820);
  hojeE('2026-12-28');
  assert.equal(contaHoje(), 820);
  hojeE('2027-01-15');
  assert.equal(contaHoje(), 820);
});

test('conta: metas, dívidas e dividido recebido mexem; fatura antiga em aberto entra na previsão', () => {
  hojeE('2026-12-10');
  const S = dados({
    cards: cartoes(),
    semDia: 1,
    dividas: [{ id: 'd', pessoa: 'Bia', itens: [{ id: 'i', v: 500, dt: '2026-01-01' }], pagamentos: [] }],
    tx: [tx('var', 90, '2026-12-01', { os: [{ w: 'Ana', v: 30 }] }), tx('var', 200, '2026-12-01', { pay: 'Nubank' })],
  });
  informarConta(1000);
  S.tx.push(tx('inv', 300, '2026-12-10'), tx('inv', -50, '2026-12-10'));
  assert.equal(contaHoje(), 750);
  S.dividas[0].pagamentos.push({ id: 'p', v: 100, dt: '2026-12-10', m: '2026-12' });
  S.rc['2026-12|Ana'] = '2026-12-10';
  assert.equal(contaHoje(), 680);
  hojeE('2027-01-10');
  assert.equal(contaHoje(), 680);
  assert.equal(conta('2027-01').fim, 480);
});

test('conta: as linhas mostram de onde vem o saldo', () => {
  hojeE('2026-12-10');
  const S = dados({
    cards: cartoes(),
    tx: [tx('in', 4000, '2026-12-05'), tx('var', 1500, '2026-12-08'), tx('var', 500, '2026-12-01', { pay: 'Nubank' }), tx('var', 70, '2026-12-20'), tx('inv', 200, '2026-12-09'), tx('in', 3000, '2026-12-10', { m: '2027-01' })],
  });
  informarConta(6300);
  const c = contaNoMes('2026-12');
  assert.deepEqual([c.ini, c.partes, c.falta, c.informado], [1000, { entrou: 7000, saiu: 1500, guardou: 200 }, { entrou: 0, saiu: 70, guardou: 0, faturas: 500, volta: 0, dividas: 0, dia: 0 }, true]);
  assert.equal(conta('2026-12').fim, 5730); // o salário de janeiro já caiu: conta em dezembro
  assert.deepEqual([conta('2027-01').ini, contaNoMes('2027-01').falta.entrou], [5730, 0]); // e não de novo em janeiro
  S.contaOff = 1; // esconder não muda nada
  assert.equal(contaHoje(), 6300);
});

test('conta: acertar só o saldo, ou anotar a diferença', () => {
  hojeE('2026-12-10');
  const S = dados({ tx: [tx('in', 500, '2026-12-05')] });
  informarConta(500);
  informarConta(475);
  assert.deepEqual([contaHoje(), S.conta.length, S.tx.length], [475, 1, 1]);
  anotarDiferenca(-25);
  assert.deepEqual([contaHoje(), calc('2026-12').saldo], [450, 475]);
  anotarDiferenca(10);
  assert.equal(contaHoje(), 460);
  hojeE('2027-02-01');
  informarConta(-20); // cheque especial
  assert.equal(contaHoje(), -20);
  assert.equal(conta('2026-12').fim, 460); // o passado continua como estava
});

test('cobrar: gastos divididos e assinaturas num total só, igual em todas as páginas', () => {
  hojeE('2026-12-21');
  const S = dados({
    me: { nome: 'Teste', pix: 'pix@teste' },
    tx: [
      tx('fixo', 180, '2026-11-15', { d: 'Luz', os: [{ w: 'Ana', v: 90 }] }), tx('var', 125, '2026-12-08', { d: 'Mercado', os: [{ w: 'Ana', v: 62.5 }] }),
      tx('var', 80, '2026-12-11', { d: 'Pizza', os: [{ w: 'Ana', v: 40 }] }), tx('var', 20, '2025-02-01', { d: 'Antigo', os: [{ w: 'Bia', v: 10 }] }),
      tx('var', 20, '2027-01-01', { d: 'Futuro', os: [{ w: 'Ana', v: 10 }] }),
    ],
    assin: [{ id: 'net', n: 'Netflix', v: 55.9, dia: 22, cartao: 'Pix', desde: '2026-11', ini: '2026-11', ativo: true, eu: true, parts: ['Ana'], modo: 'igual' }],
  });
  const a = aReceber().Ana;
  assert.deepEqual([a.tot, a.div, a.as, a.it.length], [248.4, 192.5, 55.9, 5]);
  const c = calc('2026-12');
  const noMes = c.grupos.concat(c.atrasados).filter((g) => g.w === 'Ana' && !g.recebido).reduce((s, g) => s + g.v, 0);
  assert.equal(Math.round(noMes * 100) / 100, 248.4);
  assert.equal(pessoas().find((p) => p.n === 'Ana').deve, 248.4);
  assert.equal(deveAMim('Ana').reduce((s, g) => s + g.v, 0).toFixed(2), '248.40');
  assert.equal(c.atrasados.some((g) => g.w === 'Bia'), true); // mais de 12 meses

  assert.equal(limpo(mensagemCobrar('Ana Souza', a.it)),
    'Oi, Ana! Passando pra lembrar do que ficou pendente:\n• Luz (nov/2026): R$ 90,00\n• Netflix (nov e dez/2026): R$ 55,90\n• Mercado (dez/2026): R$ 62,50\n• Pizza (dez/2026): R$ 40,00\nTotal: R$ 248,40.\nPix: pix@teste');
  assert.equal(limpo(mensagemCobrar('Ana', a.it.slice(0, 1))), 'Oi, Ana! Passando pra lembrar do pagamento de Luz (nov/2026): R$ 90,00.\nPix: pix@teste');
  assert.equal(mensagemCobrar('Ana', []), '');

  // O abatimento sai dos itens e a soma continua batendo
  S.ab = { '2026-12|Ana': [{ id: 'x', v: 70, dt: '2026-12-10' }] };
  const d = aReceber().Ana;
  assert.deepEqual(d.it.filter((x) => !x.as && x.m === '2026-12').map((x) => [x.n, x.v, x.abat]), [['Pizza', 32.5, 7.5]]);
  assert.equal(d.tot, 178.4);
  S.rc['2026-11|Ana'] = '2026-12-20';
  assert.equal(aReceber().Ana.tot, 88.4);
});

test('busca: texto sem acento, pessoa, ou valor', () => {
  const f = (b, t, v) => filtroBusca(b)(t, v);
  assert.equal(f('farmacia', ['Farmácia Central'], 1), true);
  assert.deepEqual(['89,90', '89.90', 'R$ 89,9', '89'].map((b) => f(b, ['x'], 89.9)), [true, true, true, true]);
  assert.deepEqual([f('89', ['x'], 890), f('9,90', ['x'], 89.9), f('1.500', ['x'], 1500), f('x', ['x'], 5)], [false, false, true, true]);
});

test('busca em todos os meses: do mais novo ao mais antigo, assinatura numa linha só', () => {
  hojeE('2026-12-21');
  dados({
    tx: [tx('var', 10, '2026-07-01', { d: 'Farmácia' }), tx('var', 20, '2026-11-02', { d: 'Farmácia' }), tx('var', 30, '2026-11-20', { d: 'Farmácia' }), tx('var', 5, '2026-12-01', { d: 'Farmácia' }), tx('var', 60, '2026-10-01', { d: 'Pizza', os: [{ w: 'Ana', v: 30 }] })],
    rc: { '2026-10|Ana': '2026-11-03' }, rcMes: { '2026-10|Ana': '2026-11' },
    dividas: [{ id: 'd', pessoa: 'Ana', itens: [], pagamentos: [{ id: 'p', v: 15, dt: '2026-09-01', m: '2026-09' }] }],
    assin: [{ id: 'n', n: 'Netflix', v: 50, dia: 1, cartao: 'Pix', desde: '2026-10', ini: '2026-10', ativo: true, parts: [], modo: 'sozinho', prev: [{ ate: '2026-10', cfg: { v: 40 } }] }],
  });
  const r = buscarTudo('farmacia', '2026-12');
  assert.deepEqual(r.meses.map((x) => [x.m, x.itens.map((i) => i.v)]), [['2026-11', [30, 20]], ['2026-07', [10]]]);
  assert.deepEqual(buscarTudo('ana', '2026-12').meses.map((x) => [x.m, x.itens[0].tag || 'tx']), [['2026-11', 'recebido'], ['2026-10', 'tx'], ['2026-09', 'dívida']]);
  const n = buscarTudo('netflix', '2026-12');
  assert.deepEqual([n.meses.length, n.assin[0].n, n.assin[0].total], [0, 3, 140]);
});

test('valor digitado com ponto de milhar', () => {
  assert.deepEqual(['1.500', '3.235,00', '1.234.567,89', '12.50', '10,5*2', '1.500+1,5', '0.125'].map(ev), [1500, 3235, 1234567.89, 12.5, 21, 1501.5, 0.13]);
});

// Próximos meses, "Gasto que vem", previsão usada no Mês e limites por categoria.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { calc } from '../src/lib/calc.js';
import { addM } from '../src/lib/util.js';
import { trocarCategoria } from '../src/lib/ajustes.js';
import { avisos, dispensar } from '../src/lib/avisos.js';
import { contaNoMes, informarConta } from '../src/lib/conta.js';
import { apagarGastoQueVem, gastoQueVem, gastoRepete, ligarAoPrevisto, pagarPrevisto, repetirGasto } from '../src/lib/gastosFixos.js';
import { definirLimite, limiteDe, limitesDoMes, mediaCategoria, situacaoLimite } from '../src/lib/limites.js';
import { aindaPrevisto, divididoPrevisto, mediaDia, sobraPrevista } from '../src/lib/previsao.js';
import { foraDaConta, oQueAcaba, proximosMeses } from '../src/lib/proximos.js';

afterEach(voltarRelogio);
const perto = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.011, (msg || '') + ' ' + a + ' x ' + b);
const parcelas = (d, v, n, de) => Array.from({ length: n }, (_, i) => tx('var', v, de + '-01', { m: addM(de, i), d, pay: 'Nubank', par: i + 1 + '/' + n, grp: d }));

/** O mesmo exemplo do desenho aprovado (dados inventados) */
function exemplo(extra = {}) {
  hojeE('2026-12-22');
  return dados({
    cards: [{ n: 'Nubank', c: '#111111' }],
    entFixas: [{ id: 's', d: 'Salário', v: 4800, dia: 5, ini: '2027-01' }],
    gasFixos: [['Aluguel', 1450], ['Luz', 180], ['Internet', 120]].map(([d, v]) => ({ id: d, d, v, dia: 10, c: 'Casa', pay: 'Pix', ini: '2027-01' })),
    assin: [
      { id: 'n', n: 'Netflix', v: 60, dia: 5, cartao: 'Pix', desde: '2027-01', ini: '2027-01', ativo: true, eu: true, parts: ['Ana', 'Pedro'], modo: 'igual' },
      { id: 'p', n: 'Spotify', v: 41, dia: 5, cartao: 'Pix', desde: '2027-01', ini: '2027-01', ativo: true, eu: true, parts: [], modo: 'sozinho' },
    ],
    dividas: [
      { id: 'b', pessoa: 'Banco Fictício', itens: [], pagamentos: [], tipo: 'parc', parc: { n: 24, v: 390, ini: '2027-01', dia: 10, antes: 0 } },
      { id: 'm', pessoa: 'Maria', itens: [{ id: 'i', v: 1500, dt: '2026-11-01' }], pagamentos: [{ id: 'x', v: 300, dt: '2026-12-15', m: '2026-12' }], mensal: 300, dia: 15 },
      { id: 'j', pessoa: 'João', itens: [{ id: 'k', v: 800, dt: '2026-11-01' }], pagamentos: [], tipo: 'pagou' },
    ],
    tx: [
      ...['2026-09', '2026-10', '2026-11'].map((m) => tx('var', 1050, m + '-10', { c: 'Mercado' })), tx('var', 1050, '2026-12-10', { c: 'Mercado' }),
      ...parcelas('Notebook', 320, 10, '2026-12'), ...parcelas('Geladeira', 417, 6, '2026-10'), ...parcelas('Viagem', 460, 3, '2026-12'),
    ],
    cp: { '2026-10|Nubank': true, '2026-11|Nubank': true, '2026-12|Nubank': true },
    ...extra,
  });
}

test('divididos: no mês que ainda não começou, mostra também a parte das pessoas no que está previsto', () => {
  hojeE('2027-01-01');
  dados({
    gasFixos: [
      { id: 'a', d: 'Aluguel', v: 1200, dia: 10, c: 'Casa', pay: 'Pix', ini: '2026-12', os: [{ w: 'Ana', v: 400 }, { w: 'Caio', v: 400 }] },
      { id: 'l', d: 'Luz', v: 90, dia: 8, c: 'Casa', pay: 'Pix', ini: '2026-12', os: [{ w: 'Ana', v: 45 }] },
      { id: 'n', d: 'Internet', v: 100, dia: 8, c: 'Casa', pay: 'Pix', ini: '2026-12' },
    ],
    tx: [tx('var', 200, '2026-12-20', { m: '2027-02', d: 'Cafeteira', pay: 'Nubank', os: [{ w: 'Ana', v: 100 }] }), tx('in', 10, '2026-12-01')],
  });
  const ver = (m) => divididoPrevisto(m, calc(m).gprevLst).map((x) => [x.w, x.v, x.l.map((i) => i.d)]);
  assert.deepEqual(ver('2027-02'), [['Ana', 445, ['Aluguel', 'Luz']], ['Caio', 400, ['Aluguel']]]);
  assert.deepEqual(ver('2027-01').map((x) => x[1]), [445, 400]);
  assert.deepEqual(ver('2026-12'), []); // mês que já passou: só o que foi anotado
  // o que já foi anotado continua separado, e a previsão soma os dois
  const c = calc('2027-02');
  assert.deepEqual(c.grupos.map((g) => [g.w, g.aberto]), [['Ana', 100]]);
  assert.equal(aindaPrevisto('2027-02', c).volta, 945);
  // anotou o aluguel: sai do previsto e vira conta de verdade
  pagarPrevisto(c.gprevLst.find((p) => p.id === 'a'), { v: 1200, date: '2027-02-10', pay: 'Pix' });
  assert.deepEqual(ver('2027-02'), [['Ana', 45, ['Luz']]]);
  assert.deepEqual(calc('2027-02').grupos.map((g) => [g.w, g.aberto]), [['Ana', 500], ['Caio', 400]]);
});

test('próximos meses: os números do desenho, e as linhas somam até a sobra', () => {
  exemplo();
  gastoQueVem({ d: 'IPVA', v: 620, m: '2027-02', pay: 'Pix', c: 'Carro' });
  informarConta(2140);
  const r = proximosMeses(6);
  assert.deepEqual(r.meses.map((x) => x.sobra), [52, -568, 512, 929, 1229, 1229]);
  assert.deepEqual(r.meses.map((x) => x.est), ['aperto', 'falta', 'sobra', 'sobra', 'sobra', 'sobra']);
  assert.deepEqual([r.total, r.pior.m, r.banco, r.semEntrada, r.vazio], [3383, '2027-02', 5523, false, false]);
  const l = proximosMeses(12);
  assert.deepEqual([l.total, l.banco], [11717, 13857]);
  l.meses.forEach((x, i) => {
    perto(x.totEntra - x.totSai, x.sobra, x.m);
    perto(x.banco.fim, x.banco.ini + x.sobra, x.m);
    assert.equal(x.banco.fim, contaNoMes(x.m).fim); // o mesmo número que o Mês mostra
    if (i) assert.equal(x.banco.ini, l.meses[i - 1].banco.fim);
  });
  const fev = r.meses[1];
  assert.deepEqual(fev.entra.map((x) => [x.nome, x.det, x.v]), [['Salário', 'dia 5', 4800], ['Pessoas te devolvem', 'Ana e Pedro · Netflix', 40]]);
  assert.deepEqual(fev.sai.map((x) => [x.nome, x.det.replace(/\u00a0/g, ' '), x.v]), [
    ['Contas que se repetem', 'Aluguel, Luz e Internet', 1750], ['IPVA', 'só neste mês', 620],
    ['Parcelas no cartão', 'Notebook 3/10, Geladeira 5/6 e Viagem 3/3', 1197], ['Dívidas', 'Banco Fictício R$ 390 e Maria R$ 300', 690],
    ['Assinaturas', 'Netflix e Spotify', 101], ['Dia a dia', 'estimativa, pela sua média', 1050],
  ]);
});

test('o que acaba, e o que fica fora da conta', () => {
  const S = exemplo();
  assert.deepEqual(oQueAcaba(6).map((x) => [x.nome, x.m, x.v]), [['Viagem', '2027-02', 460], ['Geladeira', '2027-03', 417], ['Dívida com Maria', '2027-04', 300]]);
  assert.equal(oQueAcaba(12).at(-1).nome, 'Notebook');
  S.assin[0].fim = '2027-04';
  assert.deepEqual(oQueAcaba(6).filter((x) => x.tipo === 'assin').map((x) => [x.nome, x.m, x.v]), [['Netflix', '2027-03', 20]]);
  assert.deepEqual(foraDaConta().map((x) => [x.dv.pessoa, x.v, x.podeCombinar]), [['João', 800, false]]);
});

test('sem o dia a dia; sem banco; sem salário; sem nada', () => {
  const S = exemplo({ semDia: 1 });
  let r = proximosMeses(6);
  assert.deepEqual([r.meses[0].sobra, r.banco, r.meses[0].sai.some((x) => x.nome === 'Dia a dia')], [1102, null, false]);
  S.entFixas = [];
  assert.equal(proximosMeses(6).semEntrada, true);
  dados();
  r = proximosMeses(6);
  assert.deepEqual([r.vazio, r.media, r.total], [true, null, 0]);
});

test('compra já anotada no mês entra no dia a dia, sem contar duas vezes', () => {
  const S = exemplo();
  S.tx.push(tx('var', 200, '2026-12-28', { m: '2027-01', d: 'Farmácia', os: [{ w: 'Ana', v: 50 }] }));
  const jan = proximosMeses(6).meses[0];
  assert.equal(jan.sobra, 52); // 150 seus já estavam na média; os 50 da Ana voltam
  assert.deepEqual(jan.sai.filter((x) => x.nome === 'Dia a dia').map((x) => x.v), [1100]);
  S.semDia = 1;
  assert.deepEqual(proximosMeses(6).meses[0].sai.at(-1), { nome: 'Compras já anotadas', det: 'Farmácia', v: 200 });
});

test('previsão do Mês: dívidas, o que devolvem e o dia a dia pelos dias que faltam', () => {
  hojeE('2026-12-21');
  const S = dados({
    tx: [tx('var', 310, '2026-11-10'), tx('in', 1000, '2026-12-01'), tx('fixo', 100, '2026-12-02', { d: 'Luz', os: [{ w: 'Ana', v: 40 }] })],
    dividas: [
      { id: 'a', pessoa: 'Loja', itens: [], pagamentos: [], tipo: 'parc', parc: { n: 5, v: 70, ini: '2026-10', dia: 28, antes: 0 } }, // out e nov vencidas
      { id: 'b', pessoa: 'Bia', itens: [{ id: 'i', v: 90, dt: '2026-11-01' }], pagamentos: [], mensal: 50, dia: 5 },
    ],
  });
  const ver = (m) => {
    const c = calc(m);
    const p = aindaPrevisto(m, c);
    return [p.volta, p.dividas, p.dia, sobraPrevista(c, p)];
  };
  assert.deepEqual(mediaDia(), { v: 310, n: 1, cats: ['Outros'], mais: false });
  assert.deepEqual(ver('2026-12'), [40, 260, 100, 580]); // 1000 - 100 + 40 - (70 + 140 + 50) - 310 * 10/31
  assert.deepEqual(ver('2027-01'), [0, 110, 310, -420]); // Bia: só os 40 que faltam
  assert.deepEqual(ver('2026-11'), [0, 0, 0, -310]); // mês fechado não muda
  S.tx.push(tx('var', 290, '2026-12-20')); // quase tudo da média já foi
  assert.equal(ver('2026-12')[2], 20);
});

test('gasto que vem: só no mês escolhido, some quando pago e não vira conta que repete', () => {
  exemplo();
  const e = gastoQueVem({ d: 'IPVA', v: 620, m: '2027-02', pay: 'Pix', c: 'Carro' });
  const ver = (m) => calc(m).gprevLst.filter((p) => p.so).map((p) => p.d + ' ' + p.v);
  assert.deepEqual([ver('2027-01'), ver('2027-02'), ver('2027-03')], [[], ['IPVA 620'], []]);
  gastoQueVem({ id: e.id, d: 'IPVA', v: 600, m: '2027-03', pay: 'Pix', c: 'Carro' });
  assert.deepEqual([ver('2027-02'), ver('2027-03')], [[], ['IPVA 600']]);
  const t = pagarPrevisto(calc('2027-03').gprevLst.find((p) => p.so), { v: 610, date: '2027-03-04', pay: 'Pix' });
  assert.deepEqual([ver('2027-03'), gastoRepete(t), t.m, t.c], [[], false, '2027-03', 'Carro']);
  t.m = '2027-02'; // mudou de mês depois de pago: não volta a aparecer
  assert.deepEqual(ver('2027-03'), []);
  repetirGasto(t, true); // a pessoa quis repetir: vira conta normal
  assert.deepEqual([e.so, gastoRepete(t), calc('2027-06').gprevLst.some((p) => p.d === 'IPVA')], [undefined, true, true]);

  const f = gastoQueVem({ d: 'Matrícula', v: 300, m: '2027-01', pay: 'Pix', c: '' });
  const mao = tx('fixo', 320, '2027-01-08', { d: 'matricula' });
  assert.deepEqual([ligarAoPrevisto(mao), mao.ef], [false, f.id]); // liga os dois, mas não manda repetir
  apagarGastoQueVem(f.id);
  assert.deepEqual(ver('2027-01'), []);
});

test('limites: só a sua parte, avisos perto e acima, e a categoria renomeada leva o limite', () => {
  hojeE('2026-12-20');
  const S = dados({
    cats: ['Mercado', 'Restaurantes', 'Lazer', 'Feira'],
    tx: [
      tx('var', 1000, '2026-12-01', { c: 'Mercado', os: [{ w: 'Ana', v: 380 }] }), tx('var', 310, '2026-12-02', { c: 'Restaurantes' }), tx('var', 80, '2026-12-02', { c: 'Lazer' }),
      tx('var', 200, '2026-11-02', { c: 'Lazer' }), tx('var', 70, '2026-10-02', { c: 'Lazer' }), tx('var', 999, '2026-08-02', { c: 'Lazer' }),
    ],
  });
  assert.deepEqual(mediaCategoria('Lazer'), { v: 135, n: 2 });
  definirLimite('Mercado', 700);
  definirLimite('Restaurantes', 250);
  definirLimite('Lazer', 200);
  assert.deepEqual(limitesDoMes('2026-12').map((x) => [x.c, x.usado, x.est, x.resta]), [['Mercado', 620, 'perto', 80], ['Restaurantes', 310, 'passou', -60], ['Lazer', 80, '', 120]]);
  assert.deepEqual([limiteDe('Lazer', '2026-11'), limiteDe('Lazer', '2027-03')], [0, 200]);
  assert.deepEqual([situacaoLimite(100, 100).est, situacaoLimite(80, 100).est, situacaoLimite(79, 100).est], ['cheio', 'perto', '']);
  const ver = () => avisos().filter((a) => a.tipo === 'limite').map((a) => a.c + ' ' + a.est);
  assert.deepEqual(ver(), ['Restaurantes passou', 'Mercado perto']);
  dispensar(avisos().find((a) => a.c === 'Mercado').chave);
  assert.deepEqual(ver(), ['Restaurantes passou']);
  S.tx.push(tx('var', 100, '2026-12-20', { c: 'Mercado' })); // o "Ok" era só do "perto"
  assert.deepEqual(ver(), ['Mercado passou', 'Restaurantes passou']);
  trocarCategoria('Lazer', 'Diversão');
  trocarCategoria('Mercado', 'Restaurantes');
  assert.deepEqual([limiteDe('Lazer', '2026-12'), limiteDe('Diversão', '2026-12'), limiteDe('Restaurantes', '2026-12')], [0, 200, 250]);
  definirLimite('Diversão', 0);
  assert.equal(limiteDe('Diversão', '2026-12'), 0);
});

// Xícara do mês, comanda do mês coado e pote das metas.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import { calc } from '../src/lib/calc.js';
import { comanda, comandaAberta, mesParaCoar, pctTexto, sobraDoMes, verComanda, xicaraDoMes } from '../src/lib/coado.js';
import { informarConta } from '../src/lib/conta.js';
import { aindaPrevisto, sobraPrevista } from '../src/lib/previsao.js';
import { graosDoPote, situacao, tirarDaMeta } from '../src/lib/metas.js';

afterEach(voltarRelogio);

const NUBANK = { cards: [{ n: 'Nubank', c: '#111111' }] };

test('xícara: baixa com gastos, fatura em aberto, dívida e o que guardou', () => {
  hojeE('2026-12-22');
  dados({ ...NUBANK, tx: [tx('in', 1000, '2026-12-05')] });
  assert.deepEqual([xicaraDoMes('2026-12').modo, xicaraDoMes('2026-12').pct], ['', 100]);
  S.tx.push(tx('var', 300, '2026-12-06'), tx('var', 200, '2026-12-07', { pay: 'Nubank' }), tx('inv', 100, '2026-12-08'));
  S.dividas.push({ id: 'd', pessoa: 'Maria', itens: [{ id: 'i', v: 500, dt: '2026-11-01' }], pagamentos: [{ id: 'p', v: 50, dt: '2026-12-09', m: '2026-12' }] });
  const x = xicaraDoMes('2026-12');
  assert.deepEqual([x.modo, Math.round(x.pct), x.sobra], ['', 35, 350]);
  assert.equal(x.sobra, sobraDoMes(calc('2026-12'))); // o mesmo número que aparece no saldo
  S.cp['2026-12|Nubank'] = true; // pagar a fatura não muda a xícara
  assert.equal(xicaraDoMes('2026-12').sobra, 350);
});

test('xícara: antes do salário espera, e diz quando ele chega', () => {
  hojeE('2027-01-02');
  dados({ tx: [tx('var', 80, '2027-01-02')], entFixas: [{ id: 'f', d: 'Freela', v: 200, dia: 20, ini: '2027-01' }, { id: 's', d: 'Salário', v: 4800, dia: 5, ini: '2027-01' }] });
  const x = xicaraDoMes('2027-01');
  assert.deepEqual([x.modo, x.pct, x.chega], ['espera', 0, { d: 'Salário', dia: 5, salario: true }]);
  assert.equal(xicaraDoMes('2027-02').modo, 'espera'); // mês que ainda não começou
  dados({ tx: [] });
  assert.equal(xicaraDoMes('2027-01').chega, null);
});

test('xícara: no vermelho fica seca e diz se o banco cobre', () => {
  hojeE('2026-12-22');
  dados({ tx: [tx('in', 1000, '2026-12-05'), tx('var', 1300, '2026-12-06')] });
  assert.deepEqual([xicaraDoMes('2026-12').modo, xicaraDoMes('2026-12').banco], ['seca', null]); // saldo não informado
  informarConta(200);
  assert.deepEqual(xicaraDoMes('2026-12').banco, { cobre: true, falta: 0 });
  informarConta(-120);
  assert.deepEqual(xicaraDoMes('2026-12').banco, { cobre: false, falta: 120 });
  S.contaOff = 1;
  assert.equal(xicaraDoMes('2026-12').banco, null);
  S.tx[1].v = 1000;
  assert.deepEqual([xicaraDoMes('2026-12').modo, xicaraDoMes('2026-12').sobra], ['seca', 0]);
});

test('xícara: dinheiro que voltou das metas não passa de cheia', () => {
  hojeE('2026-12-22');
  dados({ tx: [tx('in', 1000, '2026-12-05'), tx('inv', -700, '2026-12-06', { meta: 'g' })] });
  assert.equal(xicaraDoMes('2026-12').pct, 100);
  S.tx.shift();
  S.tx.push(tx('var', 350, '2026-12-07'));
  assert.deepEqual([xicaraDoMes('2026-12').base, xicaraDoMes('2026-12').pct], ['metas', 50]);
});

test('porcentagem em texto: nunca 0% nem 100% por arredondamento', () => {
  assert.deepEqual([0.3, 1, 37.6, 99.7, 100].map(pctTexto), ['menos de 1%', '1%', '38%', '99%', '100%']);
});

/** Dezembro do desenho aprovado: entrou 4.840, gastou 3.196, dívidas 190 e guardou 300 */
function dezembro(extra = {}) {
  hojeE('2027-01-02');
  return dados({
    ...NUBANK,
    goals: [{ id: 'g', n: 'Notebook novo', t: 4500, dep: [], cr: '2026-07' }],
    dividas: [{ id: 'm', pessoa: 'Maria', itens: [{ id: 'i', v: 900, dt: '2026-11-01' }], pagamentos: [{ id: 'p', v: 190, dt: '2026-12-15', m: '2026-12' }] }],
    tx: [
      tx('in', 4800, '2026-11-05'), tx('var', 3898, '2026-11-10', { c: 'Compras' }),
      tx('in', 4840, '2026-12-05'), tx('fixo', 1450, '2026-12-10', { c: 'Moradia' }), tx('var', 1746, '2026-12-11', { c: 'Compras', pay: 'Nubank', os: [{ w: 'Ana', v: 500 }] }),
      tx('inv', 300, '2026-12-05', { meta: 'g' }),
    ],
    ...extra,
  });
}

test('comanda: os números do desenho, e as linhas somam até a sobra', () => {
  dezembro();
  const x = comanda('2026-12');
  assert.deepEqual([x.entrou, x.gastos, x.dividas, x.saiu, x.guardou, x.sobra], [4840, 3196, 190, 3386, 300, 1154]);
  assert.equal(x.entrou + x.voltou - x.saiu - x.guardou, x.sobra);
  assert.equal(Math.round(x.xicara.pct), 24);
  assert.deepEqual([x.metas, x.antes, x.seguidos, x.selo], [['Notebook novo'], { m: '2026-11', dif: 252 }, 2, true]);
  assert.deepEqual(x.pesou, { c: 'Moradia', v: 1450 }); // só a sua parte das compras divididas
  assert.equal(comanda('2027-01'), null); // o mês atual ainda não fechou
  assert.equal(comanda('2026-10'), null); // mês sem nada
});

test('comanda: conta sem confirmar segura o carimbo; no vermelho não tem carimbo', () => {
  dezembro({ gasFixos: [{ id: 'n', d: 'Internet', v: 120, dia: 15, c: 'Internet', pay: 'Pix', ini: '2026-12' }] });
  const x = comanda('2026-12');
  assert.deepEqual([x.falta.map((p) => p.d), x.selo, x.sobra], [['Internet'], false, 1154]);
  S.entPulo = { '2026-12|n': 1 };
  assert.equal(comanda('2026-12').selo, true);
  S.tx.push(tx('var', 1474, '2026-12-20', { c: 'Compras' }));
  const v = comanda('2026-12');
  assert.deepEqual([v.sobra, v.selo, v.seguidos, v.pesou.c, v.xicara.modo], [-320, false, 0, 'Compras', 'seca']);
});

test('comanda do mês em aberto: do que há até agora até quanto deve sobrar', () => {
  hojeE('2026-12-22');
  dados({
    ...NUBANK,
    tx: [tx('in', 4000, '2026-12-05'), tx('var', 600, '2026-12-08', { pay: 'Nubank' }), tx('var', 300, '2026-12-09', { os: [{ w: 'Ana', v: 100 }] }), tx('var', 310, '2026-11-09')],
    entFixas: [{ id: 'f', d: 'Freela', v: 200, dia: 28, ini: '2026-12' }],
    gasFixos: [{ id: 'n', d: 'Internet', v: 120, dia: 28, c: 'Internet', pay: 'Pix', ini: '2026-12' }],
    dividas: [{ id: 'd', pessoa: 'Maria', itens: [{ id: 'i', v: 1500, dt: '2026-09-01' }], pagamentos: [], mensal: 190, dia: 27 }],
  });
  const x = comandaAberta('2026-12');
  const c = calc('2026-12');
  assert.equal(x.sobra, sobraDoMes(c)); // o número grande do Mês
  assert.equal(x.fim, sobraPrevista(c, aindaPrevisto('2026-12', c))); // o mesmo de Próximos meses
  assert.equal(x.faturas, 600);
  assert.equal(Math.round((x.entrou + x.voltou - x.saiu - x.guardou) * 100), Math.round(x.sobra * 100));
  assert.equal(Math.round((x.sobra + x.falta.reduce((s, f) => s + f.v, 0)) * 100), Math.round(x.fim * 100)); // as linhas somam
  assert.deepEqual(x.falta.slice(0, 4).map((f) => [f.d, f.dia || 0, f.v]), [['Freela', 28, 200], ['Ana te devolve', 0, 100], ['Internet', 28, -120], ['Dívida com Maria', 0, -190]]);
  assert.equal(comanda('2026-12'), null); // aberta e fechada nunca valem para o mesmo mês
  assert.equal(comandaAberta('2026-11'), null);
  dados({ tx: [] });
  assert.equal(comandaAberta('2026-12'), null); // nada anotado nem previsto: sem botão
});

test('mês coado: abre uma vez, só do mês que acabou de fechar', () => {
  dezembro();
  assert.equal(mesParaCoar(), ''); // recém-atualizado: nada do passado aparece
  assert.equal(S.coado, '2026-12');
  S.coado = '2026-11';
  assert.equal(mesParaCoar(), '2026-12');
  assert.equal(mesParaCoar(), '2026-12'); // continua valendo até a pessoa ver
  verComanda('2026-12');
  assert.equal(mesParaCoar(), '');
  verComanda('2026-11'); // rever um mês antigo não volta a marca
  assert.equal(S.coado, '2026-12');
  hojeE('2027-04-01'); // três meses sem abrir: março não teve nada, então nada aparece
  assert.equal(mesParaCoar(), '');
  assert.equal(S.coado, '2027-03');
});

test('mês coado: mês só com assinatura ou parcela antiga não abre a comanda', () => {
  hojeE('2027-01-02');
  dados({
    coado: '2026-11',
    assin: [{ id: 'n', n: 'Netflix', v: 60, dia: 5, cartao: 'Pix', desde: '2026-10', ini: '2026-10', ativo: true, eu: true, parts: [], modo: 'sozinho' }],
    tx: [tx('var', 100, '2026-10-01', { m: '2026-12', par: '3/3', grp: 'a' })],
  });
  assert.equal(mesParaCoar(), '');
  assert.equal(S.coado, '2026-12');
});

test('pote: o grão só completa quando o dinheiro chega nele', () => {
  hojeE('2026-12-22');
  const g = { id: 'g', n: 'Viagem', t: 3000, dep: [], cr: '2026-10' };
  dados({ goals: [g] });
  const graos = (v) => [graosDoPote(v, g, 10), graosDoPote(v, g, 20)];
  assert.deepEqual([0, 149.99, 150, 299.99, 300, 1560, 2999.99, 3000, 5000].map(graos), [[0, 0], [0, 0], [0, 1], [0, 1], [1, 2], [5, 10], [9, 19], [10, 20], [10, 20]]);
  S.tx.push(tx('inv', 2995, '2026-12-05', { meta: 'g' }));
  assert.equal(situacao(S.goals[0]).pct, 99); // falta pouco, mas ainda não chegou
  S.tx.push(tx('inv', 5, '2026-12-06', { meta: 'g' }));
  assert.equal(situacao(S.goals[0]).pct, 100);
  tirarDaMeta(S.goals[0], 3000, '2026-12-22', 'usar');
  const s = situacao(S.goals[0]);
  assert.deepEqual([s.estado, s.guardado, s.juntou], ['usada', 0, 3000]);
});

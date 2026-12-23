// Vale alimentação: o saldo, o que cada compra muda e o que fica fora da sobra, do banco e das previsões.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { calc, formasPagamento, pc, resumoAno } from '../src/lib/calc.js';
import { sum as somar } from '../src/lib/util.js';
import { painelAno } from '../src/lib/ano.js';
import { avisos } from '../src/lib/avisos.js';
import { comanda, comandaAberta } from '../src/lib/coado.js';
import { contaHoje, contaNoMes, informarConta } from '../src/lib/conta.js';
import { pagamentoExiste, renomearCartao } from '../src/lib/ajustes.js';
import { limitesDoMes, totaisPorCategoria } from '../src/lib/limites.js';
import { aindaPrevisto, mediaDia, sobraPrevista } from '../src/lib/previsao.js';
import { proximosMeses } from '../src/lib/proximos.js';
import { pagarPrevisto } from '../src/lib/gastosFixos.js';
import {
  acertarSaldo, anotarEmPartes, anotarEsquecida, categoriaDoVale, compraNoVale, criarVale, jaEntrouNoMes, mudarRecarga, primeiroMes,
  renomearVale, responder, saldoDoVale, semResposta, vaiAcabar, valeHoje, valeNoMes, valesAtivos, valesDoMes, vdDaCompra,
} from '../src/lib/vales.js';

afterEach(voltarRelogio);
const VA = 'Vale alimentação';
const compra = (v, date, outros = {}) => tx('var', v, date, { pay: VA, c: 'Supermercado', ...outros });
/** Vale cadastrado num dia, com o saldo daquele dia */
const vale = (dia, s, extra = {}) => {
  hojeE(dia);
  return criarVale({ n: VA, c: '#1F6FCB', s, v: 900, dia: 1, ...extra });
};

test('vale: cada compra diminui, o dia da recarga aumenta e o que sobrou acumula', () => {
  const S = dados();
  const v = vale('2026-11-20', 300);
  S.tx.push(compra(200, '2026-11-20'), compra(64, '2026-11-25'), compra(50, '2026-11-10'));
  assert.equal(saldoDoVale(v), 100); // a compra do dia 10 é de antes do cadastro; as datas que ainda vêm não contam
  hojeE('2026-11-30');
  assert.equal(saldoDoVale(v), 36);
  hojeE('2026-12-01');
  assert.equal(saldoDoVale(v), 936);
  S.tx.push(compra(524, '2026-12-14'));
  hojeE('2026-12-23');
  const h = valeHoje(v);
  assert.deepEqual([h.saldo, h.base, Math.round(h.pct), h.est, h.novo], [412, 936, 44, '', null]);
  assert.deepEqual(h.prox, { dt: '2027-01-01', v: 900, z: false, dias: 9 });
  assert.equal(Math.round(h.porDia), 46);
  // Pix e cartão não mexem no vale
  S.tx.push(tx('var', 80, '2026-12-20'));
  assert.equal(saldoDoVale(v), 412);
});

test('vale: no mês do cadastro o saco compara com o que entra por mês', () => {
  dados();
  const h = valeHoje(vale('2026-12-23', 412));
  assert.deepEqual([h.saldo, h.base, Math.round(h.pct), h.corridos], [412, 900, 46, 23]);
  dados();
  assert.equal(valeHoje(vale('2026-12-23', 1300)).base, 1300); // já vinha acumulando
});

test('vale que zera: o que sobrou se perde quando entra o novo', () => {
  const S = dados();
  const v = vale('2026-11-20', 300, { z: true });
  hojeE('2026-12-02');
  assert.equal(saldoDoVale(v), 900);
  assert.equal(valeHoje(v).novo.antes, 0);
  assert.deepEqual(valeNoMes(v, '2026-12').itens.map((x) => [x.tipo, x.v]), [['entrou', 900], ['zerou', -300]]);
  // Uma compra de novembro anotada agora não tira nada do saldo de dezembro
  assert.deepEqual(compraNoVale(v, '2026-11-28'), { muda: false, desde: '2026-12-01', zerou: true });
  S.tx.push(compra(40, '2026-11-28'));
  assert.equal(saldoDoVale(v), 900);
  assert.equal(valeNoMes(v, '2026-11').saldo, 260);
});

test('vale: recarga no dia 31 cai no último dia dos meses curtos', () => {
  dados();
  const v = vale('2027-02-10', 100, { dia: 31 });
  hojeE('2027-02-27');
  assert.deepEqual([saldoDoVale(v), valeHoje(v).prox.dt, valeHoje(v).prox.dias], [100, '2027-02-28', 1]);
  hojeE('2027-02-28');
  assert.deepEqual([saldoDoVale(v), valeHoje(v).prox.dt], [1000, '2027-03-31']);
});

test('vale: acabou de entrar, acabou e passou do saldo', () => {
  const S = dados();
  const v = vale('2026-11-20', 36);
  hojeE('2026-12-01');
  let h = valeHoje(v);
  assert.deepEqual([h.saldo, h.pct, h.novo], [936, 100, { v: 900, m: '2026-12', antes: 36 }]);
  S.tx.push(compra(936, '2026-12-01'));
  h = valeHoje(v);
  assert.deepEqual([h.saldo, h.pct, h.est, h.novo, h.porDia], [0, 0, 'acabou', null, 0]);
  S.tx.push(compra(22, '2026-12-01'));
  h = valeHoje(v);
  assert.deepEqual([h.saldo, h.pct, h.est], [-22, 0, 'passou']);
});

test('corrigir saldo: vale o valor informado, e compra antiga anotada depois não desconta de novo', () => {
  const S = dados();
  const v = vale('2026-12-01', 900);
  S.tx.push(compra(300, '2026-12-10'), compra(50, '2026-12-23'));
  hojeE('2026-12-23');
  assert.equal(saldoDoVale(v), 550);
  acertarSaldo(v, 520);
  assert.equal(saldoDoVale(v), 520);
  const total = calc('2026-12').vale;
  assert.equal(total, 350); // os gastos do mês não mudaram
  assert.deepEqual(valeNoMes(v, '2026-12').itens.map((x) => [x.tipo, x.dt, x.v]), [
    ['compra', '2026-12-23', -50], ['acerto', '2026-12-23', -30], ['compra', '2026-12-10', -300], ['cadastro', '2026-12-01', 900],
  ]);
  // A compra esquecida era do dia 15: explica o acerto, que some do extrato
  S.tx.push(compra(30, '2026-12-15'));
  assert.equal(saldoDoVale(v), 520);
  assert.equal(valeNoMes(v, '2026-12').itens.some((x) => x.tipo === 'acerto'), false);
  assert.deepEqual(compraNoVale(v, '2026-12-15'), { muda: false, antes: true, desde: '2026-12-23', vd: 0 });
  // Outra compra de hoje desconta, e corrigir de novo no mesmo dia troca o valor
  S.tx.push(compra(20, '2026-12-23'));
  assert.equal(saldoDoVale(v), 500);
  acertarSaldo(v, 480);
  assert.deepEqual([saldoDoVale(v), v.sd.length], [480, 2]);
  hojeE('2027-01-01');
  assert.equal(saldoDoVale(v), 1380);
});

test('compra de antes do cadastro, já anotada: o app pergunta e desconta do saldo informado', () => {
  const S = dados();
  const v = vale('2026-12-23', 800, { dia: 18 });
  S.tx.push(compra(214.5, '2026-12-16', { d: 'Mercado' }), compra(80, '2026-11-28'), tx('var', 50, '2026-12-18', { pay: 'Pix' }));
  assert.equal(saldoDoVale(v), 800);
  assert.deepEqual(semResposta(v).map((t) => t.d), ['Mercado']); // a de novembro não entra na pergunta
  responder(v, semResposta(v), true);
  assert.deepEqual([saldoDoVale(v), S.tx[0].vd, semResposta(v)], [585.5, '2026-12-23', []]);
  const h = valeHoje(v);
  assert.deepEqual([h.saldo, h.base, h.est, Math.round(h.pct)], [585.5, 900, '', 65]);
  // No extrato ela sai no dia do saldo informado, e o gasto do mês não muda
  const x = valeNoMes(v, '2026-12');
  assert.deepEqual(x.itens.map((i) => [i.tipo, i.dt, i.v, i.t && i.t.date]), [['compra', '2026-12-23', -214.5, '2026-12-16'], ['cadastro', '2026-12-23', 800, undefined]]);
  assert.deepEqual([x.gastou, x.saldo, calc('2026-12').vale], [214.5, 585.5, 214.5]);
  // Mudar o valor ou apagar a compra acompanha
  S.tx[0].v = 300;
  assert.equal(saldoDoVale(v), 500);
  S.tx[0].v = 214.5;
  // Em janeiro entram mais 900
  hojeE('2027-01-20');
  assert.equal(saldoDoVale(v), 1485.5);
});

test('compra de antes do cadastro: também dá para dizer que o saldo já contava com ela', () => {
  const S = dados();
  const v = vale('2026-12-23', 800, { dia: 18 });
  S.tx.push(compra(214.5, '2026-12-16'));
  responder(v, semResposta(v), false);
  assert.deepEqual([saldoDoVale(v), semResposta(v), S.tx[0].vd], [800, [], 0]);
  assert.deepEqual(valeNoMes(v, '2026-12').itens.map((i) => [i.tipo, !!i.fora]), [['cadastro', false], ['compra', true]]);
  // No lápis vale o que foi respondido, e dá para mudar de ideia
  assert.equal(compraNoVale(v, '2026-12-16', { t: S.tx[0] }).muda, false);
  assert.deepEqual(compraNoVale(v, '2026-12-16', { t: S.tx[0], desconta: true }), { muda: true, quando: 'agora', tem: 800, cabe: 800, antes: true, desde: '2026-12-23', vd: '2026-12-23' });
});

test('compra de antes, anotada agora: no mês do cadastro já vem para descontar', () => {
  const S = dados();
  const v = vale('2026-12-23', 800, { dia: 18 });
  assert.equal(vdDaCompra(VA, '2026-12-16'), '2026-12-23');
  assert.equal(vdDaCompra(VA, '2026-12-16', { desconta: false }), 0);
  assert.equal(vdDaCompra(VA, '2026-11-19'), 0);
  assert.equal(vdDaCompra(VA, '2026-12-23'), undefined);
  assert.equal(vdDaCompra('Pix', '2026-12-16'), undefined);
  S.tx.push(compra(214.5, '2026-12-16', { vd: vdDaCompra(VA, '2026-12-16') }));
  assert.deepEqual([saldoDoVale(v), semResposta(v)], [585.5, []]);
  // Passou do saldo informado: o resto vai para outra forma de pagamento, sem mexer no vale
  assert.equal(compraNoVale(v, '2026-12-10').cabe, 585.5);
  anotarEmPartes({ ...S.tx[0], id: 'y', v: 600, vd: '2026-12-23', date: '2026-12-10' }, [{ pay: VA, v: 585.5 }, { pay: 'Pix', v: 14.5 }]);
  assert.deepEqual(S.tx.slice(1).map((t) => [t.pay, t.v, t.vd]), [[VA, 585.5, '2026-12-23'], ['Pix', 14.5, undefined]]);
  assert.equal(saldoDoVale(v), 0);
});

test('corrigir saldo depois de descontar uma compra de antes: não desconta duas vezes', () => {
  const S = dados();
  const v = vale('2026-12-23', 800, { dia: 18 });
  S.tx.push(compra(214.5, '2026-12-16', { vd: '2026-12-23' }));
  acertarSaldo(v, 500); // no mesmo dia
  assert.deepEqual([saldoDoVale(v), v.sd.length], [500, 1]);
  // O valor veio do aplicativo do vale: já conta com o que é de antes, e não pergunta
  S.tx.push(compra(40, '2026-12-20'));
  assert.deepEqual([saldoDoVale(v), semResposta(v), vdDaCompra(VA, '2026-12-21')], [500, [], 0]);
  hojeE('2026-12-28');
  acertarSaldo(v, 450);
  assert.deepEqual([saldoDoVale(v), v.sd.length], [450, 2]);
  // Salvar de novo a compra antiga não mexe no saldo de agora nem no de antes
  const x = compraNoVale(v, '2026-12-16', { t: S.tx[0] });
  assert.deepEqual([x.muda, x.vd], [false, '2026-12-23']);
  assert.equal(compraNoVale(v, '2026-12-16', { t: S.tx[0], desconta: true }).vd, '2026-12-28');
  // Vale que zera: o que veio antes de zerar não importa mais
  const w = vale('2026-12-23', 100, { dia: 5, z: 1 });
  S.vales = [w];
  hojeE('2027-01-06');
  assert.deepEqual(compraNoVale(w, '2026-12-16'), { muda: false, desde: '2027-01-05', zerou: true });
  assert.deepEqual(semResposta(w), []);
});

test('corrigir saldo: a compra esquecida entra como gasto, na categoria mais usada do vale', () => {
  const S = dados();
  const v = vale('2026-12-01', 900);
  assert.equal(categoriaDoVale(v), 'Supermercado'); // sem compras ainda
  S.tx.push(compra(30, '2026-12-05', { c: 'Restaurantes / Bares' }), compra(20, '2026-12-06', { c: 'Restaurantes / Bares' }), compra(200, '2026-12-10'));
  hojeE('2026-12-23');
  anotarEsquecida(v, 14);
  const t = S.tx[S.tx.length - 1];
  assert.deepEqual([t.k, t.date, t.m, t.pay, t.c, t.v], ['var', '2026-12-23', '2026-12', VA, 'Supermercado', 14]);
  assert.equal(saldoDoVale(v), 636);
});

test('mudar quanto entra não mexe no que já entrou', () => {
  dados();
  const v = vale('2026-11-20', 0);
  hojeE('2026-12-10');
  assert.equal(jaEntrouNoMes(v), true);
  mudarRecarga(v, { v: 950, dia: 5 });
  assert.equal(saldoDoVale(v), 900);
  assert.deepEqual(valeHoje(v).prox, { dt: '2027-01-05', v: 950, z: false, dias: 26 });
  mudarRecarga(v, { v: 1000, dia: 5 }); // mudou de ideia: troca a regra que ainda não valeu
  assert.equal(v.rec.length, 2);
  hojeE('2027-01-05');
  assert.equal(saldoDoVale(v), 1900);
  // Se a recarga do mês ainda não caiu, vale já neste mês
  hojeE('2027-02-02');
  assert.equal(jaEntrouNoMes(v), false);
  mudarRecarga(v, { v: 1100, dia: 5 });
  hojeE('2027-02-05');
  assert.equal(saldoDoVale(v), 3000);
  // Valor digitado errado no cadastro, corrigido no mesmo mês
  dados();
  const w = vale('2026-12-23', 412, { v: 90 });
  mudarRecarga(w, { v: 900, dia: 1 });
  assert.deepEqual([w.rec.length, saldoDoVale(w), valeHoje(w).base], [1, 412, 900]);
});

test('compra com o vale: o que cabe, com data de hoje, de antes e de depois', () => {
  const S = dados();
  const v = vale('2026-12-01', 900);
  S.tx.push(compra(488, '2026-12-14'));
  hojeE('2026-12-23');
  assert.deepEqual(compraNoVale(v, '2026-12-23'), { muda: true, quando: 'agora', tem: 412, cabe: 412 });
  assert.deepEqual(compraNoVale(v, '2026-12-02'), { muda: true, quando: 'agora', tem: 412, cabe: 412 });
  assert.deepEqual(compraNoVale(v, '2026-11-02'), { muda: false, antes: true, desde: '2026-12-01', vd: 0 });
  assert.deepEqual(compraNoVale(v, '2027-01-03'), { muda: true, quando: 'depois', tem: 1312, cabe: 1312 });
  // Editar uma compra não conta o valor antigo dela
  assert.equal(compraNoVale(v, '2026-12-14', { t: S.tx[0] }).cabe, 900);
  // Compra de um dia em que havia pouco, anotada depois que entrou mais
  S.tx.push(compra(400, '2026-12-30'));
  hojeE('2027-01-02');
  assert.deepEqual(compraNoVale(v, '2026-12-30'), { muda: true, quando: 'agora', tem: 912, cabe: 12 });
  // Saldo negativo: não cabe nada
  S.tx.push(compra(1000, '2027-01-02'));
  assert.deepEqual(compraNoVale(v, '2027-01-02'), { muda: true, quando: 'agora', tem: -88, cabe: 0 });
});

test('o vale não cobre tudo: um lançamento para cada parte, com a divisão na mesma proporção', () => {
  const S = dados({ cards: [{ n: 'Nubank', c: '#111111', cl: 14, vc: 23 }] });
  const v = vale('2026-12-23', 412);
  const t = { id: 'x', k: 'var', date: '2026-12-23', m: '2026-12', d: 'Mercado', c: 'Supermercado', par: '', v: 480, paid: false, os: [{ w: 'Ana', v: 160 }, { w: 'Bia', v: 160 }] };
  anotarEmPartes(t, [{ pay: VA, v: 412 }, { pay: 'Nubank', v: 68 }]);
  assert.deepEqual(S.tx.map((x) => [x.pay, x.v, x.m, x.d, x.date]), [[VA, 412, '2026-12', 'Mercado', '2026-12-23'], ['Nubank', 68, '2027-01', 'Mercado', '2026-12-23']]);
  assert.notEqual(S.tx[0].id, S.tx[1].id);
  assert.equal(S.tx[1].pt, S.tx[0].id);
  assert.deepEqual(S.tx.map((x) => x.os.map((o) => o.v)), [[137.33, 137.34], [22.67, 22.66]]);
  assert.equal(saldoDoVale(v), 0);
  // Sem nada no vale: fica um lançamento só, na outra forma de pagamento
  anotarEmPartes({ ...t, os: undefined }, [{ pay: 'Pix', v: 480 }]);
  assert.deepEqual([S.tx.length, S.tx[2].pay, S.tx[2].v, S.tx[2].os, S.tx[2].pt], [3, 'Pix', 480, undefined, undefined]);
  // Compra toda dos outros: por causa dos centavos, a parte deles não pode passar do valor de cada lançamento
  S.tx = [];
  anotarEmPartes({ ...t, v: 100, os: [{ w: 'Ana', v: 33.34 }, { w: 'Bia', v: 33.33 }, { w: 'Caio', v: 33.33 }] }, [{ pay: VA, v: 50 }, { pay: 'Pix', v: 50 }]);
  assert.deepEqual(S.tx.map((x) => Math.round(somar(x.os) * 100) / 100), [50, 50]);
  assert.deepEqual(S.tx[0].os.map((o, i) => Math.round((o.v + S.tx[1].os[i].v) * 100) / 100), [33.34, 33.33, 33.33]);
});

test('gasto que se repete e o vale não cobre: conta uma vez, e o previsto seguinte é o valor inteiro', () => {
  const S = dados({
    cards: [{ n: 'Nubank', c: '#111111', cl: 14, vc: 23 }],
    gasFixos: [{ id: 'g', d: 'Marmita', v: 480, dia: 5, c: 'Supermercado', pay: VA, ini: '2026-12' }],
  });
  vale('2026-12-23', 412);
  const [p] = calc('2026-12').gprevLst;
  p.os = [{ w: 'Ana', v: 160 }];
  pagarPrevisto(p, { v: 500, date: '2026-12-23', pay: VA }, [{ pay: VA, v: 412 }, { pay: 'Nubank', v: 88 }]);
  assert.deepEqual(S.tx.map((t) => [t.pay, t.v, t.m, t.ef]), [[VA, 412, '2026-12', 'g'], ['Nubank', 88, '2027-01', undefined]]);
  assert.deepEqual(calc('2026-12').gprevLst, []);
  // A parte do cartão entra em janeiro, mas não apaga o previsto de janeiro
  assert.deepEqual(calc('2027-01').gprevLst.map((x) => [x.d, x.v, x.pay, x.os]), [['Marmita', 500, VA, [{ w: 'Ana', v: 166.67 }]]]);
  // Vale sem saldo: um lançamento só, no mês em que estava previsto
  const [q] = calc('2027-01').gprevLst;
  pagarPrevisto(q, { v: 500, date: '2027-01-20', pay: VA }, [{ pay: 'Nubank', v: 500 }]);
  assert.deepEqual(S.tx.slice(2).map((t) => [t.pay, t.v, t.m, t.ef, t.pt]), [['Nubank', 500, '2027-01', 'g', undefined]]);
});

test('cartão, vale, Pix e dinheiro: nenhum nome repetido', () => {
  const S = dados({ cards: [{ n: 'Nubank', c: '#111111' }] });
  vale('2026-12-23', 412);
  ['pix', 'NUBANK', 'vale alimentacao', 'Débito'].forEach((n) => assert.ok(pagamentoExiste(n), n));
  assert.ok(!pagamentoExiste('Vale refeição'));
  assert.ok(!pagamentoExiste('nubank', 'Nubank')); // só trocar maiúsculas do próprio cartão pode
  assert.equal(renomearCartao('Nubank', 'Vale Alimentação'), false);
  assert.equal(renomearCartao('Nubank', 'NuBank'), true);
  assert.equal(S.cards[0].n, 'NuBank');
});

test('extrato do mês: compras, recarga, o que veio de antes e o que é de antes do cadastro', () => {
  const S = dados();
  const v = vale('2026-11-20', 236);
  S.tx.push(compra(200, '2026-11-21'), compra(35, '2026-11-05'), compra(337.6, '2026-12-14'), compra(86.4, '2026-12-22'), compra(60, '2026-12-28'));
  hojeE('2026-12-23');
  const dez = valeNoMes(v, '2026-12');
  assert.deepEqual([dez.veio, dez.saldo, dez.gastou, dez.base], [36, 512, 484, 936]);
  assert.deepEqual(dez.itens.map((x) => [x.tipo, x.dt, x.v, !!x.depois]), [
    ['compra', '2026-12-28', -60, true], ['compra', '2026-12-22', -86.4, false], ['compra', '2026-12-14', -337.6, false], ['entrou', '2026-12-01', 900, false],
  ]);
  const nov = valeNoMes(v, '2026-11');
  assert.deepEqual([nov.veio, nov.saldo, nov.gastou, nov.base], [null, 36, 235, 900]);
  assert.deepEqual(nov.itens.map((x) => [x.tipo, x.dt, !!x.fora]), [['compra', '2026-11-21', false], ['cadastro', '2026-11-20', false], ['compra', '2026-11-05', true]]);
  assert.equal(primeiroMes(v), '2026-11');
  S.tx.push(compra(10, '2026-10-05'));
  assert.equal(primeiroMes(v), '2026-10');
  assert.deepEqual(valeNoMes(v, '2026-10').itens.map((x) => [x.tipo, x.fora]), [['compra', true]]);
  // Cadastrado no começo do mês, antes de a recarga cair
  dados();
  const w = vale('2026-12-03', 30, { dia: 5 });
  hojeE('2026-12-10');
  assert.deepEqual([valeNoMes(w, '2026-12').base, valeHoje(w).base], [930, 930]);
});

test('aviso: o vale não chega até a próxima recarga', () => {
  const S = dados();
  const v = vale('2026-11-20', 36);
  S.tx.push(compra(700, '2026-12-02'));
  hojeE('2026-12-03');
  assert.equal(vaiAcabar(v), null); // a compra grande do começo do mês não assusta
  S.tx.push(compra(178, '2026-12-20'));
  hojeE('2026-12-23');
  assert.deepEqual([vaiAcabar(v).saldo, vaiAcabar(v).prox.dias], [58, 9]);
  const a = avisos().find((x) => x.tipo === 'vale');
  assert.deepEqual([a.vale.n, a.saldo, a.chave.split('|').pop()], [VA, 58, '2027-01-01']);
  S.avOk = { [a.chave]: 1 };
  assert.equal(avisos().some((x) => x.tipo === 'vale'), false);
  S.avOk = {};
  S.tx.push(compra(58, '2026-12-23'));
  assert.equal(vaiAcabar(v), null); // já acabou: o cartão do vale diz
  // No último dia, ou gastando devagar, não avisa
  S.tx.pop();
  hojeE('2026-12-31');
  assert.equal(vaiAcabar(v), null);
});

test('o vale fica fora da sobra, do banco e das previsões, mas aparece nos gastos', () => {
  const S = dados({ cards: [{ n: 'Nubank', c: '#111111', cl: 14, vc: 23 }] });
  S.tx.push(tx('in', 4000, '2026-12-05', { c: '' }), tx('var', 300, '2026-12-10', { c: 'Supermercado' }), tx('var', 100, '2026-12-08', { pay: 'Nubank' }));
  hojeE('2026-12-23');
  informarConta(3700);
  const antes = { ...calc('2026-12') };
  const v = vale('2026-12-01', 900);
  hojeE('2026-12-23');
  S.tx.push(compra(500, '2026-12-12', { os: [{ w: 'Ana', v: 200 }] }));
  const c = calc('2026-12');
  for (const k of ['ent', 'out', 'saldo', 'emAberto']) assert.equal(c[k], antes[k], k);
  assert.equal(c.vale, 500);
  assert.equal(c.sp.length, 3);
  assert.deepEqual([contaHoje(), contaNoMes('2026-12').hoje], [3700, 3700]);
  // Categoria e limite contam o vale, dizendo quanto foi nele
  const t = totaisPorCategoria(c);
  assert.deepEqual([t.cat.Supermercado, t.catm.Supermercado, t.vale.Supermercado, t.valem.Supermercado], [800, 600, 500, 300]);
  S.lim = { Supermercado: { v: 700, ini: '2026-12' } };
  assert.equal(limitesDoMes('2026-12')[0].usado, 600);
  // A comanda fala do seu dinheiro
  assert.equal(comandaAberta('2026-12').gastos, 400);
  // O que a Ana devolve entra no seu dinheiro
  S.rc['2026-12|Ana'] = '2026-12-20';
  assert.equal(calc('2026-12').saldo, antes.saldo + 200);
  assert.equal(contaHoje(), 3900);
  // Ano: gastos do seu dinheiro, categorias com o vale
  hojeE('2027-01-10');
  assert.equal(comanda('2026-12').gastos, 400);
  assert.deepEqual(comanda('2026-12').pesou, { c: 'Supermercado', v: 300 });
  assert.deepEqual([resumoAno('2026').gastos, resumoAno('2026').vale], [400, 500]);
  const p = painelAno('2026');
  assert.equal(p.tipos.dia + p.tipos.fixos + p.tipos.parcelados + p.tipos.assinaturas, p.gastos);
  const mercado = p.cats.find((x) => x.k === 'Supermercado');
  assert.deepEqual([mercado.v, mercado.vale], [800, 500]);
  assert.equal(p.noCartao, 100);
  // Média do dia a dia: só o seu dinheiro
  assert.deepEqual([mediaDia().v, mediaDia().n], [400, 1]);
  assert.equal(saldoDoVale(v), 1300);
});

test('próximos meses: o vale aparece, sem entrar na conta', () => {
  const S = dados();
  S.tx.push(tx('in', 4000, '2026-11-05'), tx('var', 300, '2026-11-10'));
  vale('2026-11-01', 900);
  S.tx.push(compra(800, '2026-11-12'));
  S.gasFixos = [
    { id: 'g1', d: 'Aluguel', v: 1000, dia: 5, c: 'Moradia', pay: 'Pix', ini: '2026-12' },
    { id: 'g2', d: 'Cesta do mês', v: 250, dia: 5, c: 'Supermercado', pay: VA, ini: '2026-12' },
  ];
  hojeE('2026-12-10');
  const c = calc('2027-01', true);
  assert.deepEqual([c.gprev, c.gprevLst.length], [1000, 2]);
  const jan = proximosMeses(3).meses[0];
  assert.deepEqual(jan.vales, [{ n: VA, c: '#1F6FCB', v: 900 }]);
  assert.equal(jan.sobra, sobraPrevista(c, aindaPrevisto('2027-01', c)));
  assert.equal(Math.round((jan.totEntra - jan.totSai - jan.sobra) * 100), 0);
  assert.equal(jan.sai.find((x) => x.nome === 'Contas que se repetem').v, 1000);
  assert.equal(jan.sai.find((x) => x.nome === 'Dia a dia').v, 300);
});

test('formas de pagamento, cor, nome e arquivo do vale', () => {
  const S = dados({ cards: [{ n: 'Nubank', c: '#111111' }] });
  const v = vale('2026-11-20', 300);
  assert.equal(pc(VA), '#1F6FCB');
  assert.deepEqual(formasPagamento(), ['Boleto', 'Débito', 'Dinheiro', 'Nubank', 'Pix', VA]);
  S.tx.push(compra(100, '2026-11-21'));
  S.gasFixos = [{ id: 'g', d: 'Cesta', v: 50, dia: 1, c: '', pay: VA, ini: '2026-12' }];
  renomearVale(v, 'Alelo');
  assert.deepEqual([S.tx[0].pay, S.gasFixos[0].pay, calc('2026-11').vale], ['Alelo', 'Alelo', 100]);
  // Arquivado: sai das opções, mas a compra continua fora da sobra e o mês dela continua mostrando
  v.arq = 1;
  hojeE('2026-12-10');
  assert.equal(formasPagamento().includes('Alelo'), false);
  assert.equal(formasPagamento('Alelo').includes('Alelo'), true);
  assert.deepEqual([calc('2026-11').vale, calc('2026-11').out], [100, 0]);
  assert.deepEqual([valesAtivos().length, valesDoMes('2026-12').length, valesDoMes('2026-11').length], [0, 0, 1]);
  assert.deepEqual([valesDoMes('2026-10').length, valesDoMes('2027-01').length], [0, 0]);
});

test('dados de antes do vale continuam iguais', () => {
  hojeE('2026-12-10');
  dados({ tx: [tx('in', 1000, '2026-12-01'), tx('var', 200, '2026-12-02')] });
  assert.deepEqual([calc('2026-12').saldo, calc('2026-12').vale, valesDoMes('2026-12').length, valesAtivos().length], [800, 0, 0, 0]);
  assert.equal(avisos().length, 0);
});

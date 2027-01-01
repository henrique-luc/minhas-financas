// Agenda: o que cai em cada dia, o saldo dia por dia, os lembretes e os avisos.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { calc } from '../src/lib/calc.js';
import { contaNoMes } from '../src/lib/conta.js';
import { aindaPrevisto, sobraPrevista } from '../src/lib/previsao.js';
import { proximosMeses } from '../src/lib/proximos.js';
import { gastoQueVem, pagarPrevisto } from '../src/lib/gastosFixos.js';
import { avisos } from '../src/lib/avisos.js';
import { agendaDoMes, avisosDoComputador, diasParaAdiar, jaMexeu, proximaEntrada, proximos, seAdiar } from '../src/lib/agenda.js';
import { acharLembrete, adiar, apagarLembrete, lembretesDoMes, lembretesParaAvisar, marcarFeito, pularVez, salvarLembrete, somaDias } from '../src/lib/lembretes.js';
import { addM } from '../src/lib/util.js';

afterEach(voltarRelogio);
const nomes = (r, dia) => r.dias[dia - 1].itens.map((x) => x.d + (x.feito ? ' ok' : ''));
const limpo = (t) => t.replace(/\u00a0/g, ' ');

/** O mês do desenho: 1.486 no banco, salário no dia 15, fatura no 10 */
function janeiro(extra = {}) {
  hojeE('2027-01-08');
  return dados({
    cards: [{ n: 'Azul', c: '#111111', cl: 1, vc: 10 }, { n: 'Verde', c: '#222222', cl: 15, vc: 27 }],
    entFixas: [{ id: 'sal', d: 'Salário', v: 4800, dia: 15, ini: '2027-01' }, { id: 'aul', d: 'Aulas', v: 350, dia: 30, ini: '2027-01' }],
    gasFixos: [
      { id: 'luz', d: 'Luz', v: 180, dia: 8, ini: '2027-01', c: '', pay: 'Pix' }, { id: 'agu', d: 'Água', v: 75, dia: 22, ini: '2027-01', c: '', pay: 'Pix' },
      { id: 'int', d: 'Internet', v: 120, dia: 5, ini: '2026-12', c: '', pay: 'Pix' },
    ],
    dividas: [{ id: 'd1', pessoa: 'Maria', tipo: 'emp', mensal: 190, dia: 20, itens: [{ id: 'i', d: 'x', v: 1900, dt: '2026-10-02' }], pagamentos: [{ id: 'pg', v: 190, dt: '2026-12-20', m: '2026-12' }] }],
    vales: [{ id: 'va', n: 'Vale', c: '#333333', sd: [{ dt: '2026-12-02', v: 900 }], rec: [{ m: '2026-12', v: 900, dia: 1 }] }],
    tx: [
      tx('var', 964, '2026-12-20', { d: 'Mercado', pay: 'Azul', m: '2027-01' }), tx('var', 310, '2027-01-04', { d: 'Roupa', pay: 'Verde', m: '2027-01' }),
      tx('fixo', 120, '2027-01-05', { d: 'Internet', ef: 'int', pay: 'Pix' }), tx('var', 130, '2027-01-03', { d: 'Feira', os: [{ w: 'Bia', v: 65 }], pay: 'Pix' }),
    ],
    conta: [{ m: '2027-01', v: 1736 }],
    lembretes: [{ id: 'den', d: 'Dentista', dt: '2027-01-12', v: 200, av: 1 }, { id: 'seg', d: 'Seguro', dt: '2027-01-08' }],
    ...extra,
  });
}

test('calendário: cada coisa no seu dia, com o que já foi feito marcado', () => {
  janeiro();
  const r = agendaDoMes('2027-01');
  assert.equal(r.quando, 'atual');
  assert.equal(r.dias.length, 31);
  assert.deepEqual(nomes(r, 1), ['Vale ok']);
  assert.deepEqual(nomes(r, 5), ['Internet ok']);
  assert.deepEqual(nomes(r, 8), ['Luz', 'Seguro']);
  assert.deepEqual(nomes(r, 10), ['Azul']);
  assert.deepEqual(nomes(r, 12), ['Dentista']);
  assert.deepEqual(nomes(r, 15), ['Salário']);
  assert.deepEqual(nomes(r, 20), ['Maria']);
  assert.deepEqual(nomes(r, 27), ['Verde']);
  assert.deepEqual(nomes(r, 3), []); // compra do dia a dia fica no Mês, em "Dias"
  assert.deepEqual(r.pessoas, [{ w: 'Bia', v: 65, itens: ['Feira'], prev: false }]);
  assert.deepEqual(proximos(r, '2027-01-08').slice(0, 4).map((x) => x.d), ['Azul', 'Dentista', 'Salário', 'Maria']);
});

test('saldo dia por dia: parte do banco hoje, acha o dia mais apertado e fecha com o Mês', () => {
  janeiro();
  const r = agendaDoMes('2027-01');
  const saldo = (d) => r.dias[d - 1].saldo;
  assert.equal(r.banco.hoje, 1486);
  assert.deepEqual([saldo(2), saldo(3), saldo(5), saldo(7)], [1736, 1606, 1486, 1486]);
  assert.equal(saldo(8), 1306); // a luz de hoje
  assert.equal(saldo(10), 342);
  assert.deepEqual(r.pior, { dia: 12, v: 142 });
  assert.equal(r.lim, 515);
  assert.deepEqual(r.dias.filter((d) => d.ap).map((d) => d.dia), [10, 11, 12, 13, 14]);
  assert.deepEqual(proximaEntrada(r, 12), { dia: 15, d: 'Salário' });
  assert.equal(r.entra, 4800 + 350 + 65);
  assert.equal(r.sai, 180 + 964 + 200 + 190 + 75 + 310);
  assert.equal(r.banco.fim, 1486 + r.entra - r.sai);
  assert.equal(saldo(31), contaNoMes('2027-01').fim);
});

test('mês que ainda não começou: começa com o fim do anterior e mostra quem vai te dever', () => {
  const S = janeiro();
  S.gasFixos.push({ id: 'alu', d: 'Aluguel', v: 1200, dia: 4, ini: '2027-02', c: '', pay: 'Pix' });
  S.tx.push(tx('fixo', 1200, '2027-01-04', { d: 'Aluguel', ef: 'alu', pay: 'Pix', os: [{ w: 'Ana', v: 400 }] }), tx('var', 300, '2027-01-04', { d: 'Cafeteira', par: '2/3', pay: 'Azul', m: '2027-02', os: [{ w: 'Ana', v: 100 }] }));
  const r = agendaDoMes('2027-02');
  assert.equal(r.quando, 'futuro');
  assert.equal(r.banco.ini, agendaDoMes('2027-01').banco.fim);
  assert.deepEqual(r.pessoas, [{ w: 'Ana', v: 100, itens: ['Cafeteira'], prev: false }, { w: 'Ana', v: 400, itens: ['Aluguel'], prev: true }]);
  assert.deepEqual(nomes(r, 4), ['Aluguel']);
  assert.equal(r.dias[27].saldo, contaNoMes('2027-02').fim);
  assert.equal(r.atrasados.length, 0);
});

test('o que passou do dia conta hoje, e o que não tem dia, no último', () => {
  const S = janeiro();
  S.gasFixos[0].dia = 6;
  S.lembretes[1].dt = '2027-01-07';
  gastoQueVem({ d: 'IPVA', v: 500, m: '2027-01', pay: 'Pix', c: '' });
  S.cards.push({ n: 'Roxo', c: '#444444' });
  S.tx.push(tx('var', 50, '2027-01-02', { d: 'Livro', pay: 'Roxo' }));
  let r = agendaDoMes('2027-01');
  assert.deepEqual(nomes(r, 6), ['Luz']);
  assert.deepEqual(r.atrasados.map((x) => x.d), ['Luz', 'Seguro']);
  assert.equal(r.dias[7].saldo, 1306);
  assert.deepEqual(r.semDia.map((x) => x.d), ['IPVA', 'Roxo']);
  assert.equal(r.dias[30].saldo, r.dias[29].saldo - 550 + 65);
  // Com o dia escolhido, vai para o calendário
  const ipva = S.gasFixos.find((e) => e.so);
  gastoQueVem({ id: ipva.id, d: 'IPVA', v: 500, m: '2027-01', pay: 'Pix', c: '', dia: 18 });
  r = agendaDoMes('2027-01');
  assert.deepEqual(nomes(r, 18), ['IPVA']);
  assert.deepEqual(r.semDia.map((x) => x.d), ['Roxo']);
  gastoQueVem({ id: ipva.id, d: 'IPVA', v: 500, m: '2027-01', pay: 'Pix', c: '' });
  assert.equal(agendaDoMes('2027-01').semDia.length, 2);
});

test('conta prevista no cartão só informa: o valor sai na fatura', () => {
  const S = janeiro();
  S.gasFixos.push({ id: 'aca', d: 'Academia', v: 90, dia: 20, ini: '2027-01', c: '', pay: 'Azul' }); // dia 20, a fatura vence no mês seguinte
  const jan = agendaDoMes('2027-01');
  const aca = jan.dias[19].itens.find((x) => x.d === 'Academia');
  assert.equal(aca.s, 'info');
  assert.equal(aca.b, 0);
  const fev = agendaDoMes('2027-02').dias[9].itens.find((x) => x.tipo === 'fatura');
  assert.equal(fev.v, 90);
  assert.match(limpo(fev.det), /com R\$ 90,00 ainda previstos/);
});

test('sem o saldo do banco, o calendário funciona sem os dias apertados', () => {
  const S = janeiro({ conta: undefined });
  let r = agendaDoMes('2027-01');
  assert.equal(r.banco, null);
  assert.equal(r.pior, null);
  assert.deepEqual(nomes(r, 15), ['Salário']);
  assert.equal(r.sai, 1919);
  S.conta = [{ m: '2027-01', v: 10 }];
  assert.equal(agendaDoMes('2026-12').antes, '2027-01');
  S.contaOff = 1;
  assert.equal(agendaDoMes('2027-01').banco, null);
  dados();
  assert.ok(agendaDoMes('2027-01').vazio);
});

test('a soma dos dias fecha com o Mês em qualquer situação', () => {
  // Dados sorteados, sempre os mesmos: lançamentos, cartões, pessoas, dívidas, assinaturas e lembretes
  let s = 7;
  const sorte = (n) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  const dia = (m, d = 28) => m + '-' + String(1 + sorte(d)).padStart(2, '0');
  const pays = ['Pix', 'Azul', 'Verde', 'Sem dia', 'Boleto', 'Vale'];
  for (let k = 0; k < 60; k++) {
    const cur = ['2026-12', '2027-01', '2027-02'][k % 3];
    hojeE(k % 7 === 0 ? cur + '-01' : k % 7 === 1 ? cur + '-28' : dia(cur));
    const ms = [-2, -1, 0, 0, 0, 1, 2].map((i) => addM(cur, i));
    const S = dados({
      cards: [{ n: 'Azul', c: '#111111', cl: 3, vc: 10 }, { n: 'Verde', c: '#222222', cl: 25, vc: 5 }, { n: 'Sem dia', c: '#333333' }],
      vales: [{ id: 'va', n: 'Vale', c: '#333333', sd: [{ dt: '2026-09-01', v: 500 }], rec: [{ m: '2026-09', v: 500, dia: 3 }] }],
      tx: Array.from({ length: 30 }, () => {
        const m = ms[sorte(7)];
        const tipo = ['var', 'var', 'fixo', 'in', 'inv', 'divpag'][sorte(6)];
        const v = 10 + sorte(500);
        return tx(tipo, tipo === 'inv' && sorte(3) === 0 ? -v : v, dia(m), { pay: pays[sorte(6)], m: sorte(8) === 0 ? addM(m, 1) : m, d: 'x' + sorte(40), os: /var|fixo/.test(tipo) && sorte(4) === 0 ? [{ w: ['Ana', 'Bia'][sorte(2)], v: 5 }] : undefined });
      }),
      entFixas: [{ id: 'e1', d: 'Salário', v: 3000, dia: 1 + sorte(31), ini: '2026-11' }],
      gasFixos: Array.from({ length: 4 }, (_, i) => ({ id: 'g' + i, d: 'Conta ' + i, v: 50 + sorte(300), dia: 1 + sorte(31), ini: addM(cur, -sorte(2)), c: '', pay: pays[sorte(6)], ...(i === 3 ? { so: 1, fim: cur, ini: cur } : {}) })),
      assin: [{ id: 'a1', n: 'Filmes', v: 40, desde: '2026-10', dia: 1 + sorte(31), cartao: pays[sorte(6)] }, { id: 'a2', n: 'Nuvem', v: 15, desde: '2026-10', cartao: 'Pix' }],
      dividas: [
        { id: 'd1', pessoa: 'Maria', tipo: 'emp', mensal: 100, dia: sorte(2) ? 1 + sorte(28) : undefined, itens: [{ id: 'i', d: 'x', v: 900, dt: '2026-09-02' }], pagamentos: sorte(2) ? [{ id: 'p', v: 100, dt: dia(cur), m: cur }] : [] },
        { id: 'd2', pessoa: 'Loja', tipo: 'parc', itens: [], pagamentos: [], parc: { n: 8, v: 70, ini: '2026-10', dia: 12, antes: sorte(4), auto: sorte(2) ? 1 : undefined, autoDesde: cur } },
      ],
      lembretes: Array.from({ length: 4 }, (_, i) => ({ id: 'l' + i, d: 'Lembrete ' + i, dt: dia(ms[2 + sorte(5)]), v: i % 2 ? 20 + sorte(90) : undefined, rep: i === 3 ? 'mes' : undefined })),
      conta: [{ m: addM(cur, -sorte(3)), v: 1000 }],
    });
    ms.forEach((m) => S.cards.forEach((c) => sorte(3) === 0 && (S.cp[m + '|' + c.n] = true)));
    const perto = (a, b, oque) => assert.ok(Math.abs(a - b) < 0.02, `caso ${k}, ${oque}: ${a} x ${b}`);
    for (const m of [cur, addM(cur, 1), addM(cur, 2)]) {
      const r = agendaDoMes(m);
      const c = calc(m, true);
      const dd = aindaPrevisto(m, c).dia;
      perto((r.banco.hoje ?? r.banco.ini) + r.entra - r.sai - dd, r.banco.fim, m);
      const antes = r.dias.at(-2);
      const ultimo = r.dias.at(-1).itens.concat(r.semDia).reduce((a, x) => a + x.b, 0) + aindaPrevisto(m, c).volta - r.banco.porDia;
      if (m > cur) perto(antes.saldo + ultimo, r.banco.fim, m + ' no último dia');
    }
    const c = calc(cur, true);
    const v = contaNoMes(cur);
    const p = contaNoMes(addM(cur, -1));
    perto(Object.values(jaMexeu(cur, c)).reduce((a, x) => a + x, 0), c.saldo - adiante(c, S), 'até hoje ' + v.quando);
    if (p.quando) perto(p.ini + Object.values(jaMexeu(addM(cur, -1), calc(addM(cur, -1), true))).reduce((a, x) => a + x, 0), p.fim, 'mês que passou');
  }
});
/** O que está anotado no mês com data que ainda vem (não mexeu na conta) */
function adiante(c, S) {
  const hj = new Date();
  const iso = hj.getFullYear() + '-' + String(hj.getMonth() + 1).padStart(2, '0') + '-' + String(hj.getDate()).padStart(2, '0');
  const conta = (t) => !/var|fixo/.test(t.k) || (!S.cards.some((x) => x.n === t.pay) && t.pay !== 'Vale');
  return c.t.filter((t) => t.date > iso && conta(t)).reduce((a, t) => a + (t.k === 'in' ? t.v : -t.v), 0) - c.dvPag.filter((x) => x.dt > iso).reduce((a, x) => a + x.v, 0);
}

// --- Lembretes -------------------------------------------------------------

test('lembrete com valor entra na previsão do mês, e "Paguei" vira gasto sem contar duas vezes', () => {
  const S = janeiro();
  const sobra = () => {
    const c = calc('2027-01');
    return sobraPrevista(c, aindaPrevisto('2027-01', c));
  };
  const com = sobra();
  const e = salvarLembrete({ d: 'Presente', dt: '2027-01-18', v: 90, av: 1 });
  assert.equal(Math.round(com - sobra()), 90);
  const p = calc('2027-01').gprevLst.find((x) => x.lem && x.lem.id === e.id);
  const t = pagarPrevisto(p, { v: 100, date: '2027-01-08', pay: 'Pix', c: 'Lazer' });
  assert.equal(t.lem, e.id + '|u');
  assert.equal(t.c, 'Lazer');
  assert.equal(t.ef, undefined);
  assert.equal(Math.round(com - sobra()), 100);
  assert.ok(lembretesDoMes('2027-01').find((x) => x.id === e.id).feito);
  assert.deepEqual(nomes(agendaDoMes('2027-01'), 18), ['Presente ok']);
  S.tx = S.tx.filter((x) => x !== t); // apagou o gasto: volta a ficar por pagar
  assert.equal(lembretesDoMes('2027-01').find((x) => x.id === e.id).feito, false);
  // No cartão, vai para o mês da fatura
  assert.equal(pagarPrevisto(p, { v: 90, date: '2027-01-08', pay: 'Azul' }).m, '2027-02');
});

test('lembrete que repete: feito, adiado e pulado valem só para aquela vez', () => {
  hojeE('2027-01-08');
  dados();
  const e = salvarLembrete({ d: 'Remédio', dt: '2027-01-31', rep: 'mes' });
  const em = (m) => lembretesDoMes(m).map((x) => x.dt.slice(5) + (x.feito ? ' ok' : ''));
  assert.deepEqual([em('2026-12'), em('2027-01'), em('2027-02'), em('2027-03')], [[], ['01-31'], ['02-28'], ['03-31']]);
  const desfazer = marcarFeito(e.id, '2027-01');
  assert.deepEqual(em('2027-01'), ['01-31 ok']);
  desfazer();
  assert.deepEqual(em('2027-01'), ['01-31']);
  marcarFeito(e.id, '2027-01');
  adiar(e.id, '2027-02', '2027-03-02');
  assert.deepEqual([em('2027-02'), em('2027-03')], [[], ['03-02', '03-31']]);
  adiar(e.id, '2027-02', '2027-02-28'); // de volta ao dia dele
  assert.deepEqual(acharLembrete(e.id).ad, {});
  pularVez(e.id, '2027-03');
  assert.deepEqual(em('2027-03'), []);
  // Mudar o dia vale para as próximas e não desmarca janeiro
  salvarLembrete({ id: e.id, vez: '2027-02', d: 'Remédio', dt: '2027-02-10', rep: 'mes' });
  assert.deepEqual([em('2027-01'), em('2027-02'), em('2027-04')], [['01-10 ok'], ['02-10'], ['04-10']]);
  // Apagar em abril para de repetir, e o que foi feito continua lá
  const volta = apagarLembrete(e.id, '2027-04');
  assert.deepEqual([em('2027-01'), em('2027-02'), em('2027-04')], [['01-10 ok'], ['02-10'], []]);
  volta();
  assert.deepEqual(em('2027-04'), ['04-10']);

  const a = salvarLembrete({ d: 'IPVA', dt: '2027-02-20', rep: 'ano', v: 900 });
  const ipva = (m) => lembretesDoMes(m).filter((x) => x.id === a.id).length;
  assert.deepEqual([ipva('2026-02'), ipva('2027-02'), ipva('2027-03'), ipva('2028-02')], [0, 1, 0, 1]);
  apagarLembrete(a.id, '2027');
  assert.equal(acharLembrete(a.id), undefined);
});

test('adiar: sugere os dias e mostra como fica o dia mais apertado, sem mudar nada', () => {
  const S = janeiro();
  const antes = JSON.stringify(S.lembretes);
  const x = lembretesDoMes('2027-01').find((y) => y.id === 'den');
  assert.deepEqual(diasParaAdiar(x), [{ dt: '2027-01-13', por: 'O dia seguinte' }, { dt: '2027-01-16', por: 'Depois de entrar Salário' }, { dt: '2027-01-19', por: 'Uma semana depois' }]);
  assert.deepEqual(seAdiar(x, '2027-01-16'), { dia: 10, v: 342 });
  assert.equal(JSON.stringify(S.lembretes), antes);
  assert.equal(somaDias('2027-02-27', 3), '2027-03-02');
});

test('avisos do Mês: no prazo escolhido, e continua até ser feito', () => {
  const S = janeiro();
  const lem = () => avisos().filter((a) => a.tipo === 'lembrete').map((a) => a.x.d + ' ' + a.x.dias);
  assert.deepEqual(lem(), ['Seguro 0']);
  hojeE('2027-01-11');
  assert.deepEqual(lem(), ['Seguro -3', 'Dentista 1']);
  marcarFeito('seg', 'u');
  assert.deepEqual(lem(), ['Dentista 1']);
  hojeE('2027-02-05'); // com valor, de um mês que passou: um aviso só, o do lembrete
  const falta = avisos().find((a) => a.tipo === 'confirmar');
  assert.ok(!falta.l.some((p) => p.lem));
  assert.deepEqual(lem(), ['Dentista -24']);
  hojeE('2027-03-05');
  assert.deepEqual(lem(), []);
  // De um que repete, só a vez mais recente
  S.lembretes = [{ id: 'r', d: 'Remédio', dt: '2027-01-20', dia: 20, rep: 'mes' }];
  hojeE('2027-03-02');
  assert.deepEqual(lembretesParaAvisar().map((x) => x.dt), ['2027-02-20']);
});

test('aviso do Windows: a lista sai da tela e vira um texto curto por dia', () => {
  const { textoDoAviso, limpar } = createRequire(import.meta.url)('../avisos-agenda.js');
  const S = janeiro();
  const l = avisosDoComputador();
  assert.deepEqual(l.slice(0, 3).map((x) => ({ ...x, v: limpo(x.v) })), [
    { de: '2027-01-08', dt: '2027-01-08', t: 'Seguro', v: '' },
    { de: '2027-01-09', dt: '2027-01-10', t: 'Fatura do Azul', v: 'R$ 964,00' },
    { de: '2027-01-11', dt: '2027-01-12', t: 'Dentista', v: 'R$ 200,00' },
  ]);
  const em = (dia) => {
    const t = textoDoAviso(l, dia);
    return t && limpo(t.title + ' / ' + t.body);
  };
  assert.equal(em('2027-01-07'), null);
  assert.equal(em('2027-01-08'), 'Hoje: Seguro / Clique para abrir o Coffree.');
  assert.equal(em('2027-01-09'), 'Amanhã: Fatura do Azul, R$ 964,00 / Ontem: Seguro');
  assert.equal(em('2027-01-11'), 'Amanhã: Dentista, R$ 200,00 / Ontem: Fatura do Azul, R$ 964,00\nDia 8: Seguro');
  assert.equal(em('2027-01-20'), null);
  S.cp['2027-01|Azul'] = true;
  marcarFeito('seg', 'u');
  assert.deepEqual(avisosDoComputador().map((x) => x.t), ['Dentista', 'Fatura do Verde']);
  // Muitos no mesmo dia: o que não cabe vira um número
  const muitos = Array.from({ length: 6 }, (_, i) => ({ de: '2027-01-08', dt: '2027-01-08', t: 'Item ' + i, v: '' }));
  assert.match(textoDoAviso(muitos, '2027-01-08').body, /Item 3\nE mais 2 na Agenda\.$/);
  // O que não tem a forma certa fica de fora
  assert.deepEqual(limpar([null, 3, { de: 'x', dt: '2027-01-08', t: 'a' }, { de: '2027-01-08', dt: '2027-01-08', t: '  ' }, { de: '2027-01-08', dt: '2027-01-08', t: 'a'.repeat(200), v: 5 }]), [{ de: '2027-01-08', dt: '2027-01-08', t: 'a'.repeat(80), v: '' }]);
  assert.deepEqual(limpar('nada'), []);
  assert.equal(textoDoAviso(undefined, '2027-01-08'), null);
});

test('próximos meses: o lembrete com valor aparece na conta do mês', () => {
  const S = janeiro();
  S.lembretes.push({ id: 'ip', d: 'IPVA', dt: '2027-02-20', v: 900, rep: 'ano' });
  const fev = proximosMeses(6).meses[0];
  const l = fev.sai.find((x) => x.nome === 'IPVA');
  assert.deepEqual([l.v, l.det, l.lem], [900, 'lembrete, dia 20', { id: 'ip', vez: '2027' }]);
  assert.equal(Math.round(fev.totEntra - fev.totSai - fev.sobra), 0);
});

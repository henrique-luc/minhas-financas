// Estorno: o dinheiro de uma compra que voltou. Gasto a menos, e não entrada.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { aReceber, calc, gruposAReceber, ovs } from '../src/lib/calc.js';
import { acharCompra, acertarEstornos, anotarEstorno, compraDe, comprasParaEstorno, formDoEstorno, gravarEstorno, lerEstorno, partesDoEstorno, previaEstorno } from '../src/lib/estornos.js';
import { totaisPorCategoria, situacaoLimite } from '../src/lib/limites.js';
import { apagarLancamento } from '../src/lib/lixeira.js';
import { receber, tirarAbatimento, grupoDe } from '../src/lib/recebidos.js';
import { renomearPessoa, planilha } from '../src/lib/ajustes.js';
import { aindaPrevisto, mediaDia, sobraPrevista } from '../src/lib/previsao.js';
import { proximosMeses } from '../src/lib/proximos.js';
import { gastosPorDia } from '../src/lib/dias.js';
import { classificar, jaLancado } from '../src/lib/importar.js';
import { criarVale, saldoDoVale, semResposta, valeNoMes } from '../src/lib/vales.js';
import { buscarTudo } from '../src/lib/busca.js';
import { substituirDados } from '../src/lib/store.js';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const CARTOES = [{ n: 'Nubank', c: '#000', cl: 3, vc: 10 }, { n: 'Inter', c: '#111', cl: 20, vc: 27 }];
const nu = (v, date, d, o = {}) => tx('var', v, date, { d, pay: 'Nubank', m: '2026-12', ...o });
const r2 = (v) => Math.round(v * 100) / 100;

test('estorno: diminui a fatura, a categoria e o gasto do mês, sem virar entrada', () => {
  hojeE('2026-12-06');
  const tenis = nu(240, '2026-11-26', 'Tênis', { c: 'Roupas' });
  dados({ cards: CARTOES, defCard: 'Nubank', tx: [tenis, nu(100, '2026-11-20', 'Mercado', { c: 'Supermercado' }), tx('in', 3000, '2026-12-05')] });
  const f = { compra: tenis.id, v: '240,00', dt: '2026-11-30', mes: '' };
  const r = lerEstorno(f);
  assert.deepEqual([r.erro, r.pay, r.destino, r.v], ['', 'Nubank', '2026-12', 240]);
  assert.deepEqual(previaEstorno({ v: 240, m: r.destino, dt: r.data, pay: r.pay, c: 'Roupas' }), { fatura: { antes: 340, depois: 100 }, cat: { antes: 240, depois: 0 }, vale: null });
  const e = anotarEstorno(f, r);
  assert.deepEqual([e.v, e.est, e.k, e.d, e.c, e.pay, e.m], [-240, tenis.id, 'var', 'Tênis', 'Roupas', 'Nubank', '2026-12']);
  const c = calc('2026-12');
  assert.deepEqual([c.ct.Nubank, c.ent, r2(c.saldo - c.emAberto)], [100, 3000, 2900]);
  assert.equal(r2(totaisPorCategoria(c).cat.Roupas), 0);
  // Já voltou tudo: sai da lista, e não dá para estornar de novo. Corrigindo o próprio estorno, conta como se não existisse
  assert.equal(comprasParaEstorno().some((x) => x.id === tenis.id), false);
  assert.match(lerEstorno({ ...f, v: '10' }).erro, /só falta voltar/);
  assert.equal(lerEstorno({ ...f, v: '100' }, e.id).erro, '');
  assert.equal(formDoEstorno(e).v, '240,00');
  anotarEstorno({ ...f, v: '100' }, lerEstorno({ ...f, v: '100' }, e.id), e.id);
  assert.deepEqual([calc('2026-12').ct.Nubank, compraDe(tenis).resta], [240, 140]);
  assert.ok(buscarTudo('estorno', '2026-01').meses[0].itens.some((x) => x.id === e.id));
  assert.match(planilha('2026'), /Tênis;Estorno;Roupas;Nubank;;-100,00/);
});

test('estorno em outro mês: o mês da compra continua como estava', () => {
  hojeE('2027-01-04');
  const tenis = nu(240, '2026-11-26', 'Tênis', { c: 'Roupas' });
  dados({ cards: CARTOES, tx: [tenis] });
  const f = { compra: tenis.id, v: '240', dt: '2027-01-04', mes: '' };
  const r = lerEstorno(f);
  assert.equal(r.destino, '2027-02'); // depois do fechamento do dia 3
  anotarEstorno({ ...f, mes: '2027-01' }, lerEstorno({ ...f, mes: '2027-01' }));
  assert.equal(calc('2026-12').ct.Nubank, 240);
  assert.deepEqual([calc('2027-01').ct.Nubank, totaisPorCategoria(calc('2027-01')).cat.Roupas], [-240, -240]);
  assert.equal(situacaoLimite(-240, 100).pct, 0);
});

test('o que falta no formulário do estorno', () => {
  hojeE('2026-12-06');
  const t = nu(240, '2026-11-26', 'Tênis');
  dados({ cards: CARTOES, tx: [t] });
  const erro = (f) => lerEstorno({ compra: t.id, v: '10', dt: '2026-12-01', d: '', ...f }).erro;
  assert.match(erro({ compra: '' }), /qual compra/);
  assert.match(erro({ v: '' }), /quanto voltou/);
  assert.match(erro({ v: '300' }), /mais do que a compra/);
  assert.match(erro({ dt: '2026-11-20' }), /antes da compra/);
  assert.match(erro({ compra: 'outra' }), /descrição/);
  assert.equal(erro({ compra: 'outra', d: 'Cashback' }), '');
});

test('compra dividida: a parte da pessoa sai do que ela deve', () => {
  hojeE('2026-12-06');
  const copos = nu(120, '2026-11-20', 'Jogo de copos', { os: [{ w: 'Ana', v: 60 }] });
  const S = dados({ cards: CARTOES, tx: [copos, nu(80, '2026-11-21', 'Pizza', { os: [{ w: 'Ana', v: 40 }] })] });
  const minha = () => { const c = calc('2026-12'); return r2(c.sp.reduce((s, x) => s + x.v - ovs(x), 0)); };
  assert.deepEqual([aReceber().Ana.tot, minha()], [100, 100]);
  // Voltou só um pedaço: o desconto também é só um pedaço
  const e = gravarEstorno({ compra: copos.id, v: 60, dt: '2026-12-01', m: '2026-12', pay: 'Nubank' });
  assert.deepEqual(e.os, [{ w: 'Ana', v: -30 }]);
  assert.deepEqual([aReceber().Ana.tot, minha()], [70, 70]);
  gravarEstorno({ id: e.id, compra: copos.id, v: 120, dt: '2026-12-01', m: '2027-01', pay: 'Nubank' });
  assert.deepEqual([aReceber().Ana.tot, S.ab['2026-12|Ana'].length, S.ab['2026-12|Ana'][0].d], [40, 1, 'estorno de Jogo de copos']);
  assert.equal(gruposAReceber('2027-01').length, 0); // o estorno não cria uma conta nova no mês em que entrou
  // Sem descontar, ela continua devendo tudo
  gravarEstorno({ id: e.id, compra: copos.id, v: 120, dt: '2026-12-01', m: '2026-12', pay: 'Nubank', descontar: false });
  assert.deepEqual([aReceber().Ana.tot, e.os, S.ab['2026-12|Ana']], [100, undefined, undefined]);
});

test('compra dividida: quem já tinha pago fica com "pagou a mais"', () => {
  hojeE('2026-12-06');
  const copos = nu(120, '2026-11-20', 'Jogo de copos', { os: [{ w: 'Ana', v: 60 }] });
  dados({ cards: CARTOES, tx: [copos] });
  assert.equal(partesDoEstorno(compraDe(copos), 120)[0].pagou, false);
  receber(grupoDe('2026-12|Ana'), '2026-12');
  assert.equal(partesDoEstorno(compraDe(copos), 120)[0].pagou, true);
  gravarEstorno({ compra: copos.id, v: 120, dt: '2026-12-01', m: '2026-12', pay: 'Nubank' });
  const g = grupoDe('2026-12|Ana');
  assert.deepEqual([g.aberto, g.aMais, calc('2026-12').rec], [0, 60, 60]); // o dinheiro que ela deu continua nas Entradas
});

test('desfazer o abatimento do estorno: a pessoa volta a dever e o que voltou fica todo para você', () => {
  hojeE('2026-12-06');
  const jantar = nu(90, '2026-11-20', 'Jantar', { os: [{ w: 'Ana', v: 30 }, { w: 'Bia', v: 30 }] });
  const S = dados({ cards: CARTOES, tx: [jantar] });
  const e = gravarEstorno({ compra: jantar.id, v: 90, dt: '2026-12-01', m: '2026-12', pay: 'Nubank' });
  assert.deepEqual(aReceber(), {});
  tirarAbatimento('2026-12|Ana', S.ab['2026-12|Ana'][0].id);
  assert.deepEqual([aReceber().Ana.tot, e.os], [30, [{ w: 'Bia', v: -30 }]]);
  renomearPessoa('Bia', 'Beatriz');
  assert.deepEqual([e.os[0].w, S.ab['2026-12|Beatriz'][0].est, aReceber().Beatriz], ['Beatriz', e.id, undefined]);
  // Abrir e salvar um dado antigo não mexe em nada
  const copia = JSON.parse(JSON.stringify(S));
  substituirDados(JSON.parse(JSON.stringify(S)));
  assert.deepEqual(aReceber().Ana.tot, 30);
  assert.equal(copia.tx.length, 2);
});

test('compra parcelada: aparece uma vez, com o total, e o desconto se espalha pelas parcelas', () => {
  hojeE('2026-12-06');
  const p = (i, m) => nu(100, '2026-11-09', 'Geladeira', { par: i + '/3', m, os: [{ w: 'Ana', v: 50 }] }); // sem grp, como nas versões antigas
  const l = [p(1, '2026-12'), p(2, '2027-01'), p(3, '2027-02')];
  const S = dados({ cards: CARTOES, tx: l.slice() });
  const x = comprasParaEstorno();
  assert.deepEqual([x.length, x[0].total, x[0].n], [1, 300, 3]);
  const e = gravarEstorno({ compra: x[0].id, v: 150, dt: '2026-12-01', m: '2026-12', pay: 'Nubank' });
  assert.deepEqual(l.map((t) => t.grp), [e.est, e.est, e.est]);
  assert.deepEqual(['2026-12', '2027-01', '2027-02'].map((m) => S.ab[m + '|Ana'][0].v), [25, 25, 25]);
  assert.deepEqual(e.os, [{ w: 'Ana', v: -75 }]);
  // Uma parcela apagada: o estorno fica, e o desconto segue as que restaram (e volta com o desfazer)
  const desfazer = apagarLancamento(l[1].id);
  assert.equal(desfazer.estornos, 0);
  assert.deepEqual([S.ab['2027-01|Ana'], S.tx.includes(e)], [undefined, true]);
  desfazer();
  assert.deepEqual([S.ab['2027-01|Ana'][0].v, e.os], [25, [{ w: 'Ana', v: -75 }]]);
});

test('apagar a compra leva o estorno junto, e o desfazer traz os dois', () => {
  hojeE('2026-12-06');
  const copos = nu(120, '2026-11-20', 'Jogo de copos', { os: [{ w: 'Ana', v: 60 }] });
  const S = dados({ cards: CARTOES, tx: [nu(10, '2026-11-19', 'Pão'), copos, nu(12, '2026-11-22', 'Café')] });
  const e = gravarEstorno({ compra: copos.id, v: 120, dt: '2026-12-01', m: '2026-12', pay: 'Nubank' });
  const ordem = S.tx.map((t) => t.id);
  const desfazer = apagarLancamento(copos.id);
  assert.deepEqual([desfazer.estornos, S.tx.length, S.ab['2026-12|Ana']], [1, 2, undefined]);
  assert.equal(desfazer(), true);
  assert.deepEqual([S.tx.map((t) => t.id), aReceber()], [ordem, {}]);
  // Só o estorno: a pessoa volta a dever
  const volta = apagarLancamento(e.id);
  assert.equal(aReceber().Ana.tot, 60);
  volta();
  assert.deepEqual(aReceber(), {});
});

test('mudar a compra leva o estorno: categoria, cartão e divisão', () => {
  hojeE('2026-12-06');
  const t = nu(120, '2026-11-20', 'Jogo de copos', { c: 'Casa', os: [{ w: 'Ana', v: 60 }] });
  const S = dados({ cards: CARTOES, tx: [t] });
  const e = gravarEstorno({ compra: t.id, v: 120, dt: '2026-11-25', m: '2026-12', pay: 'Nubank' });
  Object.assign(t, { c: 'Presentes', pay: 'Inter', m: '2026-12', os: [{ w: 'Bia', v: 40 }] });
  acertarEstornos(t, 'Nubank');
  assert.deepEqual([e.c, e.pay, e.m, e.os], ['Presentes', 'Inter', '2026-12', [{ w: 'Bia', v: -40 }]]); // Inter fecha dia 20 e vence dia 27
  assert.deepEqual([Object.keys(S.ab), aReceber()], [['2026-12|Bia'], {}]);
  // A divisão foi tirada: não há mais o que descontar
  delete t.os;
  acertarEstornos(t);
  assert.deepEqual([e.os, Object.keys(S.ab)], [undefined, []]);
});

test('previsões: o estorno não derruba a média do dia a dia nem faz o mês gastar mais', () => {
  hojeE('2026-12-10');
  const nov = tx('var', 240, '2026-11-20', { d: 'Tênis' });
  dados({ tx: [nov, tx('var', 300, '2026-11-05', { d: 'Mercado' }), tx('var', 540, '2026-10-05', { d: 'Mercado' }), tx('in', 3000, '2026-12-05')] });
  assert.equal(mediaDia().v, 540);
  const antes = aindaPrevisto('2026-12').dia;
  gravarEstorno({ compra: nov.id, v: 240, dt: '2026-12-08', m: '2026-12', pay: 'Pix' });
  assert.equal(mediaDia().v, 420); // novembro custou 300, o tênis voltou
  assert.ok(aindaPrevisto('2026-12').dia <= antes);
  // Um estorno já marcado para um mês que vem é uma linha à parte, e a conta continua fechando
  gravarEstorno({ compra: 'outra', v: 50, dt: '2027-01-03', m: '2027-01', pay: 'Pix', d: 'Cashback', c: 'Outros' });
  const jan = proximosMeses(1).meses[0];
  assert.deepEqual(jan.entra.map((x) => [x.nome, x.v]), [['Estornos', 50]]);
  assert.equal(r2(jan.totEntra - jan.totSai), jan.sobra);
  const c = calc('2027-01', true);
  assert.equal(jan.sobra, sobraPrevista(c, aindaPrevisto('2027-01', c)));
});

test('calendário: o estorno aparece no dia, sem apagar o que se gastou nele', () => {
  hojeE('2026-12-28');
  const t = tx('var', 80, '2026-12-10', { d: 'Livro' });
  const par = tx('var', 100, '2026-12-01', { d: 'TV', par: '1/2', grp: 'g' });
  dados({ tx: [t, par, tx('var', 30, '2026-12-12', { d: 'Almoço' })] });
  gravarEstorno({ compra: t.id, v: 80, dt: '2026-12-12', m: '2026-12', pay: 'Pix' });
  gravarEstorno({ compra: 'g', v: 50, dt: '2026-12-15', m: '2026-12', pay: 'Pix' });
  const r = gastosPorDia('2026-12');
  assert.deepEqual([r.dias[11].v, r.dias[11].itens.map((i) => [i.d, i.v, i.est]), r.total], [30, [['Almoço', 30, false], ['Livro', -80, true]], 30]);
  assert.equal(r.dias[14].itens.length, 0); // o de uma compra parcelada só em "Contar tudo", como ela
  assert.equal(gastosPorDia('2026-12', true).dias[14].itens.length, 1);
});

test('gasto fixo estornado continua previsto no mês seguinte, e o estorno não conta como pago', () => {
  hojeE('2027-01-10');
  const net = tx('fixo', 100, '2026-12-05', { d: 'Internet', m: '2026-12', ef: 'gf' });
  dados({ tx: [net], gasFixos: [{ id: 'gf', d: 'Internet', v: 100, dia: 5, c: 'Internet', pay: 'Pix', ini: '2026-12' }] });
  gravarEstorno({ compra: net.id, v: 100, dt: '2027-01-08', m: '2027-01', pay: 'Pix' });
  assert.deepEqual(calc('2027-01').gprevLst.map((p) => [p.d, p.v]), [['Internet', 100]]);
});

test('vale: o que voltou soma no saldo, e de antes do cadastro ele já contava', () => {
  hojeE('2026-12-05');
  const S = dados({ cards: CARTOES });
  const vale = criarVale({ n: 'Vale', c: '#0a0', s: 500, v: 900, dia: 1 });
  const m = tx('var', 100, '2026-12-06', { d: 'Mercado', pay: 'Vale', m: '2026-12' });
  S.tx.push(m);
  hojeE('2026-12-10');
  assert.equal(saldoDoVale(vale), 400);
  assert.deepEqual(previaEstorno({ v: 40, m: '2026-12', dt: '2026-12-09', pay: 'Vale', c: '' }).vale, { muda: true, desde: undefined, fica: 440 });
  gravarEstorno({ compra: m.id, v: 40, dt: '2026-12-09', m: '2026-12', pay: 'Vale' });
  assert.equal(saldoDoVale(vale), 440);
  assert.equal(valeNoMes(vale, '2026-12').gastou, 60);
  const velho = gravarEstorno({ compra: 'outra', d: 'Troca', c: '', v: 20, dt: '2026-12-02', m: '2026-12', pay: 'Vale' });
  assert.deepEqual([velho.vd, saldoDoVale(vale), semResposta(vale)], [0, 440, []]);
});

test('importar a fatura: o que voltou já vem como estorno da compra, para conferir', () => {
  hojeE('2026-12-06');
  const tenis = nu(240, '2026-11-26', 'Netshoes', { c: 'Roupas', os: [{ w: 'Ana', v: 120 }] });
  dados({ cards: CARTOES, tx: [tenis, nu(50, '2026-11-10', 'Farmácia', { c: 'Saúde' })] });
  const linhas = [
    { date: '2026-11-19', d: 'Bar', v: 33 }, { date: '2026-11-20', d: 'Padaria', v: 12 }, { date: '2026-11-21', d: 'Posto', v: 90 }, { date: '2026-11-22', d: 'Uber', v: 20 },
    { date: '2026-11-30', d: 'Estorno de NETSHOES*SP', v: -240 }, { date: '2026-12-01', d: 'Pagamento recebido', v: -700 }, { date: '2026-11-12', d: 'Crédito de anuidade', v: -9.9 },
  ];
  const p = classificar(linhas, { pay: 'Nubank', cartao: true, mesFatura: '2026-12' });
  assert.deepEqual(p.slice(4).map((x) => [x.k, x.marcado, x.compra, x.c, x.pay]), [['est', false, tenis.id, 'Roupas', 'Nubank'], ['in', false, undefined, '', ''], ['est', false, undefined, '', 'Nubank']]);
  assert.match(p[4].aviso, /Netshoes, de 26\/11\. Desconta R\$\s120,00 do que Ana te deve/);
  gravarEstorno({ compra: tenis.id, v: 240, dt: '2026-11-30', m: '2026-12', pay: 'Nubank' });
  assert.equal(jaLancado(p[4]).est, tenis.id);
  // No extrato da conta, só o que diz que é estorno
  const e = classificar([{ date: '2026-12-01', d: 'Pix enviado Loja', v: -30 }, { date: '2026-12-02', d: 'Luz', v: -80 }, { date: '2026-12-03', d: 'Devolução Pix Loja', v: 30 }, { date: '2026-12-04', d: 'Salário', v: 3000 }], { pay: 'Pix', cartao: false, mesFatura: '2026-12' });
  assert.deepEqual(e.map((x) => [x.k, x.marcado]), [['var', true], ['var', true], ['est', true], ['in', true]]);
});

test('compra que não está mais no app: o estorno vira "Outra compra"', () => {
  hojeE('2026-12-06');
  dados({ cards: CARTOES, tx: [{ id: 'e', k: 'var', v: -30, date: '2026-12-01', m: '2026-12', d: 'Bola', c: 'Lazer', pay: 'Pix', est: 'sumiu' }] });
  assert.equal(acharCompra('sumiu'), null);
  assert.deepEqual(formDoEstorno({ id: 'e', v: -30, date: '2026-12-01', m: '2026-12', d: 'Bola', c: 'Lazer', pay: 'Pix', est: 'sumiu' }).compra, 'outra');
});

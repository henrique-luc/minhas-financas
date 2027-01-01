// Primeiros passos, explicação das páginas, contas que se repetem e quadro de novidades.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { S } from '../src/lib/store.js';
import {
  PASSOS, comecar, emPassos, explicarDeNovo, jaExplicou, naoUso, passoFeito, proximoPasso, pularTutorial, reverPassos, saudacao, seExplica, semNada, terminarPassos,
} from '../src/lib/tutorial.js';
import { contaRepete, criarContas, gastosPrevistos } from '../src/lib/gastosFixos.js';
import { NOVIDADES, VERSAO_ATUAL, novidadesDesde, pontoDePartida, versaoCurta } from '../src/lib/novidades.js';

afterEach(voltarRelogio);

test('primeira vez: liga os passos uma vez só, e nada é novidade', () => {
  dados();
  assert.ok(semNada());
  assert.ok(comecar());
  assert.deepEqual(S.tut, { e: 'passos', pag: {} });
  assert.equal(S.nov, VERSAO_ATUAL);
  assert.equal(comecar(), false);
  assert.ok(emPassos());
});

test('quem já usa o app não vê o tutorial, tenha anotado o que for', () => {
  for (const x of [
    { tx: [tx('in', 100, '2026-12-05')] }, { cards: [{ n: 'Cartão', c: '#123456' }] }, { assin: [{ id: 'a', n: 'Filmes', v: 20 }] },
    { goals: [{ id: 'g', n: 'Viagem', t: 100, dep: [] }] }, { gasFixos: [{ id: 'f', d: 'Aluguel', v: 10, dia: 1, ini: '2026-12' }] }, { conta: [{ m: '2026-12', v: 10 }] },
    { nov: '2.20.0' }, // já passou por aqui e apagou tudo
  ]) {
    dados(x);
    assert.equal(comecar(), false, JSON.stringify(Object.keys(x)));
    assert.equal(S.tut, undefined);
    assert.equal(seExplica('metas'), false);
  }
});

test('cada etapa se marca sozinha quando o dado existe', () => {
  dados();
  comecar();
  assert.deepEqual(PASSOS.map(passoFeito), [false, false, false, false, false]);
  assert.equal(proximoPasso(), 'nome');
  S.me = { nome: 'Ana' };
  assert.equal(proximoPasso(), 'cartao');
  S.tx.push(tx('var', 8, '2026-12-26')); // fora de ordem
  assert.ok(passoFeito('gasto'));
  assert.equal(proximoPasso(), 'cartao');
  naoUso('cartao');
  assert.equal(proximoPasso(), 'entrada');
  S.entFixas = [{ id: 'e', d: 'Salário', v: 3000, dia: 5, ini: '2026-12' }];
  assert.equal(proximoPasso(), 'contas');
  S.gasFixos = [{ id: 'q', d: 'IPVA', v: 900, dia: 10, ini: '2027-01', fim: '2027-01', so: 1 }]; // gasto que vem não é conta que se repete
  assert.equal(proximoPasso(), 'contas');
  naoUso('contas');
  assert.equal(proximoPasso(), null);
  terminarPassos();
  assert.deepEqual(S.tut, { e: 'fim', pag: { mes: 1 }, nao: { cartao: 1, contas: 1 } });
});

test('entrada anotada à mão e vale alimentação também contam', () => {
  dados({ tx: [tx('in', 50, '2026-12-01')] });
  assert.ok(passoFeito('entrada'));
  assert.equal(passoFeito('gasto'), false);
  assert.equal(passoFeito('cartao'), false);
  S.vales = [{ id: 'v', n: 'Vale', sd: [], rec: [] }];
  assert.ok(passoFeito('cartao'));
});

test('explicação: uma vez por página, e no Mês só depois das etapas', () => {
  dados();
  comecar();
  assert.equal(seExplica('mes'), false);
  assert.ok(seExplica('metas'));
  jaExplicou('metas');
  assert.equal(seExplica('metas'), false);
  terminarPassos();
  assert.equal(seExplica('mes'), false); // foi explicado no "Tudo pronto"
  assert.ok(seExplica('ano'));
});

test('pular: nada mais aparece sozinho, e dá para abrir de novo', () => {
  dados();
  comecar();
  pularTutorial();
  assert.equal(emPassos(), false);
  assert.equal(seExplica('mes') || seExplica('metas'), false);
  reverPassos();
  assert.ok(emPassos());
  assert.equal(S.tut.rever, undefined); // falta coisa: segue a fila normal
  explicarDeNovo('cfg');
  assert.ok(emPassos()); // pedir a explicação das páginas não fecha as etapas
  assert.equal(seExplica('cfg'), false);
  assert.ok(seExplica('metas'));
});

test('quem já usa pode rever tudo, sem estragar o que tem', () => {
  dados({ me: { nome: 'Bia' }, cards: [{ n: 'Cartão', c: '#123456' }], gasFixos: [{ id: 'f', d: 'Aluguel', v: 10, dia: 1, ini: '2026-12' }], tx: [tx('in', 100, '2026-12-05'), tx('var', 5, '2026-12-06')] });
  reverPassos();
  assert.deepEqual(S.tut, { e: 'passos', rever: 1 });
  terminarPassos();
  assert.deepEqual(S.tut, { e: 'fim' });
  explicarDeNovo('cfg');
  assert.ok(seExplica('mes') && seExplica('str'));
  assert.equal(seExplica('cfg'), false);
});

test('saudação com o nome', () => {
  dados();
  assert.equal(saudacao(), 'Oi! Café na mão? Então vamos ao mês.');
  S.me = { nome: '  Ana ' };
  assert.equal(saudacao(), 'Oi, Ana! Café na mão? Então vamos ao mês.');
  S.me = { nome: 'Ana Beatriz de Souza Lima' };
  assert.equal(saudacao(), 'Oi, Ana! Café na mão? Então vamos ao mês.');
});

test('contas que se repetem: entram de uma vez, como previstas, sem lançar nada', () => {
  hojeE('2026-12-26');
  dados({ gasFixos: [{ id: 'v', d: 'IPVA', v: 900, dia: 10, ini: '2027-01', fim: '2027-01', so: 1 }] });
  criarContas([{ d: 'Aluguel', v: 1200, dia: 10, c: 'Moradia', pay: 'Pix' }, { d: 'Água', v: 60, dia: 31, c: 'Água', pay: 'Boleto' }], '2027-01');
  assert.equal(S.tx.length, 0);
  assert.equal(S.gasFixos.length, 3);
  assert.deepEqual(gastosPrevistos('2026-12', []).map((p) => p.d), []);
  assert.deepEqual(gastosPrevistos('2027-02', []).map((p) => [p.d, p.v, p.c, p.pay]).sort(), [['Aluguel', 1200, 'Moradia', 'Pix'], ['Água', 60, 'Água', 'Boleto']]);
  assert.ok(contaRepete('aluguel') && contaRepete(' agua '));
  assert.equal(contaRepete('Luz'), false);
  assert.equal(contaRepete('IPVA'), false);
  S.gasFixos.find((e) => e.d === 'Aluguel').fim = '2026-11'; // parou de repetir: pode voltar
  assert.equal(contaRepete('Aluguel'), false);
});

const L = [
  { v: '2.10.0', itens: [{ t: 'A', d: 'a.', p: 1 }, { t: 'B', d: 'b.', p: 1 }, { t: 'C', d: 'c.' }] },
  { v: '2.9.1', itens: [{ t: 'Conserto', d: 'x.' }] },
  { v: '2.9.0', itens: [{ t: 'A', d: 'velho.', p: 1 }, { t: 'D', d: 'd.', p: 1 }, { t: 'E', d: 'e.', p: 1 }, { t: 'F', d: 'f.', p: 1 }] },
];

test('novidades: só as principais, de quem pulou versões, sem repetir e no máximo 4', () => {
  const t = (v) => novidadesDesde(v, L).itens.map((i) => i.t);
  assert.deepEqual(t('2.10.0'), []);
  assert.deepEqual(t('2.9.1'), ['A', 'B']); // 2.10 é mais nova que 2.9
  assert.deepEqual(t('2.9.0'), ['A', 'B']);
  assert.deepEqual(t('2.8.3'), ['A', 'B', 'D', 'E']);
  assert.deepEqual([novidadesDesde('2.8.3', L).total, novidadesDesde('2.8.3', L).versoes], [8, 3]);
  assert.deepEqual(novidadesDesde('2.9.0', L.slice(1)), { itens: [], total: 1, versoes: 1 }); // só consertos
  assert.deepEqual(t('3.0.0'), []);
});

test('novidades: de onde começar quando a versão nunca foi anotada', () => {
  assert.equal(pontoDePartida('2.8.0', L), '2.8.0');
  for (const x of ['', undefined, null, 'lixo']) assert.equal(pontoDePartida(x, L), '2.9.1');
  assert.equal(versaoCurta('2.20.0'), '2.20');
  assert.equal(versaoCurta('2.18.1'), '2.18.1');
});

test('novidades de verdade: a versão bate com a do programa, e todo "Ver" leva a algum lugar', () => {
  assert.equal(VERSAO_ATUAL, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  const tela = readFileSync(new URL('../src/ui/Novidades.jsx', import.meta.url), 'utf8');
  const destinos = [.../const DESTINOS = \{([\s\S]*?)\n\};/.exec(tela)[1].matchAll(/^  (\w+): /gm)].map((x) => x[1]);
  assert.ok(destinos.length > 3);
  for (const n of NOVIDADES) {
    assert.ok(n.itens.filter((i) => i.p).length <= 4, n.v);
    for (const i of n.itens) if (i.ir) assert.ok(i.p && destinos.includes(i.ir), n.v + ' ' + i.t);
  }
});

test('cada página do menu tem os seus três pontos', () => {
  const paginas = [...readFileSync(new URL('../src/config.js', import.meta.url), 'utf8').matchAll(/^  \['(\w+)', /gm)].map((x) => x[1]);
  const tela = readFileSync(new URL('../src/ui/Explicacao.jsx', import.meta.url), 'utf8');
  assert.equal(paginas.length, 8);
  for (const p of paginas) assert.equal(new RegExp('^  ' + p + ': \\[\\n((?:    \\[.*\\],\\n)+)', 'm').exec(tela.replace(/\r/g, ''))[1].trim().split('\n').length, 3, p);
});

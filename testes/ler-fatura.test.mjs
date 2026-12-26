// Do texto de um PDF ou de um print até as compras. Lojas e valores inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataDigitada, lerFatura, somaLida } from '../src/lib/lerFatura.js';
import { classificar, reconferir } from '../src/lib/importar.js';
import { tipoDoArquivo } from '../src/lib/lerArquivos.js';
import { dados, tx } from './ajuda.mjs';

const CARTAO = { cartao: true, mes: '2026-12', hoje: '2026-12-10' };
const CONTA = { cartao: false, mes: '2026-12', hoje: '2026-12-10' };

/** Uma página: cada linha é uma lista de [x, texto] (ou [x, texto, certeza]); passo = distância entre as linhas */
const pagina = (linhas, { img = false, passo = 16, h = 10 } = {}) => ({
  img,
  ps: linhas.flatMap((l, i) => (l || []).map(([x, t, c]) => ({ t, x, y: i * passo, w: t.length * h * 0.5, h, ...(img ? { c: c ?? 95 } : {}) }))),
});
const ler = (linhas, op = CARTAO, pg) => lerFatura([pagina(linhas, pg)], op);
const curto = (r) => r.linhas.map((l) => [l.date, l.d, l.v, l.par].filter((x) => x !== '').join(' | '));

test('tabela simples: data, nome e valor na mesma linha', () => {
  const r = ler([
    [[0, 'Banco Exemplo · Fatura do cartão']],
    [[0, 'Vencimento 20/12/2026'], [200, 'Total desta fatura R$ 1.263,90']],
    [[0, 'Limite total R$ 9.000,00 · Pagamento mínimo R$ 189,58']],
    [[0, 'Data'], [50, 'Lançamento'], [300, 'Valor (R$)']],
    [[0, '20/11'], [50, 'PAGAMENTO EFETUADO'], [300, '-1.830,44']],
    [[0, '21/11'], [50, 'PADARIA PÃO DOCE'], [300, '23,90']],
    [[0, '25/11'], [50, 'MUNDO DOS MÓVEIS 04/10'], [300, '1.200,00']],
    [[0, '02/12'], [50, 'LOJA 1001 COISAS'], [300, '40,00']],
  ]);
  assert.deepEqual(curto(r), ['2026-11-21 | PADARIA PÃO DOCE | 23.9', '2026-11-25 | MUNDO DOS MÓVEIS | 1200 | 4/10', '2026-12-02 | LOJA 1001 COISAS | 40']);
  assert.equal(r.venc, '2026-12');
  assert.equal(r.totais[0].v, 1263.9);
  assert.equal(somaLida(r.linhas), 1263.9);
  assert.deepEqual(r.fora.filter((l) => l.motivo === 'Pagamento da fatura').map((l) => l.d), ['PAGAMENTO EFETUADO']);
  assert.ok(r.linhas.every((l) => !l.duv.length));
});

test('duas colunas, com linha sem valor ao lado e outra fatura no fim', () => {
  const r = ler([
    [[0, 'Lançamentos: compras e saques'], [300, 'Lançamentos: compras e saques']],
    [[0, '12/11'], [40, 'MERCADO BOA SAFRA'], [200, '100,00'], [300, '15/11'], [340, 'CAFÉ COADO'], [500, '12,50']],
    [[40, 'ALIMENTAÇÃO SAO PAULO'], [300, '16/11'], [340, 'CINEMA LUA'], [500, '48,00']],
    [[0, '13/11'], [40, 'POSTO TRÊS IRMÃOS'], [200, '150,00'], [340, 'LAZER SAO PAULO']],
    [[0, '14/11'], [40, 'ÓTICA VISÃO 02/05'], [200, '90,00'], [300, '18/11'], [340, 'PET SHOP AU AU'], [500, '60,00']],
    [[0, 'Total dos lançamentos'], [200, '460,50'], [300, 'Compras parceladas - próximas faturas']],
    [[300, '14/11'], [340, 'ÓTICA VISÃO 03/05'], [500, '90,00']],
  ]);
  assert.deepEqual(curto(r), [
    '2026-11-12 | MERCADO BOA SAFRA | 100',
    '2026-11-13 | POSTO TRÊS IRMÃOS | 150',
    '2026-11-14 | ÓTICA VISÃO | 90 | 2/5',
    '2026-11-15 | CAFÉ COADO | 12.5',
    '2026-11-16 | CINEMA LUA | 48',
    '2026-11-18 | PET SHOP AU AU | 60',
  ]);
  assert.deepEqual(r.fora.filter((l) => l.motivo === 'De outra fatura').map((l) => l.par), ['3/5']);
  assert.equal(r.totais[0].v, 460.5);
});

test('coluna de parcela não é confundida com outra coluna de datas', () => {
  const r = ler([
    [[0, '12/11'], [60, 'LOJA A UM'], [200, '02/10'], [300, '10,00']],
    [[0, '13/11'], [60, 'LOJA B DOIS'], [200, '03/10'], [300, '20,00']],
    [[0, '14/11'], [60, 'LOJA C TRES'], [200, '04/10'], [300, '30,00']],
    [[0, '15/11'], [60, 'LOJA D QUATRO'], [205, '-'], [300, '40,00']],
  ]);
  assert.deepEqual(curto(r), ['2026-11-12 | LOJA A UM | 10 | 2/10', '2026-11-13 | LOJA B DOIS | 20 | 3/10', '2026-11-14 | LOJA C TRES | 30 | 4/10', '2026-11-15 | LOJA D QUATRO | 40']);
});

test('mês por extenso, final do cartão, dólar e estorno', () => {
  const r = ler([
    [[0, 'TRANSAÇÕES DE 09 NOV A 09 DEZ']],
    [[0, '09 NOV'], [60, '•••• 1234'], [120, 'Livraria Traça - Parcela 2/3'], [400, 'R$ 45,90']],
    [[0, '10 NOV'], [60, '•••• 1234'], [120, 'Loja de Fora'], [400, 'R$ 67,08']],
    [[120, 'USD 12.40 · Conversão: USD 1 = R$ 5,41']],
    [[0, '12 de nov. 2026'], [120, 'Tênis & Cia (Parcela 02 de 10)'], [380, '-'], [400, 'R$ 30,00']],
    [[0, '15 DEZ'], [120, 'Estorno de Livraria Traça'], [400, '-R$ 45,90']],
    [[0, '02 JAN'], [120, 'Academia Força 11/12'], [400, 'R$ 99,00']],
  ]);
  assert.deepEqual(curto(r), [
    '2026-11-09 | Livraria Traça | 45.9 | 2/3',
    '2026-11-10 | Loja de Fora | 67.08',
    '2026-11-12 | Tênis & Cia | 30 | 2/10',
    '2026-12-15 | Estorno de Livraria Traça | -45.9',
    '2026-01-02 | Academia Força | 99 | 11/12',
  ]);
  assert.equal(r.fora.length, 0);
});

test('fatura de janeiro: a compra de dezembro é do ano anterior', () => {
  const r = lerFatura([pagina([[[0, '28/12 Padaria Pão Doce 10,00']], [[0, '03/01 Café Coado 5,00']]])], { ...CARTAO, mes: '2027-01' });
  assert.deepEqual(r.linhas.map((l) => l.date), ['2026-12-28', '2027-01-03']);
});

test('PDF que traz o texto letra por letra', () => {
  const letras = (x, s) => [...s].map((c, i) => [x + i * 5, c]).filter(([, c]) => c !== ' ');
  const r = ler([[...letras(0, '12/11'), ...letras(40, 'PET SHOP'), ...letras(200, '60,00')]]);
  assert.deepEqual(curto(r), ['2026-11-12 | PET SHOP | 60']);
});

const print = (linhas, op = CARTAO) => ler(linhas, op, { img: true, passo: 22, h: 14 });

test('print com a data embaixo do nome', () => {
  const r = print([
    [[0, '19:42'], [300, '87%']],
    [[0, 'Fatura de dezembro']],
    [[0, 'R$ 184,37']],
    null,
    [[40, 'Pizzaria Bella'], [250, 'R$ 66,97']],
    [[40, '23 nov']],
    null,
    [[40, 'Mercado Boa Safra'], [250, 'R$ 51,40']],
    [[40, '08dez · 2 de 6']],
    null,
    [[0, '€)', 30], [40, 'Bazar Estação'], [250, 'R$ 66,00']],
    [[40, 'Ontem']],
  ]);
  assert.deepEqual(curto(r), ['2026-11-23 | Pizzaria Bella | 66.97', '2026-12-08 | Mercado Boa Safra | 51.4 | 2/6', '2026-12-09 | Bazar Estação | 66']);
  assert.deepEqual(r.totais.map((t) => t.v), [184.37]);
});

test('print com a data como título do dia', () => {
  const r = print([
    [[0, 'Segunda-feira, 23 de novembro']],
    null,
    [[0, 'Pizzaria Bella'], [250, 'R$ 66,97']],
    null,
    [[0, 'Café Coado'], [250, 'R$ 9,00']],
    null,
    null,
    [[0, 'Hoje']],
    null,
    [[0, 'Cinema Lua'], [250, 'R$ 48,00']],
  ]);
  assert.deepEqual(curto(r), ['2026-11-23 | Pizzaria Bella | 66.97', '2026-11-23 | Café Coado | 9', '2026-12-10 | Cinema Lua | 48']);
});

test('print com o valor embaixo do nome', () => {
  const r = print([[[0, 'Pizzaria Bella']], [[0, 'R$ 66,97']], [[0, '23 nov']], null, [[0, 'Cinema Lua']], [[0, 'R$ 48,00']], [[0, '24 nov']]]);
  assert.deepEqual(curto(r), ['2026-11-23 | Pizzaria Bella | 66.97', '2026-11-24 | Cinema Lua | 48']);
});

test('o que não deu para ler direito fica marcado, e nunca some', () => {
  const r = print([
    [[0, '10/11'], [60, 'PIZZARIA BELLA'], [250, '66,97']],
    [[0, '11/11'], [60, 'CINEMA LUA'], [250, '48,00', 41]],
    [[0, '12/11'], [60, 'BAZAR ESTAÇÃO'], [250, '37/8,38']],
    [[0, '13/11'], [60, 'CAFÉ COADO'], [250, 'R$ 12.50']],
    [[0, '14/11'], [60, 'LOJA UM'], [250, '7387']],
    [[60, 'POSTO TRÊS IRMÃOS'], [250, '150,00']],
    [[0, '32/11'], [60, 'PET SHOP'], [250, '20,00']],
  ]);
  assert.deepEqual(r.linhas.map((l) => [l.d, l.v, l.duv.join()]), [
    ['PIZZARIA BELLA', 66.97, ''],
    ['CINEMA LUA', 48, 'valor'],
    ['BAZAR ESTAÇÃO', 8.38, 'valor'],
    ['CAFÉ COADO', 12.5, 'valor'],
    ['LOJA UM', null, 'valor'],
    ['POSTO TRÊS IRMÃOS', 150, 'data'],
    ['32/11 PET SHOP', 20, 'data'],
  ]);
});

test('data sem a barra: aproveita e pede para conferir; o nome que começa com número fica inteiro', () => {
  const r = print([
    [[0, '10/11'], [60, 'PIZZARIA BELLA'], [250, '66,97']],
    [[0, '11/11'], [60, 'CINEMA LUA'], [250, '48,00']],
    [[0, '12/11'], [60, '1001 COISAS'], [250, '9,00']],
    [[0, '2111'], [60, 'LAVANDERIA BOLHA'], [250, '72,68']],
    [[60, '1001 COISAS'], [250, '5,00']],
  ]);
  assert.deepEqual(r.linhas.slice(2).map((l) => [l.date, l.d, l.duv.join()]), [['2026-11-12', '1001 COISAS', ''], ['2026-11-21', 'LAVANDERIA BOLHA', 'data'], ['', '1001 COISAS', 'data']]);
});

test('compra repetida em dois prints conta uma vez, com a leitura melhor', () => {
  const l = (d, n, v, c) => [[0, d], [60, n], [250, v, c]];
  const a = pagina([l('10/11', 'PIZZARIA BELLA', '66,97'), l('11/11', 'CINEMA LUA', '48,00'), l('12/11', 'CAFÉ COADO', '9,00', 40)], { img: true });
  const b = pagina([l('11/11', 'CINEMA LUA', '48,00'), l('12/11', 'CAFÉ COADO', '9,00'), l('13/11', 'PET SHOP', '20,00')], { img: true });
  for (const ordem of [[a, b], [b, a]]) {
    const r = lerFatura(ordem, CARTAO);
    assert.equal(r.repetidas, 2);
    assert.equal(somaLida(r.linhas), 143.97);
    assert.ok(r.linhas.every((x) => !x.duv.length));
  }
  assert.equal(lerFatura([a, a], CARTAO).linhas.length, 3);
  // Duas compras iguais no mesmo print são duas mesmo
  const c = pagina([l('10/11', 'CAFÉ COADO', '9,00'), l('10/11', 'CAFÉ COADO', '9,00')], { img: true });
  assert.equal(lerFatura([c], CARTAO).linhas.length, 2);
  // Num PDF, nada é repetido
  const pdf = (p) => ({ ...p, img: false });
  assert.equal(lerFatura([pdf(a), pdf(b)], CARTAO).linhas.length, 6);
});

test('papel torto: a linha continua sendo uma linha', () => {
  const p = pagina(Array.from({ length: 20 }, (_, i) => [[0, '1' + (i % 9) + '/11'], [60, 'LOJA NUMERO ' + i], [700, i + 1 + ',00']]), { img: true });
  p.ps.forEach((x) => (x.y += x.x * Math.tan((0.8 * Math.PI) / 180)));
  const r = lerFatura([p], CARTAO);
  assert.equal(r.linhas.length, 20);
  assert.equal(somaLida(r.linhas), 210);
});

test('extrato da conta: o gasto fica positivo e o que entrou, negativo', () => {
  const comSinal = ler([[[0, '02/12 Aluguel João -900,00']], [[0, '05/12 Salário 3.000,00']], [[0, 'Saldo do dia 2.100,00']]], CONTA);
  assert.deepEqual(comSinal.linhas.map((l) => l.v), [900, -3000]);
  const comLetra = ler([[[0, '02/12 Aluguel João 900,00 D']], [[0, '05/12 Salário 3.000,00 C']]], CONTA);
  assert.deepEqual(comLetra.linhas.map((l) => l.v), [900, -3000]);
  const semSinal = ler([[[0, '02/12 Pix enviado Aluguel 900,00']], [[0, '05/12 Pix recebido Ana 50,00']], [[0, '06/12 Pagamento efetuado 80,00']]], CONTA);
  assert.deepEqual(semSinal.linhas.map((l) => l.v), [900, -50, 80]);
});

test('arquivo sem compras', () => {
  const r = ler([[[0, 'Contrato de abertura de conta']], [[0, 'Assinado em 12/11/2026']]]);
  assert.deepEqual([r.linhas.length, r.fora.length, r.totais.length], [0, 0, 0]);
  assert.equal(lerFatura([{ img: false, ps: [] }], CARTAO).linhas.length, 0);
});

test('data que a pessoa digita', () => {
  const d = (s, op = CARTAO) => dataDigitada(s, op);
  assert.deepEqual([d('5/12'), d('05/12'), d(' 5.12 '), d('28-11'), d('5/12/2025'), d('5/12/25')], ['2026-12-05', '2026-12-05', '2026-12-05', '2026-11-28', '2025-12-05', '2025-12-05']);
  assert.equal(d('28/12', { ...CARTAO, mes: '2027-01' }), '2026-12-28');
  assert.deepEqual([d(''), d('5'), d('31/02'), d('0/12'), d('5/13'), d('abc')], ['', '', '', '', '', '']);
});

test('o que foi lido vira lançamento, com a parcela separada do nome', () => {
  dados({ tx: [tx('var', 54.9, '2026-12-01', { m: '2026-12', d: 'Livraria Traça', pay: 'Roxinho', c: 'Lazer' })] });
  const { linhas } = ler([
    [[0, '14/11 Mercado Boa Safra 214,60']],
    [[0, '20/11 Bazar Estação 3/9 378,38']],
    [[0, '22/11 Estorno Mercado Boa Safra -14,60']],
    [[0, '01/12 Livraria Traça 54,90']],
  ]);
  const l = classificar(linhas.concat({ date: '', d: 'Cinema Lua', v: null, par: '', id: '' }), { pay: 'Roxinho', cartao: true, mesFatura: '2026-12', sinal: 1 });
  assert.deepEqual(l.map((p) => [p.d, p.k, p.v, p.par, p.marcado, p.aviso.startsWith('Já')]), [
    ['Mercado Boa Safra', 'var', 214.6, '', true, false],
    ['Bazar Estação', 'var', 378.38, '3/9', true, false],
    ['Estorno Mercado Boa Safra', 'est', 14.6, '', false, false],
    ['Livraria Traça', 'var', 54.9, '', false, true],
    ['Cinema Lua', 'var', null, '', true, false],
  ]);
  assert.equal(l[3].aviso, 'Já lançado em 01/12');
  // Uma só linha, que é um estorno, não faz o gasto virar entrada
  assert.equal(classificar([{ date: '2026-12-01', d: 'Estorno Loja', v: -5 }], { pay: 'Roxinho', cartao: true, mesFatura: '2026-12', sinal: 1 })[0].k, 'est');
});

test('corrigir o valor refaz o aviso de "Já lançado"', () => {
  dados({ tx: [tx('var', 378.38, '2026-11-20', { m: '2026-12', d: 'Bazar Estação', pay: 'Roxinho' })] });
  const [p] = classificar([{ date: '2026-11-20', d: 'Bazar Estação', v: 8.38, par: '' }], { pay: 'Roxinho', cartao: true, mesFatura: '2026-12', sinal: 1 });
  assert.deepEqual([p.marcado, p.aviso], [true, '']);
  reconferir(Object.assign(p, { v: 378.38 }));
  assert.deepEqual([p.marcado, p.aviso], [false, 'Já lançado em 20/11']);
  reconferir(Object.assign(p, { v: 78.38 }));
  assert.deepEqual([p.marcado, p.aviso], [true, '']);
});

test('reconhece o tipo do arquivo pelo conteúdo', () => {
  const b = (...x) => new Uint8Array(x.flatMap((y) => (typeof y === 'string' ? [...y].map((c) => c.charCodeAt(0)) : [y])));
  const casos = { pdf: b('%PDF-1.7'), imagem: b(0x89, 'PNG\r\n'), planilha: b('PK', 3, 4), 'foto-iphone': b(0, 0, 0, 24, 'ftypheic'), texto: b('Data;Valor') };
  for (const [tipo, bytes] of Object.entries(casos)) assert.equal(tipoDoArquivo(bytes), tipo);
  assert.equal(tipoDoArquivo(b(0xff, 0xd8, 0xff, 0xe0)), 'imagem');
  assert.equal(tipoDoArquivo(b('RIFF', 0, 0, 0, 0, 'WEBP')), 'imagem');
  assert.equal(tipoDoArquivo(b('BMW 01/12;10,00')), 'texto');
  assert.equal(tipoDoArquivo(b()), 'texto');
});

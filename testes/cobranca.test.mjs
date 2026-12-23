// Comanda de cobrança: o que vai escrito na imagem.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, hojeE, tx, voltarRelogio } from './ajuda.mjs';
import { aReceber } from '../src/lib/calc.js';
import { dadosDaComanda, mesesCurto, nomeDoArquivo, quebrar } from '../src/lib/comandaCobranca.js';

afterEach(voltarRelogio);
const limpo = (s) => s.replace(/\u00a0/g, ' ');

test('comanda de cobrança: junta itens iguais, mostra a parcela e soma o mesmo total da janela', () => {
  hojeE('2026-12-23');
  dados({
    me: { nome: 'Caio', pix: 'caio@exemplo.com' },
    tx: [
      tx('var', 88, '2026-12-12', { d: 'Bar', os: [{ w: 'Ana', v: 44 }] }),
      tx('fixo', 200, '2026-11-10', { d: 'Internet', os: [{ w: 'Ana', v: 50 }] }),
      tx('fixo', 200, '2026-12-10', { d: 'Internet', os: [{ w: 'Ana', v: 50 }] }),
      tx('var', 240, '2026-12-01', { d: 'Geladeira', par: '3/10', os: [{ w: 'Ana', v: 120 }] }),
    ],
  });
  const it = aReceber().Ana.it;
  const x = dadosDaComanda('Ana', it, ' Valeu! ');
  assert.deepEqual(x.linhas.map((l) => [l.n, l.q, limpo(l.v)]).sort(), [
    ['Bar', 'dez/2026', 'R$ 44,00'], ['Geladeira', 'dez/2026 · parcela 3 de 10', 'R$ 120,00'], ['Internet', 'nov e dez/2026', 'R$ 100,00'],
  ]);
  assert.deepEqual([x.data, limpo(x.total), x.pix, x.pixDe, x.recado], ['23/12/2026', 'R$ 264,00', 'caio@exemplo.com', 'Pix para Caio', 'Valeu!']);
  assert.ok(!JSON.stringify(x).includes('atrasad'));
  assert.equal(limpo(dadosDaComanda('Ana', it.slice(0, 1)).total), limpo(dadosDaComanda('Ana', it.slice(0, 1)).linhas[0].v));
});

test('comanda de cobrança: sem chave Pix, sem quadro', () => {
  hojeE('2026-12-23');
  dados({ tx: [tx('var', 80, '2026-12-12', { os: [{ w: 'Pedro', v: 40 }] })] });
  const x = dadosDaComanda('Pedro', aReceber().Pedro.it);
  assert.deepEqual([x.pix, x.pixDe, x.recado], ['', '', '']);
});

test('meses em poucas palavras', () => {
  assert.equal(mesesCurto(['2026-12']), 'dez/2026');
  assert.equal(mesesCurto(['2026-12', '2026-11']), 'nov e dez/2026');
  assert.equal(mesesCurto(['2026-09', '2026-10', '2026-11', '2026-12']), 'set a dez/2026');
  assert.equal(mesesCurto(['2026-11', '2026-12', '2027-01']), 'nov/26 a jan/27');
  assert.equal(mesesCurto(['2026-08', '2026-10', '2026-12']), 'ago, out e dez/2026');
});

test('texto comprido quebra em linhas, e palavra sem espaço é cortada', () => {
  const medir = (t) => t.length;
  assert.deepEqual(quebrar('Maria Eduarda Silva', 13, medir), ['Maria Eduarda', 'Silva']);
  assert.deepEqual(quebrar('abcdefghij kl', 4, medir), ['abcd', 'efgh', 'ij', 'kl'].slice(0, 2).concat(['ij', 'kl']));
  assert.deepEqual(quebrar('', 10, medir), ['']);
  assert.equal(nomeDoArquivo('José & Ana'), 'comanda-jose-ana.png');
  assert.equal(nomeDoArquivo('🙂'), 'comanda-cobranca.png');
});

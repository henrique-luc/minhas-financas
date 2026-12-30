// O que só o celular tem: os arquivos onde ele guarda os dados e qual deles vale ao abrir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { quandoSalvar, save } from '../src/lib/store.js';
import { dados, tx } from './ajuda.mjs';
import { contar, desembrulhar, embrulhar, escolher, lerCopia, lerNome, nomeDeAntes, nomeDoDia, nomeParaLevar, sobrando, temConteudo } from '../celular/src/arquivos.js';

const copia = (n) => JSON.stringify({ tx: Array.from({ length: n }, (_, i) => ({ id: 't' + i, d: 'Pão', v: 5 })) });
const arquivo = (n, quantos) => desembrulhar(embrulhar(n, copia(quantos)));
const quantos = (x) => x && lerCopia(x.texto).tx.length;

test('celular: um arquivo escrito volta igual, com o seu número', () => {
  assert.deepEqual(desembrulhar(embrulhar(7, copia(2))), { n: 7, texto: copia(2) });
});

test('celular: arquivo que não existe, vazio ou pela metade não serve', () => {
  const inteiro = embrulhar(7, copia(3));
  for (const c of [null, undefined, '', '7', '7\n', inteiro.slice(0, -5), 'abc\n' + copia(1), copia(1)]) assert.equal(desembrulhar(c), null, String(c));
});

test('celular: ao abrir vale a gravação mais nova que abre', () => {
  const local = (n, texto) => ({ n, texto });
  assert.equal(quantos(escolher(local(5, copia(5)), [arquivo(4, 4), arquivo(3, 3)])), 5);
  // o sistema apagou o localStorage: volta do arquivo mais novo
  assert.equal(quantos(escolher(local(0, null), [arquivo(4, 4), arquivo(5, 5)])), 5);
  // o localStorage ficou para trás, ou não abre
  assert.equal(quantos(escolher(local(2, copia(2)), [arquivo(4, 4), null])), 4);
  assert.equal(quantos(escolher(local(9, '{estrag'), [arquivo(4, 4), arquivo(3, 3)])), 4);
  // a bateria acabou no meio da última gravação: o outro arquivo está inteiro
  assert.equal(quantos(escolher(local(0, null), [desembrulhar(embrulhar(6, copia(6)).slice(0, -9)), arquivo(5, 5)])), 5);
  // no empate, fica o que já está no app; sem nada que preste, null
  const l = local(5, copia(5));
  assert.equal(escolher(l, [arquivo(5, 5)]), l);
  assert.equal(escolher(local(0, null), [null, null]), null);
});

test('celular: cada gravação vai para o arquivo, também quando o localStorage não aceita', () => {
  const foram = [];
  const original = localStorage.setItem;
  quandoSalvar((texto, gravou) => foram.push([JSON.parse(texto).tx.length, gravou]));
  try {
    dados({ tx: [tx({ d: 'Pão', v: 5 })] });
    foram.length = 0;
    save();
    localStorage.setItem = () => {
      throw Object.assign(new Error('cheio'), { name: 'QuotaExceededError' });
    };
    save();
  } finally {
    localStorage.setItem = original;
    quandoSalvar(null);
  }
  assert.deepEqual(foram, [[1, true], [1, false]]);
  // Por isso o localStorage fica com o número antigo, e ao abrir vale o arquivo
  assert.equal(quantos(escolher({ n: 8, texto: copia(8) }, [arquivo(9, 9), arquivo(7, 7)])), 9);
});

test('celular: só aceita uma cópia do Coffree, com alguma coisa dentro', () => {
  assert.equal(lerCopia('isto não é uma cópia'), null);
  assert.equal(lerCopia('[]'), null);
  assert.equal(lerCopia('{"tx":[null]}'), null);
  assert.equal(lerCopia('\uFEFF' + copia(1)).tx.length, 1); // o Bloco de Notas põe esta marca no começo
  assert.ok(!temConteudo(lerCopia('{"tx":[],"cats":["Lazer"]}')));
  assert.ok(temConteudo(lerCopia('{"tx":[],"assin":[{"id":"a"}]}')));
  assert.ok(!temConteudo(null));
});

test('celular: ficam as 14 cópias de dia e as 10 de antes de trocar mais novas', () => {
  const d = (i) => new Date(2026, 11, i, 9, 5, 7);
  const dias = Array.from({ length: 16 }, (_, i) => nomeDoDia(d(i + 1)));
  const antes = Array.from({ length: 11 }, (_, i) => nomeDeAntes(d(i + 1)));
  assert.deepEqual(sobrando([...antes, ...dias, 'estragado.txt']).sort(), ['antes-2026-12-01-09h05m07.json', 'dia-2026-12-01.json', 'dia-2026-12-02.json']);
  assert.deepEqual(sobrando([]), []);
});

test('celular: o nome da cópia diz o dia e a hora', () => {
  const d = new Date(2026, 0, 5, 8, 3, 9);
  assert.deepEqual(lerNome(nomeDoDia(d)), { nome: 'dia-2026-01-05.json', dt: '2026-01-05', hora: '', antes: false });
  assert.deepEqual(lerNome(nomeDeAntes(d)), { nome: 'antes-2026-01-05-08h03m09.json', dt: '2026-01-05', hora: '08h03', antes: true });
  assert.equal(nomeParaLevar(d), 'coffree-2026-01-05.json');
  assert.equal(lerNome('estragado.txt'), null);
});

test('celular: a conferência conta tudo o que veio, também das versões antigas', () => {
  const n = Object.fromEntries(contar({ tx: [1, 2], cards: [1], vales: [1], gasFixos: [1, 1], entFixas: [1], goals: [1], dividas: [], assin: [1] }));
  assert.deepEqual(n, { 'Lançamentos': 2, 'Cartões e vales': 2, 'Contas que se repetem': 3, Metas: 1, 'Dívidas': 0, Assinaturas: 1 });
  assert.ok(contar({}).every(([, q]) => q === 0));
});

test('celular: segue as regras do visual (letras, cores e nada de fora)', () => {
  const css = readFileSync(new URL('../celular/src/celular.css', import.meta.url), 'utf8');
  const soltas = [...css.matchAll(/font(?:-size)?:[^;}]*?(\d+px)[^;}]*/g)].map((m) => m[0]);
  assert.deepEqual(soltas, [], 'letras sempre pelas variáveis --t-*');
  assert.ok(!/accent-color/.test(css));
  const pasta = new URL('../celular/src/', import.meta.url);
  for (const nome of readdirSync(pasta)) assert.ok(!/https?:\/\/(?!localhost)/.test(readFileSync(new URL(nome, pasta), 'utf8')), nome + ' não pode buscar nada na internet');
});

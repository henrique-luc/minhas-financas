// O que protege os dados: desfazer a lixeira, dados estragados, falha ao salvar e cópias.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from '../src/lib/store.js';
import { apagarLancamento } from '../src/lib/lixeira.js';
import { excluirMeta } from '../src/lib/metas.js';
import copias from '../copias.js';
import { dados, tx } from './ajuda.mjs';

const { CHAVE } = store;
const pastas = [];
const pastaNova = () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'coffree-teste-'));
  pastas.push(p);
  return p;
};
after(() => pastas.forEach((p) => fs.rmSync(p, { recursive: true, force: true })));
const texto = (n, extra) => JSON.stringify({ tx: Array.from({ length: n }, (_, i) => ({ id: 'c' + i, v: 1 })), ...extra });
const gravar = (pasta, nome, conteudo, dia) => {
  const f = path.join(pasta, nome);
  fs.writeFileSync(f, conteudo);
  const d = new Date(2026, 11, dia, 12);
  fs.utimesSync(f, d, d);
};
let v = 0;
/** Abre o app do zero (módulo novo) com o que estiver no localStorage. */
const abrirApp = () => import('../src/lib/store.js?abertura=' + ++v);

beforeEach(() => localStorage.clear());

// --- Lixeira -------------------------------------------------------------

test('desfazer devolve o lançamento inteiro ao mesmo lugar', () => {
  const a = tx('var', 10, '2026-12-01');
  const b = tx('var', 20, '2026-12-02', { os: [{ w: 'Bia', v: 5 }], x: [3] });
  const c = tx('in', 30, '2026-12-03');
  const S = dados({ tx: [a, b, c] });
  const antes = JSON.stringify(S.tx);
  const desfazer = apagarLancamento(b.id);
  assert.deepEqual(S.tx.map((t) => t.id), [a.id, c.id]);
  assert.equal(desfazer(), true);
  assert.equal(JSON.stringify(S.tx), antes);
  assert.equal(desfazer(), false, 'a segunda vez não duplica');
  assert.equal(S.tx.length, 3);
  assert.equal(apagarLancamento('nao-existe'), null);
});

test('dois apagados voltam na ordem certa, do último para o primeiro', () => {
  const l = [1, 2, 3, 4].map((n) => tx('var', n, '2026-12-0' + n));
  const S = dados({ tx: l.slice() });
  const d1 = apagarLancamento(l[1].id);
  const d2 = apagarLancamento(l[2].id);
  d2();
  d1();
  assert.deepEqual(S.tx.map((t) => t.v), [1, 2, 3, 4]);
});

test('desfazer dinheiro tirado devolve a meta para Concluídas', () => {
  const t = tx('inv', -100, '2026-12-05', { meta: 'g1' });
  const S = dados({ tx: [t], goals: [{ id: 'g1', n: 'Viagem', t: 100, fim: '2026-12-05', dep: [] }] });
  const desfazer = apagarLancamento(t.id);
  assert.equal(S.goals[0].fim, undefined);
  desfazer();
  assert.equal(S.goals[0].fim, '2026-12-05');
  assert.equal(S.tx[0].meta, 'g1');
});

test('desfazer depois de excluir a meta volta sem meta; depois de restaurar backup, não volta', () => {
  const t = tx('inv', 100, '2026-12-05', { meta: 'g1' });
  const S = dados({ tx: [t], goals: [{ id: 'g1', n: 'Viagem', t: 500, dep: [] }] });
  const desfazer = apagarLancamento(t.id);
  excluirMeta(S.goals[0]);
  assert.equal(desfazer(), true);
  assert.equal('meta' in S.tx[0], false);

  const outra = apagarLancamento(t.id);
  dados({ tx: [] });
  assert.equal(outra(), false);
  assert.equal(store.S.tx.length, 0);
});

// --- Dados estragados ----------------------------------------------------

for (const [nome, ruim] of [
  ['texto cortado', '{"tx":[{"id":"a","v":10'],
  ['vazio', ''],
  ['"null"', 'null'],
  ['lançamentos fora do formato', '{"tx":"oi"}'],
  ['lançamento nulo', '{"tx":[null],"seeded":1,"seedV":3}'],
]) {
  test('dados estragados (' + nome + ') não são trocados por dados vazios', async () => {
    localStorage.setItem(CHAVE, ruim);
    const app = await abrirApp();
    assert.equal(app.recuperacao.motivo, 'estragado');
    app.commit(); // nem se algo tentar salvar
    assert.equal(localStorage.getItem(CHAVE), ruim);

    app.recuperar(JSON.parse(texto(3)));
    assert.equal(app.recuperacao, null);
    assert.equal(app.S.tx.length, 3);
    assert.equal(JSON.parse(localStorage.getItem(CHAVE)).tx.length, 3);
    assert.equal(localStorage.getItem(CHAVE + '_estragado') ?? '', ruim);
  });
}

test('cópia que não abre não tira o app da recuperação', async () => {
  localStorage.setItem(CHAVE, 'xx');
  const app = await abrirApp();
  assert.throws(() => app.recuperar({ tx: [null] }));
  assert.equal(app.recuperacao.motivo, 'estragado');
  assert.equal(localStorage.getItem(CHAVE), 'xx');
});

test('dados bons abrem normalmente; sem dados, só desconfia no programa instalado', async () => {
  localStorage.setItem(CHAVE, texto(2));
  const bom = await abrirApp();
  assert.equal(bom.recuperacao, null);
  assert.equal(bom.S.tx.length, 2);

  localStorage.clear();
  assert.equal((await abrirApp()).recuperacao, null);
  assert.notEqual(localStorage.getItem(CHAVE), null);

  localStorage.clear();
  globalThis.window = { coffree: { copiaBoa() {} } };
  try {
    const app = await abrirApp();
    assert.equal(app.recuperacao.motivo, 'vazio');
    assert.equal(localStorage.getItem(CHAVE), null);
    app.recuperar();
    assert.notEqual(localStorage.getItem(CHAVE), null);
  } finally {
    delete globalThis.window;
  }
});

// --- Falha ao salvar -----------------------------------------------------

test('falha ao salvar fica avisada até voltar a salvar', () => {
  const S = dados();
  const { setItem } = localStorage;
  localStorage.setItem = () => {
    throw new DOMException('cheio', 'QuotaExceededError');
  };
  try {
    S.tx.push(tx('var', 10, '2026-12-01'));
    store.commit();
    assert.deepEqual(store.falhaSalvar, { cheio: true });
    assert.equal(store.save(), false);
  } finally {
    localStorage.setItem = setItem;
  }
  assert.equal(store.save(), true);
  assert.equal(store.falhaSalvar, null);
  assert.equal(JSON.parse(localStorage.getItem(CHAVE)).tx.length, 1);
});

// --- Cópias em arquivo ---------------------------------------------------

test('a cópia automática nunca troca uma cópia boa por dados estragados', () => {
  const p = pastaNova();
  assert.equal(copias.gravarCopias(p, texto(5), new Date(2026, 11, 18)), true);
  assert.equal(copias.gravarCopias(p, '{"tx":[', new Date(2026, 11, 19)), false);
  copias.gravarCopias(p, '{"tx":[', new Date(2026, 11, 20)); // o mesmo texto não se repete
  assert.equal(fs.readFileSync(path.join(p, 'financas-ultimo.json'), 'utf8'), texto(5));
  const l = fs.readdirSync(p).sort();
  assert.equal(l.filter((n) => n.startsWith('financas-estragado-')).length, 1);
  assert.equal(l.includes('financas-2026-12-19.json'), false);
  assert.equal(l.some((n) => n.endsWith('.parcial')), false);
});

test('a primeira cópia do dia fica; só as 30 mais recentes; e antes de zerar guarda a anterior', () => {
  const p = pastaNova();
  for (let d = 1; d <= 31; d++) copias.gravarCopias(p, texto(d), new Date(2026, 9, d));
  copias.gravarCopias(p, texto(99), new Date(2026, 9, 31));
  const doDia = fs.readdirSync(p).filter((n) => /^financas-2026/.test(n));
  assert.equal(doDia.length, 30);
  assert.equal(doDia.includes('financas-2026-10-01.json'), false);
  assert.equal(fs.readFileSync(path.join(p, 'financas-2026-10-31.json'), 'utf8'), texto(31));

  copias.gravarCopias(p, texto(0), new Date(2026, 10, 1));
  assert.equal(fs.readFileSync(path.join(p, 'financas-antes-de-zerar-2026-11-01.json'), 'utf8'), texto(99));
});

test('a melhor cópia é a mais recente que abre e tem algo dentro', () => {
  const p = pastaNova();
  assert.equal(copias.melhorCopia(p), null);
  gravar(p, 'financas-ultimo.json', '{"tx":', 19);
  gravar(p, 'financas-2026-12-18.json', texto(0), 18);
  assert.equal(copias.melhorCopia(p).vazia, true);
  gravar(p, 'financas-2026-12-16.json', texto(6), 16);
  gravar(p, 'financas-antes-da-2.10.1-2026-12-17.json', texto(7), 17);
  gravar(p, 'financas-estragado-2026-12-19-10h00m00.json', texto(9), 19);
  const c = copias.melhorCopia(p);
  assert.equal(c.lancamentos, 7);
  assert.equal(new Date(c.quando).getDate(), 17);
});

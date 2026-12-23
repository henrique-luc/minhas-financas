// Ícones das categorias: o padrão, o escolhido pelo nome e o trocado à mão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dados } from './ajuda.mjs';
import { CATEGORIAS_INICIAIS, S } from '../src/lib/store.js';
import { definirIcone, iconeDe, iconePeloNome } from '../src/lib/categorias.js';
import { trocarCategoria } from '../src/lib/ajustes.js';

test('todas as categorias do app têm ícone próprio, e todo ícone tem desenho', () => {
  const l = CATEGORIAS_INICIAIS.map(iconePeloNome);
  assert.equal(new Set(l).size, CATEGORIAS_INICIAIS.length);
  assert.ok(!l.includes('etiqueta'));
  const jsx = readFileSync(new URL('../src/ui/IconeCategoria.jsx', import.meta.url), 'utf8');
  const desenhos = new Set([...jsx.matchAll(/^ {2}(\w+): \['/gm)].map((x) => x[1]));
  assert.equal(desenhos.size, 30);
  const js = readFileSync(new URL('../src/lib/categorias.js', import.meta.url), 'utf8');
  const usados = [...js.matchAll(/^ {2}(\w+): '/gm)].map((x) => x[1]).filter((x) => /^[a-z]/.test(x));
  assert.ok(usados.length >= 28);
  assert.deepEqual(usados.concat(l).filter((x) => !desenhos.has(x)), []);
});

test('categoria criada pela pessoa: o ícone sai do nome', () => {
  const casos = {
    Feira: 'mercado', Uber: 'carro', Dentista: 'saude', Cachorro: 'pata', 'Ração dos gatos': 'pata', 'Seguro do carro': 'escudo', 'Conserto do carro': 'chave',
    'Café': 'cafe', Bar: 'talher', Barbearia: 'tesoura', 'Aluguel do apê': 'casa', Viagens: 'mala', Filhos: 'bebe', IPTU: 'banco', 'Cartório': 'etiqueta', Mesada: 'etiqueta',
    Barco: 'etiqueta', Escolha: 'etiqueta', '': 'etiqueta', constructor: 'etiqueta',
  };
  Object.keys(casos).forEach((n) => assert.equal(iconePeloNome(n), casos[n], n));
});

test('ícone trocado à mão: guarda só o que mudou, e segue a categoria', () => {
  dados({ cats: ['Lazer', 'Mesada', 'Outros'] });
  definirIcone('Lazer', 'ingresso'); // o mesmo de sempre
  assert.equal(S.icones, undefined);
  definirIcone('Lazer', 'nota');
  assert.deepEqual([iconeDe('Lazer'), S.icones], ['nota', { Lazer: 'nota' }]);
  definirIcone('Lazer', 'ingresso');
  assert.deepEqual(S.icones, {});
  // Junta com outra: vale o ícone da outra
  definirIcone('Mesada', 'bebe');
  trocarCategoria('Mesada', 'Outros');
  assert.deepEqual([iconeDe('Outros'), S.icones], ['outros', {}]);
});

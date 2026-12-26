// A página de baixar no GitHub (.github/pagina) e as novidades que ela mostra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { NOVIDADES } from '../src/lib/novidades.js';
import { pagina } from '../.github/pagina/pagina.mjs';

const raiz = path.resolve(import.meta.dirname, '..');
const versao = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8')).version;
const arquivo = (name, mb = 100) => ({ name, size: mb * 1024 * 1024, browser_download_url: 'https://exemplo.test/' + name });
const EXE = arquivo('Coffree-Setup-9.9.9.exe', 113.9);
const APPLE = arquivo('coffree-9.9.9-arm64.dmg', 119.8);
const INTEL = arquivo('coffree-9.9.9-x64.dmg', 126.4);
// Tudo o que o publicador envia junto e não é para a pessoa baixar
const OUTROS = ['Coffree-Setup-9.9.9.exe.blockmap', 'coffree-9.9.9-arm64.dmg.blockmap', 'coffree-9.9.9-arm64.zip', 'coffree-9.9.9-x64.zip', 'latest.yml', 'latest-mac.yml'].map((n) => arquivo(n));
const links = (texto) => [...texto.matchAll(/href="([^"]+)"/g)].map((m) => m[1].split('/').pop());

test('a versão do package.json tem novidades escritas', () => {
  assert.ok(NOVIDADES.some((n) => n.v === versao), `Escreva as novidades da ${versao} em src/lib/novidades.js`);
});

test('novidades: da mais nova para a mais antiga, sem repetir, e só texto simples', () => {
  const ordem = (v) => v.split('.').reduce((s, n) => s * 1000 + Number(n), 0);
  NOVIDADES.forEach((n, i) => {
    assert.match(n.v, /^\d+\.\d+\.\d+$/);
    if (i) assert.ok(ordem(NOVIDADES[i - 1].v) > ordem(n.v), n.v);
    assert.ok(n.itens.length, n.v);
    for (const { t, d } of n.itens) {
      assert.ok(t && d.endsWith('.'), t);
      assert.doesNotMatch(t + d, /[<>*_`[\]|]/, t); // o app mostra este texto como está
    }
  });
});

test('três botões, cada um com o arquivo e o tamanho certos', () => {
  const t = pagina('9.9.9', [...OUTROS, INTEL, APPLE, EXE]);
  assert.deepEqual(links(t), [EXE.name, APPLE.name, INTEL.name]);
  assert.match(t, /\| 114 MB \| 120 MB \| 126 MB \|/);
  assert.match(t, /\| Windows 10 ou 11 \| macOS 13 ou mais novo \| macOS 13 ou mais novo \|/);
  assert.doesNotMatch(t, /ainda não saiu/);
});

test('sem o arquivo do Mac, o botão do Mac não aparece', () => {
  const t = pagina('9.9.9', [EXE, ...OUTROS]);
  assert.deepEqual(links(t), [EXE.name]);
  assert.match(t, /O instalador para Mac desta versão ainda não saiu\./);
  assert.match(pagina('9.9.9', [EXE, APPLE]), /O instalador para Mac com Intel desta versão ainda não saiu\./);
});

test('enquanto os instaladores não ficam prontos, a página avisa', () => {
  const t = pagina(versao);
  assert.deepEqual(links(t), []);
  assert.match(t, /ainda estão sendo preparados/);
  assert.match(t, new RegExp(`## Novidades da ${versao.replaceAll('.', '\\.')}`));
});

test('versão sem novidades escritas não mostra o título vazio', () => {
  assert.doesNotMatch(pagina('0.0.1', [EXE]), /Novidades/);
});

test('as imagens da página existem no repositório', () => {
  const imagens = [...pagina('9.9.9', [EXE]).matchAll(/\/main\/([\w./-]+\.png)/g)].map((m) => m[1]);
  assert.equal(new Set(imagens).size, 2);
  for (const i of imagens) assert.ok(existsSync(path.join(raiz, i)), i);
});

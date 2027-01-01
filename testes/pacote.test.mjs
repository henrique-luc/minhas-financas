// O instalador leva tudo o que o leitor de prints usa. No desenvolvimento os arquivos existem todos, e a falta
// de um só apareceria no programa instalado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const raiz = path.resolve(import.meta.dirname, '..');
const pacote = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8'));
const deFora = pacote.build.files.filter((f) => f.startsWith('!')).map((f) => f.slice(1));
const vai = (arquivo) => existsSync(arquivo) && !deFora.some((g) => path.matchesGlob(path.relative(raiz, arquivo).replaceAll('\\', '/'), g));

test('o reconhecedor de letras e o português vão no instalador', async () => {
  for (const f of ['main.js', 'preload.js', 'copias.js', 'avisos-agenda.js', 'leitor.js']) assert.ok(pacote.build.files.includes(f), f);
  for (const d of ['tesseract.js', '@tesseract.js-data/por']) assert.ok(pacote.dependencies[d], d + ' precisa estar em dependencies');

  // Qual variante a biblioteca abre depende dela: pergunta para o próprio código (o "true" é o que createWorker manda)
  const nucleo = path.dirname(require.resolve('tesseract.js-core/package.json'));
  await require('tesseract.js/src/worker-script/node/getCore.js')(true, null, { progress() {} });
  const aberto = Object.keys(require.cache).filter((f) => path.dirname(f) === nucleo && f.endsWith('.js'));
  assert.equal(aberto.length, 1);
  const variante = path.basename(aberto[0]);
  // Cada processador usa uma destas; as três precisam ir
  const base = variante.replace(/-(relaxedsimd|simd)/, '');
  for (const f of [base, base.replace('core', 'core-simd'), base.replace('core', 'core-relaxedsimd')]) {
    assert.ok(vai(path.join(nucleo, f)), f);
    assert.ok(vai(path.join(nucleo, f.replace(/\.js$/, '.wasm'))), f.replace(/\.js$/, '.wasm'));
  }
  assert.ok(vai(path.join(path.dirname(require.resolve('@tesseract.js-data/por/package.json')), '4.0.0_best_int/por.traineddata.gz')));
});

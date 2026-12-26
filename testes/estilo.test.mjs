// Regras do visual: sete tamanhos de letra, um caramelo por vez e contorno que aparece no escuro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('../src/', import.meta.url);
const css = readFileSync(new URL('estilos.css', raiz), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('letras: só os sete tamanhos das variáveis --t-*', () => {
  const tamanhos = [...css.matchAll(/--t-[a-z]+:(\d+)px/g)].map((x) => +x[1]);
  assert.deepEqual(tamanhos, [12, 14, 16, 20, 30, 40, 56]);
  const soltos = [...css.matchAll(/[{;]\s*(font-size|font):([^;}]*)/g)].filter(([, , v]) => /\d(px|rem|em)\b/.test(v.replace(/\/[\d.]+px/, '')));
  assert.deepEqual(soltos.map((x) => x[0]), []);
  const telas = readdirSync(raiz, { recursive: true }).filter((f) => f.endsWith('.jsx'));
  assert.ok(telas.length > 20);
  assert.deepEqual(telas.filter((f) => /fontSize: ?['"]?\d/.test(readFileSync(new URL(f.replaceAll('\\', '/'), raiz), 'utf8'))), []);
});

test('um caramelo por vez: o que está escolhido não usa caramelo', () => {
  const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel, r]) => /\.(on|atual)\b/.test(sel) && /background[^;]*--caramelo/.test(r));
  assert.deepEqual(regras.map((x) => x[1].trim()), []);
});

test('contorno visível nos dois temas (contraste mínimo de 3 para 1)', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const temas = [css.match(/:root\{([^}]*)\}/)[1], css.match(/:root\[data-tema="escuro"\]\{([^}]*)\}/)[1]];
  temas.forEach((t) => {
    const cor = (n) => t.match(new RegExp('--' + n + ':(#[0-9A-Fa-f]{6})'))[1];
    for (const f of ['fundo', 'superficie', 'leite']) {
      assert.ok(razao(cor('contorno'), cor(f)) >= 3, 'contorno x ' + f + ': ' + razao(cor('contorno'), cor(f)).toFixed(2));
      assert.ok(razao(cor('tinta-suave'), cor(f)) >= 4.5, 'texto suave x ' + f + ': ' + razao(cor('tinta-suave'), cor(f)).toFixed(2));
    }
  });
});

test('prioridade em "Quero comprar": texto legível em cada cor, nos dois temas', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const t of [css.match(/:root\{([^}]*)\}/)[1], css.match(/:root\[data-tema="escuro"\]\{([^}]*)\}/)[1]]) {
    const cor = (n) => t.match(new RegExp('--' + n + ':(#[0-9A-Fa-f]{6})'))[1];
    for (const [fundo, texto] of [['pri-alta', 'pri-alta-tx'], ['pri-media', 'tinta'], ['pri-baixa', 'tinta']]) {
      assert.ok(razao(cor(fundo), cor(texto)) >= 4.5, fundo + ': ' + razao(cor(fundo), cor(texto)).toFixed(2));
    }
  }
});

test('os títulos que ordenam as listas aparecem em qualquer largura', () => {
  // .row.th = cabeçalho das listas do Mês e das Assinaturas. Esconder uma parte dele pode; ele inteiro, não.
  const escondem = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , r]) => /display:none/.test(r)).flatMap((x) => x[1].split(','));
  assert.deepEqual(escondem.filter((sel) => /\.th[^ >]*$/.test(sel.trim()) && /\.row/.test(sel)), []);
  // E são botões, para funcionar também pelo teclado
  const lista = readFileSync(new URL('ui/ListaLancamentos.jsx', raiz), 'utf8');
  assert.match(lista, /<button type="button" className=\{'hs'/);
});

test('todas as páginas têm a mesma largura e as mesmas duas colunas', () => {
  const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, r]) => [sel.trim(), r]);
  const larguras = regras.filter(([sel, r]) => /^main\b/.test(sel) && /max-width/.test(r));
  assert.deepEqual(larguras.map(([sel]) => sel), ['main']);
  // Na janela larga, as grades de página usam --colunas (e não uma divisão própria)
  for (const g of ['.mes-grade', '.ano-duas', '.mt-grade', '.px-grade']) {
    assert.ok(regras.some(([sel, r]) => sel === g && r.includes('grid-template-columns:var(--colunas)')), g);
  }
});

test('caixinhas de marcar: uma regra só, com as cores do tema', () => {
  const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, r]) => [sel.trim(), r]);
  assert.ok(regras.some(([sel, r]) => sel === 'input:is([type=checkbox],[type=radio])' && r.includes('appearance:none') && r.includes('width:22px')));
  // Nenhuma tela inventa o próprio tamanho, e nada volta a usar a caixinha cinza do navegador
  assert.doesNotMatch(css, /accent-color/);
  assert.deepEqual(regras.filter(([sel, r]) => /\.chk|type=checkbox\]$/.test(sel) && /(^|;)(width|height):/.test(r)).map(([sel]) => sel), []);
  const telas = readdirSync(raiz, { recursive: true }).filter((f) => f.endsWith('.jsx'));
  assert.deepEqual(telas.filter((f) => /type="(checkbox|radio)"[^>]*style=/.test(readFileSync(new URL(f.replaceAll('\\', '/'), raiz), 'utf8'))), []);
});

test('campos de data e botões ao lado de campos têm a mesma altura dos outros (42px)', () => {
  assert.match(css, /input,select,textarea\{font:400 var\(--t-texto\)\/22px[^}]*min-height:42px/);
  assert.match(css, /input\[type=date\],input\[type=month\]\{padding-block:7px\}/);
  assert.match(css, /\.com-btn \.btn\{min-height:42px\}/);
});

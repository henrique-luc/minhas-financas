// Abre os arquivos que a pessoa escolheu, soltou ou colou em "Importar".
//
//   OFX e CSV: o texto já vem separado (src/lib/importar.js).
//   PDF: o texto está no arquivo, com a posição de cada pedaço. PDF escaneado é só imagem: lê como print.
//   Print: o reconhecimento de letras roda no programa, fora da janela (leitor.js).
//
// Nada sai do computador e nada fica guardado: as imagens só vivem enquanto a janela está aberta.

import { lerArquivo } from './importar.js';

/** Mais que isto numa vez só pesa demais na memória */
export const MAX_PAGINAS = 40;
/** O reconhecimento de letras erra menos com a imagem ampliada */
const AMPLIAR = 2;
const MAX_PONTOS = 24e6;
/** Folha escaneada: cerca de 360 pontos por polegada. Menos que isso, a barra das datas some ("21/11" vira "2111") */
const ESCALA_PDF = 5;

/**
 * O que impediu de ler. codigo: 'senha' | 'senha-errada' | 'programa' (só no programa instalado) | 'parou' |
 * 'texto' (mensagem pronta para a pessoa)
 */
export class ErroDeLeitura extends Error {
  constructor(codigo, mensagem = '') {
    super(mensagem || codigo);
    this.codigo = codigo;
  }
}

const comeca = (b, ...codigos) => codigos.every((c, i) => b[i] === c);
const letras = (b, de, ate) => String.fromCharCode(...b.subarray(de, ate));

/** Pelo conteúdo, não pelo nome: 'pdf', 'imagem', 'planilha', 'foto-iphone' ou 'texto' */
export function tipoDoArquivo(b) {
  if (letras(b, 0, 1024).includes('%PDF-')) return 'pdf';
  if (comeca(b, 0x89, 0x50, 0x4e, 0x47) || comeca(b, 0xff, 0xd8, 0xff) || letras(b, 0, 4) === 'GIF8' || (letras(b, 0, 4) === 'RIFF' && letras(b, 8, 12) === 'WEBP')) return 'imagem';
  if (letras(b, 0, 2) === 'BM' && b.length > 54 && b[14] === 40) return 'imagem';
  if (letras(b, 4, 8) === 'ftyp') return /avif|avis/.test(letras(b, 8, 12)) ? 'imagem' : 'foto-iphone';
  if (comeca(b, 0x50, 0x4b, 0x03, 0x04) || comeca(b, 0xd0, 0xcf, 0x11, 0xe0)) return 'planilha';
  return 'texto';
}

/** Imagem na tela -> página para src/lib/lerFatura.js. fonte: ImageBitmap ou canvas */
async function lerImagem(fonte, ampliar) {
  if (!window.coffree || !window.coffree.lerImagem) throw new ErroDeLeitura('programa');
  const { width: w, height: h } = fonte;
  const k = Math.min(ampliar, Math.max(1, Math.sqrt(MAX_PONTOS / (w * h))));
  const tela = new OffscreenCanvas(Math.round(w * k), Math.round(h * k));
  const g = tela.getContext('2d', { alpha: false });
  g.fillStyle = '#fff'; // imagem com fundo transparente
  g.fillRect(0, 0, tela.width, tela.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(fonte, 0, 0, tela.width, tela.height);
  const png = new Uint8Array(await (await tela.convertToBlob({ type: 'image/png' })).arrayBuffer());
  const palavras = await window.coffree.lerImagem(png);
  if (!palavras) return null;
  return { img: true, w, h, ps: palavras.map((p) => ({ t: p.t, x: p.x / k, y: p.y / k, w: p.w / k, h: p.h / k, c: p.c, py: p.py / k, ph: p.ph / k })), desenhar: async () => fonte };
}

const vezes = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/** Uma página do PDF, com o texto que está nela */
async function textoDaPagina(pagina) {
  const visao = pagina.getViewport({ scale: 1 });
  const { items } = await pagina.getTextContent();
  const ps = [];
  for (const i of items) {
    if (!i.str || !i.str.trim()) continue;
    const m = vezes(visao.transform, i.transform);
    if (Math.abs(m[1]) > 0.1 * Math.hypot(m[0], m[1])) continue; // texto de lado, na margem
    const h = Math.hypot(m[2], m[3]);
    if (h) ps.push({ t: i.str, x: m[4], y: m[5] - h, w: i.width, h });
  }
  return { img: false, w: visao.width, h: visao.height, ps, desenhar: () => desenharPagina(pagina, 2) };
}

async function desenharPagina(pagina, escala) {
  const viewport = pagina.getViewport({ scale: escala });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  // 'print' desenha de uma vez, sem esperar a tela a cada pedaço
  await pagina.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport, intent: 'print' }).promise;
  return canvas;
}

async function abrirPDF(bytes, senha) {
  const { getDocumentProxy } = await import('unpdf');
  try {
    // Uma cópia dos bytes: a biblioteca fica com eles, e podem ser precisos de novo se a senha estiver errada
    return await getDocumentProxy(bytes.slice(), senha ? { password: senha } : {});
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new ErroDeLeitura(e.code === 2 && senha ? 'senha-errada' : 'senha');
    throw new ErroDeLeitura('texto', 'Não consegui abrir esse PDF. Ele pode estar estragado. Baixe de novo no site do banco.');
  }
}

/**
 * arquivos: [{ nome, bytes }]
 * senha: do PDF, se a pessoa já digitou
 * contar(paginas): quantas compras aparecem nelas (para mostrar o andamento e saber se o texto do PDF serviu)
 * andar({ n, total, achei }): antes de ler cada imagem
 * parou(): a pessoa cancelou?
 *
 * -> { formato: 'OFX' | 'CSV', linhas } ou { formato: 'PDF' | 'print', paginas }
 */
export async function lerArquivos(arquivos, { ano, senha, contar, andar, parou }) {
  const tipos = arquivos.map((a) => tipoDoArquivo(a.bytes));
  if (tipos.includes('planilha')) throw new ErroDeLeitura('texto', 'Planilha do Excel não dá para ler. Abra e salve como CSV, ou use o PDF da fatura.');
  if (tipos.includes('foto-iphone')) throw new ErroDeLeitura('texto', 'Essa foto está no formato do iPhone (HEIC). Use um print da tela ou salve a foto como JPG.');
  if (tipos.includes('texto')) {
    if (arquivos.length > 1) throw new ErroDeLeitura('texto', 'Escolha um arquivo OFX ou CSV de cada vez.');
    return lerArquivo(arquivos[0].bytes, ano);
  }

  // Primeiro abre tudo, para saber quantas páginas são
  const fontes = [];
  for (let i = 0; i < arquivos.length; i++) {
    if (tipos[i] === 'pdf') {
      const pdf = await abrirPDF(arquivos[i].bytes, senha);
      for (let p = 1; p <= pdf.numPages && fontes.length <= MAX_PAGINAS; p++) fontes.push({ pdf, p });
    } else fontes.push({ img: arquivos[i] });
  }
  if (fontes.length > MAX_PAGINAS) throw new ErroDeLeitura('texto', 'São páginas demais para uma vez só. Escolha até ' + MAX_PAGINAS + '.');

  const paginas = [];
  for (const f of fontes) {
    if (f.img) {
      try {
        f.fonte = await createImageBitmap(new Blob([f.img.bytes]));
      } catch {
        throw new ErroDeLeitura('texto', 'Não consegui abrir a imagem ' + f.img.nome + '. Tire o print de novo.');
      }
      paginas.push(null);
    } else {
      f.pagina = await f.pdf.getPage(f.p);
      const t = await textoDaPagina(f.pagina);
      paginas.push(t.ps.reduce((n, p) => n + p.t.length, 0) > 20 ? t : null); // null = só imagem
    }
    if (parou()) throw new ErroDeLeitura('parou');
  }

  // PDF com letras que não formam texto (fonte sem os nomes das letras): lê como imagem
  if (tipos.every((t) => t === 'pdf') && paginas.some(Boolean) && !contar(paginas.filter(Boolean))) paginas.fill(null);

  const total = paginas.filter((p) => !p).length;
  let n = 0;
  for (let i = 0; i < fontes.length; i++) {
    if (paginas[i]) continue;
    const f = fontes[i];
    andar({ n: ++n, total, achei: contar(paginas.filter(Boolean)) });
    const pg = await lerImagem(f.fonte || (await desenharPagina(f.pagina, ESCALA_PDF)), f.fonte ? AMPLIAR : 1);
    if (parou()) throw new ErroDeLeitura('parou');
    if (!pg) throw new ErroDeLeitura('texto', 'Não consegui ler essa imagem. Tente de novo ou use o PDF da fatura.');
    paginas[i] = pg;
  }
  return { formato: tipos.every((t) => t === 'imagem') ? 'print' : 'PDF', paginas };
}

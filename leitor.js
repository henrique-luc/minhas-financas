// Reconhece as letras de um print ou de uma folha escaneada.
//
// Roda num processo separado (main.js, "ler-imagem"), para a janela não travar enquanto lê.
// O reconhecimento é o Tesseract, com o português guardado dentro do programa: nada é baixado
// e nenhuma imagem sai do computador.
const path = require("path");
const net = require("net");

// Garantia: mesmo que uma biblioteca tente, este processo não abre conexão com a internet.
net.Socket.prototype.connect = function () {
  throw new Error("O leitor não acessa a internet.");
};

const { createWorker } = require("tesseract.js");

const IDIOMA = path.join(path.dirname(require.resolve("@tesseract.js-data/por/package.json")), "4.0.0_best_int");
let pronto = null;

/**
 * PNG -> [{ t, x, y, w, h, c, py, ph }]: cada palavra, onde ela está e a certeza, de 0 a 100.
 * y e h são os da linha inteira (as palavras de uma linha ficam na mesma altura); py e ph, os da palavra.
 */
async function ler(png) {
  if (!pronto) pronto = createWorker("por", 1, { langPath: IDIOMA, cacheMethod: "none", gzip: true });
  const { data } = await (await pronto).recognize(Buffer.from(png), {}, { blocks: true });
  const palavras = [];
  for (const bloco of data.blocks || [])
    for (const paragrafo of bloco.paragraphs)
      for (const linha of paragrafo.lines)
        for (const p of linha.words)
          palavras.push({ t: p.text, x: p.bbox.x0, y: linha.bbox.y0, w: p.bbox.x1 - p.bbox.x0, h: linha.bbox.y1 - linha.bbox.y0, c: p.confidence, py: p.bbox.y0, ph: p.bbox.y1 - p.bbox.y0 });
  return palavras;
}

process.parentPort.on("message", async ({ data: { id, png } }) => {
  try {
    process.parentPort.postMessage({ id, palavras: await ler(png) });
  } catch (erro) {
    pronto = null;
    process.parentPort.postMessage({ id, erro: String((erro && erro.message) || erro) });
  }
});

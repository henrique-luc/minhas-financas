// A comanda de cobrança: uma imagem PNG com o que a pessoa deve, para mandar na conversa.
// Desenhada num canvas, sem depender de nada de fora. É sempre clara, mesmo com o app no
// tema escuro, e não diz "atrasado": é um lembrete, não uma bronca.

import { S } from './store.js';
import { mesesTxt, porNome } from './calc.js';
import { R, addM, hoje, sum } from './util.js';

export const LARGURA = 1080;
const EM = 41; // a letra comum; todas as medidas abaixo são múltiplos dela
const TINTA = '#2A1A12';
const SUAVE = '#6B574B';
const LEITE = '#F6E7D3';
const PONTILHADO = '#E6D6C4';
const TITULO = 'Fredoka, "Trebuchet MS", sans-serif';
const TEXTO = 'Inter, "Segoe UI", sans-serif';

/** "nov e dez/2026"; três ou mais meses seguidos viram "set a dez/2026" */
export function mesesCurto(ms) {
  const l = [...new Set(ms)].sort();
  const seguidos = l.length > 2 && l.every((m, i) => !i || m === addM(l[i - 1], 1));
  return seguidos ? mesesTxt([l[0], l[l.length - 1]]).replace(' e ', ' a ') : mesesTxt(l);
}

/** O texto de cada linha da imagem. itens = os escolhidos de aReceber()[w].it */
export function dadosDaComanda(w, itens, recado = '') {
  const [a, m, d] = hoje().split('-');
  const me = S.me || {};
  return {
    nome: w,
    data: d + '/' + m + '/' + a,
    linhas: porNome(itens).map((g) => {
      const ps = itens.filter((x) => x.n === g.n && !x.as === !g.as && x.par).map((x) => x.par.split('/'));
      const mesma = ps.length && ps.every((p) => p[1] === ps[0][1]);
      const n = ps.map((p) => +p[0]).sort((x, y) => x - y);
      const par = !mesma ? '' : n.length === 1 ? ' · parcela ' + n[0] + ' de ' + ps[0][1] : ' · parcelas ' + n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] + ' de ' + ps[0][1];
      return { n: g.n, q: mesesCurto(g.meses) + par, v: R(g.v) };
    }),
    total: R(sum(itens)),
    pix: me.pix || '',
    pixDe: me.pix && me.nome ? 'Pix para ' + me.nome : me.pix ? 'Pix' : '',
    recado: recado.trim(),
  };
}

/** Quebra o texto em linhas que caibam na largura (palavra comprida demais é cortada no meio) */
export function quebrar(texto, largura, medir) {
  const linhas = [];
  let atual = '';
  const cortar = (p) => {
    while (medir(p) > largura && p.length > 1) {
      let i = p.length - 1;
      while (i > 1 && medir(p.slice(0, i)) > largura) i--;
      linhas.push(p.slice(0, i));
      p = p.slice(i);
    }
    return p;
  };
  String(texto).split(/\s+/).filter(Boolean).forEach((p) => {
    const junto = atual ? atual + ' ' + p : p;
    if (medir(junto) <= largura) {
      atual = junto;
      return;
    }
    if (atual) linhas.push(atual);
    atual = cortar(p);
  });
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [''];
}

/** Espera as letras do app carregarem: antes disso o canvas usaria uma letra qualquer */
export function letrasProntas() {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return Promise.all(['700 40px Fredoka', '600 40px Inter', '700 40px Inter', '400 40px Inter'].map((f) => document.fonts.load(f, 'Comanda ç R$'))).catch(() => {});
}

/** Desenha a comanda no canvas (que fica com 1080 de largura e a altura que precisar) */
export function desenharComanda(canvas, dados) {
  const ctx = canvas.getContext('2d');
  const fora = 1.9 * EM; // margem em volta do papel
  const dentro = 1.5 * EM; // e entre a borda do papel e o texto
  const x0 = fora + dentro;
  const x1 = LARGURA - fora - dentro;
  const larg = x1 - x0;
  const borda = 7;
  const passos = []; // o que desenhar, depois de saber a altura
  const letra = (peso, tam, familia) => peso + ' ' + (tam * EM).toFixed(1) + 'px ' + familia;
  const medir = (fonte) => (t) => {
    ctx.font = fonte;
    return ctx.measureText(t).width;
  };
  const texto = (t, x, y, fonte, cor = TINTA, lado = 'left') =>
    passos.push(() => {
      ctx.font = fonte;
      ctx.fillStyle = cor;
      ctx.textAlign = lado;
      ctx.fillText(t, x, y);
    });
  const vaos = Math.round((larg + 11) / 25) - 1; // o pontilhado começa e termina num traço inteiro
  const pontilhado = [14, (larg - 14 * (vaos + 1)) / vaos];
  const risco = (y, cor, grossura, tracos) =>
    passos.push(() => {
      ctx.strokeStyle = cor;
      ctx.lineWidth = grossura;
      ctx.setLineDash(tracos || []);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      ctx.setLineDash([]);
    });

  // Cabeçalho: "Comanda", a data e o nome
  let y = fora + 1.3 * EM;
  const fCab = letra(600, 0.88, TEXTO);
  texto('Comanda', x0, y + 0.88 * EM, fCab, SUAVE);
  texto(dados.data, x1, y + 0.88 * EM, fCab, SUAVE, 'right');
  y += 1.35 * EM;
  const fNome = letra(700, 2.3, TITULO);
  quebrar(dados.nome, larg, medir(fNome)).forEach((l) => {
    texto(l, x0, y + 2.1 * EM, fNome);
    y += 2.65 * EM;
  });
  y += 0.55 * EM;

  // O que a pessoa deve
  const fItem = letra(600, 1, TEXTO);
  const fValor = letra(700, 1, TEXTO);
  const fSub = letra(400, 0.85, TEXTO);
  dados.linhas.forEach((it) => {
    risco(y, PONTILHADO, 5.5, pontilhado);
    y += 0.6 * EM;
    const cabe = larg - medir(fValor)(it.v) - EM;
    texto(it.v, x1, y + 1.05 * EM, fValor, TINTA, 'right');
    quebrar(it.n, cabe, medir(fItem)).forEach((l) => {
      texto(l, x0, y + 1.05 * EM, fItem);
      y += 1.4 * EM;
    });
    quebrar(it.q, cabe, medir(fSub)).forEach((l) => {
      texto(l, x0, y + 0.9 * EM, fSub, SUAVE);
      y += 1.2 * EM;
    });
    y += 0.6 * EM;
  });

  // Total
  risco(y, TINTA, borda);
  y += 0.6 * EM;
  texto('Total', x0, y + 1.7 * EM, fItem);
  texto(dados.total, x1, y + 2.05 * EM, fNome, TINTA, 'right');
  y += 3.2 * EM;

  // Pix
  if (dados.pix) {
    const topo = y;
    const fPix = letra(600, 1.15, TEXTO);
    y += 0.55 * EM;
    quebrar(dados.pixDe, larg - 1.8 * EM, medir(fSub)).forEach((l) => {
      texto(l, x0 + 0.9 * EM, y + 0.9 * EM, fSub, SUAVE);
      y += 1.2 * EM;
    });
    quebrar(dados.pix, larg - 1.8 * EM, medir(fPix)).forEach((l) => {
      texto(l, x0 + 0.9 * EM, y + 1.2 * EM, fPix);
      y += 1.6 * EM;
    });
    y += 0.55 * EM;
    const alt = y - topo;
    passos.unshift(() => {
      ctx.beginPath();
      ctx.roundRect(x0, topo, larg, alt, 0.9 * EM);
      ctx.fillStyle = LEITE;
      ctx.fill();
      ctx.strokeStyle = TINTA;
      ctx.lineWidth = borda;
      ctx.stroke();
    });
  }

  // Recado
  if (dados.recado) {
    y += 0.8 * EM;
    quebrar(dados.recado, larg, medir(fItem)).forEach((l) => {
      texto(l, LARGURA / 2, y + 1.05 * EM, letra(400, 1, TEXTO), TINTA, 'center');
      y += 1.4 * EM;
    });
  }
  y += 0.9 * EM;

  // O papel: cantos redondos em cima e a borda rasgada embaixo
  const fim = y;
  const dentes = 13;
  const papel = () => {
    const [a, b, r, p] = [fora, LARGURA - fora, 1.2 * EM, (LARGURA - 2 * fora) / dentes];
    ctx.beginPath();
    ctx.moveTo(a, fim);
    ctx.lineTo(a, fora + r);
    ctx.arcTo(a, fora, a + r, fora, r);
    ctx.lineTo(b - r, fora);
    ctx.arcTo(b, fora, b, fora + r, r);
    ctx.lineTo(b, fim);
    for (let i = 0; i < dentes; i++) {
      ctx.lineTo(b - p * (i + 0.5), fim + 0.75 * EM);
      ctx.lineTo(b - p * (i + 1), fim);
    }
    ctx.closePath();
  };
  y += 0.75 * EM + 1.35 * EM;
  const marca = y;
  canvas.width = LARGURA;
  canvas.height = Math.round(y + 1.5 * EM + 1.2 * EM);

  // Agora sim, na altura certa (mudar o tamanho limpa o canvas)
  ctx.fillStyle = LEITE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(0.35 * EM, 0.35 * EM);
  papel();
  ctx.fillStyle = TINTA;
  ctx.fill();
  ctx.lineWidth = borda;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  ctx.restore();
  papel();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = borda;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  passos.forEach((f) => f());

  // Assinatura do app: o grão e o nome
  const fMarca = letra(700, 1.1, TITULO);
  const larguraNome = medir(fMarca)('coffree');
  const lado = 1.5 * EM;
  const x = (LARGURA - larguraNome - lado - 0.4 * EM) / 2;
  ctx.save();
  ctx.translate(x + lado / 2, marca + lado / 2);
  ctx.scale(lado / 104, lado / 104);
  ctx.rotate(Math.PI / 6);
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F2A541';
  ctx.fill();
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-5, -30, 10, 60, 5);
  ctx.fillStyle = TINTA;
  ctx.fill();
  ctx.restore();
  texto('coffree', x + lado + 0.4 * EM, marca + 1.12 * EM, fMarca);
  passos[passos.length - 1]();
}

/** Canvas -> PNG (Blob) */
export const emPng = (canvas) => new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('imagem vazia'))), 'image/png'));

/** "Ana Paula" -> "comanda-ana-paula.png" */
export const nomeDoArquivo = (w) => 'comanda-' + (String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cobranca') + '.png';

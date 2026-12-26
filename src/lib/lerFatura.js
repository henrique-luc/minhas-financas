// Transforma o texto de uma fatura ou de um extrato (PDF ou print) em lançamentos.
//
// Quem lê o arquivo é src/lib/lerArquivos.js. Aqui chegam só pedaços de texto com posição:
//   paginas = [{ img, ps: [{ t, x, y, w, h, c }] }]
//     img = veio de uma imagem; c = certeza da leitura, de 0 a 100 (só em imagem)
//
// lerFatura(paginas, { cartao, mes, hoje }) -> { linhas, fora, totais, venc, repetidas }
//   linhas = [{ date, d, v, par, id, duv, onde }]
//     v > 0 é gasto e v < 0 é dinheiro que voltou ou entrou; null = não deu para ler
//     duv = o que conferir: 'data' e/ou 'valor'
//     onde = { pag, ps } (os pedaços da linha, para mostrar o recorte do print)
//   fora   = linhas com valor que não parecem compra: [{ date, d, v, motivo, onde }]
//   totais = totais da fatura escritos no arquivo, do mais provável para o menos: [{ v, d, pag }]
//   venc   = 'AAAA-MM' em que a fatura vence, se o arquivo diz
//   repetidas = quantas compras apareciam em dois prints

import { norm } from './util.js';

/** Abaixo disto, a pessoa confere. Nas amostras, os valores certos quase sempre passam de 80. */
export const CERTEZA = 80;

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES = '(jan(?:eiro)?|fev(?:ereiro)?|mar(?:[cç]o)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)(?![a-zà-ú])';
const DIA_SEMANA = '(?:(?:seg|ter|qua|qui|sex|s[aá]b|dom)[a-zç]*(?:-feira)?[.,]?\\s+)?';
// O reconhecimento de letras troca zero por "o"
const DATA = '(?:([\\doO]{1,2})\\s?/\\s?([\\doO]{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])|([\\doO]{1,2})(?:\\s|/|\\sde\\s)?' + MES + '\\.?(?:(?:\\sde\\s|\\s|/)(\\d{4}))?|(hoje|ontem)\\b)';
const DATA_NO_COMECO = new RegExp('^[^\\p{L}\\d]{0,3}' + DIA_SEMANA + DATA, 'iu');
const DATA_NO_FIM = new RegExp('(?:^|\\s)' + DATA + '\\s*$', 'iu');
const DATA_SOLTA = new RegExp('(?<![\\d/])' + DATA, 'giu');

const VALOR = /([-−–+]\s?)?(R\s?\$\s?)?([-−–]\s?)?(\d{1,3}(?:\.?\d{3})*,\d{2})(?!\d|\s?%)([-−](?=\s|$)|\s?(?:CR|DB|C|D)(?=\s|$))?/g;
// Só em imagem: a vírgula às vezes sai como ponto
const VALOR_COM_PONTO = /([-−–+]\s?)?(R\s?\$\s?)([-−–]\s?)?(\d{1,3}(?:\.\d{3})*\.\d{2})(?!\d|\s?%)()/g;

const FUTURAS = /proximas? faturas?|parcelas? (a vencer|futuras?)|lancamentos? futuros?|proximos (lancamentos|vencimentos)/;
const SECAO = /^(lancamentos|transacoes|compras|despesas|historico|detalhamento|movimenta)/;
const RESUMO = /^(sub)?total\b|^fatura\b|\b(limites?|saldo|vencimento|vence em|(valor|pagamento) minimo|valor (total )?(da|desta) fatura|valor a pagar|encargos|juros|multa|rotativo|cet|credito disponivel|disponivel para)\b/;
const PAGOU = /^(pagamento|pagto|pgto|pag\b).*(recebid|efetuad|fatura|cartao|automatic|obrigad)|^pagamento( em)?( \d.*)?$/;
const CONVERSAO = /\b(conversao|cotacao|dolar|usd|us\$|taxa de cambio)\b/;
const TOTAL = [
  [3, /total (da |desta |da sua |de sua )?fatura|total a pagar|valor (total )?(da|desta) fatura|valor a pagar/],
  [2, /fatura (atual|fechada|aberta)|^fatura\b|no valor de/],
  [1, /total (dos |de )?(lancamentos|compras|gastos)/],
];
const NAO_E_TOTAL = /anterior|proxim|minim|parcel|limite/;
const ENTROU = /recebid|deposito|rendimento|salario|estorno|devolu|reembolso/;

const temLetras = (s) => /\p{L}{2}/u.test(s);
const doisZeros = (n) => String(n).padStart(2, '0');

/* ---------------- Do texto solto às linhas ---------------- */

/** Pedaços na mesma altura formam uma linha. */
function porAltura(ps) {
  const linhas = [];
  for (const p of ps.slice().sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const meio = p.y + p.h / 2;
    const l = linhas[linhas.length - 1];
    if (l && Math.abs(meio - l.meio) < Math.max(p.h, l.h) * 0.45) {
      l.ps.push(p);
      l.meio += (meio - l.meio) / l.ps.length;
      l.h = Math.max(l.h, p.h);
    } else linhas.push({ meio, h: p.h, ps: [p] });
  }
  return linhas;
}

/** Papel escaneado sai um pouco torto: usa a inclinação que junta o texto no menor número de linhas. */
function endireitar(ps) {
  let melhor = null;
  for (let grau = -12; grau <= 12; grau++) {
    const k = Math.tan(((grau / 10) * Math.PI) / 180);
    const retos = ps.map((p) => ({ ...p, y: p.y - k * (p.x + p.w / 2), orig: p }));
    const nota = porAltura(retos).length + Math.abs(grau) / 100;
    if (!melhor || nota < melhor.nota) melhor = { nota, retos };
  }
  return melhor.retos;
}

/** Junta os pedaços num texto só, lembrando de onde veio cada letra. Alguns PDFs trazem letra por letra. */
function comTexto(ps) {
  const l = ps.slice().sort((a, b) => a.x - b.x);
  let txt = '';
  const partes = [];
  l.forEach((p, i) => {
    const t = p.t.slice(0, 400).replace(/\s+/g, ' ').trim();
    const ant = l[i - 1];
    if (ant && p.x - (ant.x + ant.w) > 0.18 * Math.min(p.h, ant.h)) txt += ' ';
    partes.push({ p, de: txt.length, ate: txt.length + t.length });
    txt += t;
  });
  return { txt, partes };
}

/** Em imagem, "R$" às vezes é lido como "RS". Só vale encostado no valor: longe dele, pode ser o estado. */
function cifrao(ps) {
  const l = ps.slice().sort((a, b) => a.x - b.x);
  return l.map((p, i) => {
    const d = l[i + 1];
    const separado = /^R[S5s]$/.test(p.t) && d && /^\d[\d.,]*$/.test(d.t) && d.x - (p.x + p.w) < p.h * 0.8;
    return separado || /^R[S5s]\d[\d.]*,\d{2}$/.test(p.t) ? { ...p, t: 'R$' + p.t.slice(2) } : p;
  });
}

function linhasDaPagina({ ps, img }) {
  let l = ps.filter((p) => p.t && p.t.trim() && p.h > 0);
  if (img && l.length > 1) l = endireitar(l);
  return porAltura(l).map((x) => ({ meio: x.meio, h: x.h, ...comTexto(img ? cifrao(x.ps) : x.ps) }));
}

/** Tira do fim do nome um valor que não deu para ler ("Loja R$ 2.532 77") */
const semValorNoFim = (s) => (/R\$/.test(s) ? s.replace(/\s*R\$.*$/, '') : s.replace(/\s*[\d.,/]+\s*$/, ''));

const dentro = (partes, de, ate) => partes.filter((q) => q.de < ate && q.ate > de).map((q) => q.p);
const menorCerteza = (ps) => Math.min(100, ...ps.map((p) => (p.c === undefined ? 100 : p.c)));

/* ---------------- Datas e valores ---------------- */

/** Resultado de uma das expressões de data -> { dia, mes, ano } (ou { rel: 0 | 1 } para hoje e ontem) */
function lerData(m) {
  if (!m) return null;
  if (m[7]) return { rel: /hoje/i.test(m[7]) ? 0 : 1 };
  const n = (s) => +s.replace(/o/gi, '0');
  const dia = n(m[1] || m[4]);
  const mes = m[1] ? n(m[2]) : MESES.indexOf(norm(m[5]).slice(0, 3)) + 1;
  let ano = +(m[3] || m[6] || 0);
  if (ano && ano < 100) ano += 2000;
  return dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 ? { dia, mes, ano } : null;
}

/** Sem o ano escrito, usa o que faz sentido: numa fatura, a compra nunca é de depois do mês em que ela vence. */
function dataCompleta(d, { cartao, mes, hoje }) {
  if (!d) return '';
  if (d.rel !== undefined) {
    const x = new Date(hoje + 'T12:00:00');
    x.setDate(x.getDate() - d.rel);
    return x.getFullYear() + '-' + doisZeros(x.getMonth() + 1) + '-' + doisZeros(x.getDate());
  }
  let ano = d.ano;
  if (!ano) {
    const [a, m] = mes.split('-').map(Number);
    ano = cartao ? (d.mes > m ? a - 1 : a) : d.mes - m > 6 ? a - 1 : d.mes - m < -6 ? a + 1 : a;
  }
  if (d.dia > new Date(ano, d.mes, 0).getDate()) return '';
  return ano + '-' + doisZeros(d.mes) + '-' + doisZeros(d.dia);
}

/** O que a pessoa digitou ("5/12" ou "05/12/2026") -> "AAAA-MM-DD", ou '' se essa data não existe */
export function dataDigitada(s, op) {
  const m = /^\s*(\d{1,2})\s*[/.\- ]\s*(\d{1,2})(?:\s*[/.\- ]\s*(\d{4}|\d{2}))?\s*$/.exec(s || '');
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1) return '';
  return dataCompleta({ dia: +m[1], mes: +m[2], ano: m[3] ? (+m[3] < 100 ? 2000 : 0) + +m[3] : 0 }, op);
}

/** Todos os valores escritos num texto: [{ v, de, ate, letra, duv }] */
function valoresDe({ txt, partes }, img) {
  const achados = [];
  const procurar = (re, ponto) => {
    for (const m of txt.matchAll(re)) {
      let de = m.index;
      const ate = de + m[0].length;
      if (achados.some((a) => a.de < ate && a.ate > de)) continue;
      const iNum = de + (m[1] || '').length + (m[2] || '').length + (m[3] || '').length;
      let negativo = !!m[3];
      if (m[1]) {
        // O traço de uma coluna vazia ("-") fica longe do valor; o de menos, encostado
        const antes = dentro(partes, de, de + 1)[0];
        const depois = dentro(partes, de + m[1].length, de + m[1].length + 1)[0];
        const longe = antes && depois && antes !== depois && depois.x - (antes.x + antes.w) > Math.max(antes.h, depois.h) * 0.8;
        if (longe) de += m[1].length;
        else negativo = negativo || /[-−–]/.test(m[1]);
      }
      const fim = (m[5] || '').trim().toUpperCase();
      if (/^[-−]$/.test(fim)) negativo = true;
      const n = ponto ? +m[4].replace(/\.(?=\d{3})/g, '') : +m[4].replace(/\./g, '').replace(',', '.');
      // "37/8,38": tem número grudado antes, então falta um pedaço
      const cortado = /[\d/.,]/.test(txt[iNum - 1] || '') && !m[2];
      if (cortado) while (de > 0 && txt[de - 1] !== ' ') de--;
      const certeza = img ? menorCerteza(dentro(partes, iNum, iNum + m[4].length)) : 100;
      achados.push({ v: negativo ? -n : n, de, ate, letra: /^[CD]/.test(fim) ? fim[0] : '', duv: cortado || !!ponto || certeza < CERTEZA });
    }
  };
  procurar(VALOR, false);
  if (img) procurar(VALOR_COM_PONTO, true);
  return achados.sort((a, b) => a.de - b.de);
}

/* ---------------- Nome da loja e parcela ---------------- */

const parcelaValida = (a, b) => +a >= 1 && +b >= 2 && +a <= +b;

/** "•••• 1234 Loja - Parcela 2/3" -> { d: 'Loja', par: '2/3' } */
function nomeEParcela(s) {
  let par = '';
  const tirar = (t, a, b) => {
    if (par || !parcelaValida(a, b)) return t;
    par = +a + '/' + +b;
    return ' ';
  };
  const d = s
    .replace(/[•*·.]{2,}\s?\d{4}(?!\d)/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
    .replace(/\(?\s*(?:[-–·]\s*)?parc(?:ela|\.)?\s*(\d{1,2})\s?(?:\/|de)\s?(\d{1,2})(?!\d)\s*\)?/gi, tirar)
    .replace(/\(?(?<!\d)(\d{1,2})\s?(?:\/|de)\s?(\d{1,2})(?!\d)\)?\s*[-–·_]*\s*$/, tirar)
    .replace(/(?<![\d/])(\d{2})\/(\d{2})(?![\d/])/, tirar)
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d]+|[\s\-–—·•|:;>»_(]+$/gu, '')
    .slice(0, 120);
  return { d, par };
}

/** Em print, o desenho ao lado do nome às vezes vira uma ou duas letras soltas: tira as que a leitura não garante. */
function semDesenho(partes, img) {
  let l = partes;
  while (img && l.length > 1 && (!/[\p{L}\d]/u.test(l[0].p.t) || (l[0].p.t.trim().length <= 2 && l[0].p.c !== undefined && l[0].p.c < 60))) l = l.slice(1);
  return l;
}

/* ---------------- Uma página ---------------- */

/** Onde começam as colunas da página: os lugares em que várias linhas começam com uma data. */
function colunasDe(linhas, img) {
  const xs = [];
  for (const l of linhas) {
    let de = 0;
    for (const v of [...valoresDe(l, img), null]) {
      const resto = l.txt.slice(de, v ? v.de : undefined);
      const m = DATA_NO_COMECO.exec(resto.trimStart());
      const p = m && lerData(m) && dentro(l.partes, de + resto.length - resto.trimStart().length, l.txt.length)[0];
      if (p) xs.push({ x: p.x, h: l.h });
      if (!v) break;
      de = v.ate;
    }
  }
  const grupos = [];
  for (const { x, h } of xs.sort((a, b) => a.x - b.x)) {
    const g = grupos[grupos.length - 1];
    if (g && x - g.x < h * 2) g.n++;
    else grupos.push({ x, n: 1, h });
  }
  return grupos.filter((g) => g.n >= 3);
}

/** Divide as linhas em trechos: { nome, data, v... }. Uma linha pode ter um trecho em cada coluna. */
function trechosDe(pagina) {
  const linhas = linhasDaPagina(pagina);
  const colunas = colunasDe(linhas, pagina.img);
  const coluna = (x, h) => Math.max(0, colunas.findLastIndex((c) => c.x <= x + h * 2));
  const out = [];
  const guardar = (l, de, ate, valor) => {
    // A coluna da direita pode começar no meio do trecho, depois de um texto sem valor da coluna da esquerda
    for (const m of l.txt.slice(de, ate).matchAll(DATA_SOLTA)) {
      const p = m.index > 0 && lerData(m) && dentro(l.partes, de + m.index, de + m.index + 1)[0];
      if (!p || !colunas.some((c, i) => i && Math.abs(c.x - p.x) < l.h)) continue;
      guardar(l, de, de + m.index, null);
      de += m.index;
      break;
    }
    let partes = l.partes.filter((q) => q.de < ate && q.ate > de);
    if (!partes.length && !valor) return;
    const todos = valor ? dentro(l.partes, de, valor.ate) : partes.map((q) => q.p);
    if (partes.length > 1) {
      const sem = semDesenho(partes, pagina.img);
      if (sem.length < partes.length) de = sem[0].de;
      partes = sem;
    }
    let txt = l.txt.slice(de, ate).trim();
    const data = DATA_NO_COMECO.exec(txt);
    let quando = lerData(data);
    let certezaData = 100;
    if (quando) {
      const ini = de + (l.txt.slice(de, ate).length - l.txt.slice(de, ate).trimStart().length);
      certezaData = menorCerteza(dentro(l.partes, ini, ini + data[0].length));
      txt = txt.slice(data[0].length).trim();
      const outra = DATA_NO_COMECO.exec(txt); // data da compra e data do lançamento
      if (outra && lerData(outra) && temLetras(txt.slice(outra[0].length))) txt = txt.slice(outra[0].length).trim();
    }
    const x = todos.length ? Math.min(...todos.map((p) => p.x)) : 0;
    // A barra da data sumiu na leitura: "2111 Lavanderia". Só vale na coluna das datas, e a pessoa confere.
    const grudada = pagina.img && !quando && /^(\d{2})(\d{2})(?=\s+\p{L})/u.exec(txt);
    if (grudada && +grudada[1] >= 1 && +grudada[1] <= 31 && +grudada[2] >= 1 && +grudada[2] <= 12 && colunas.some((c) => Math.abs(c.x - x) < l.h)) {
      quando = { dia: +grudada[1], mes: +grudada[2], ano: 0 };
      certezaData = 0;
      txt = txt.slice(4).trim();
    }
    out.push({ txt, quando, certezaData, valor, meio: l.meio, h: l.h, col: coluna(x, l.h), ps: todos.map((p) => p.orig || p) });
  };
  for (const l of linhas) {
    let de = 0;
    for (const v of valoresDe(l, pagina.img)) {
      guardar(l, de, v.de, v);
      de = v.ate;
    }
    if (l.txt.slice(de).trim()) guardar(l, de, l.txt.length, null);
  }
  return out.sort((a, b) => a.col - b.col || a.meio - b.meio);
}

/** Linha que só diz quando foi: "23 nov · 2 de 6", "Hoje, 19:42" */
const soData = (t) => t.quando && !t.valor && t.txt.length <= 34;

/** Total e vencimento escritos na página */
function resumoDe(ts) {
  const totais = [];
  let venc = null;
  ts.forEach((t, i) => {
    const n = norm(t.txt);
    const perto = (f) => ts.slice(i + 1, i + 5).find((o) => o.col === t.col && o.meio - t.meio < t.h * 6 && f(o));
    const [peso] = TOTAL.find(([, re]) => re.test(n)) || [];
    if (peso && !NAO_E_TOTAL.test(n)) {
      const o = t.valor ? t : perto((x) => x.valor && !temLetras(x.txt));
      if (o) totais.push({ v: Math.abs(o.valor.v), d: t.txt, peso });
    }
    if (!venc && /\bvenc/.test(n)) {
      const junto = [...t.txt.matchAll(DATA_SOLTA)].map(lerData).find((d) => d && d.dia);
      const abaixo = junto ? null : perto((x) => x.quando && x.quando.dia);
      venc = junto || (abaixo && abaixo.quando) || null;
    }
  });
  return { totais, venc };
}

/** Quando a data não está na linha da compra: ou fica embaixo dela, ou é um título que vale para as de baixo. */
function darDatas(compras, datas) {
  if (!compras.length || !datas.length) return;
  const vizinha = (d, lado) => {
    const l = compras.map((c) => (c.meio - d.meio) * lado).filter((x) => x > 0);
    return l.length ? Math.min(...l) : Infinity;
  };
  const meioDe = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  const embaixo = meioDe(datas.map((d) => vizinha(d, -1))) <= meioDe(datas.map((d) => vizinha(d, 1)));
  for (const c of compras) {
    if (c.quando) continue;
    let d;
    if (embaixo) {
      const prox = Math.min(Infinity, ...compras.filter((o) => o.meio > c.meio).map((o) => o.meio));
      d = datas.find((x) => x.meio > c.meio && x.meio < prox && x.meio - c.meio < c.h * 4.5);
    } else d = datas.findLast((x) => x.meio < c.meio);
    if (!d) continue;
    c.quando = d.quando;
    c.certezaData = d.certezaData;
    if (embaixo) {
      c.ps = c.ps.concat(d.ps);
      const { par } = nomeEParcela('x ' + d.txt);
      if (par && !c.par) c.par = par;
    }
  }
}

function lerPagina(pagina, pag, op) {
  const ts = trechosDe(pagina);
  const resumo = resumoDe(ts);
  const compras = [];
  const fora = [];
  const deixar = (t, motivo) => temLetras(t.txt) && fora.push({ t, motivo });

  const comData = ts.filter((t) => t.valor && t.quando && temLetras(t.txt)).length;
  const semData = ts.filter((t) => t.valor && !t.quando && temLetras(t.txt) && !RESUMO.test(norm(t.txt)) && !PAGOU.test(norm(t.txt))).length;
  const tabela = comData > 0 && comData >= semData / 2; // cada linha traz a sua data
  const dataNoFim = !comData && ts.filter((t) => t.valor && lerData(DATA_NO_FIM.exec(t.txt)) && temLetras(t.txt)).length >= 2;

  let futuras = -1; // coluna em que começou "Próximas faturas"
  ts.forEach((t, i) => {
    const n = norm(t.txt);
    if (futuras >= 0 && t.col !== futuras) futuras = -1;
    if (!t.valor) {
      if (FUTURAS.test(n)) futuras = t.col;
      else if (SECAO.test(n) && !t.quando) futuras = -1;
      // Em imagem, uma linha com data e nome, mas sem valor que dê para ler, não pode sumir
      if (pagina.img && tabela && t.quando && futuras < 0 && /\p{L}{3}/u.test(t.txt) && /\d/.test(t.txt) && !RESUMO.test(n) && !PAGOU.test(n)) compras.push({ ...t, txt: semValorNoFim(t.txt) });
      return;
    }
    if (dataNoFim) {
      const m = DATA_NO_FIM.exec(t.txt);
      const q = lerData(m);
      if (q) t = { ...t, quando: q, txt: t.txt.slice(0, m.index).trim() };
    }
    // Só o valor na linha: o nome está logo acima
    if (!temLetras(t.txt)) {
      const acima = ts.slice(0, i).findLast((o) => o.col === t.col && temLetras(o.txt) && !soData(o));
      if (!acima || acima.valor || t.meio - acima.meio > t.h * 3.2) return;
      t = { ...t, txt: acima.txt, quando: t.quando || acima.quando, meio: acima.meio, ps: acima.ps.concat(t.ps) };
    }
    const nome = norm(t.txt);
    if (CONVERSAO.test(nome) && !t.quando) return;
    if (futuras >= 0) deixar(t, 'De outra fatura');
    else if (FUTURAS.test(nome)) deixar(t, 'De outra fatura');
    else if (op.cartao && PAGOU.test(nome)) deixar(t, 'Pagamento da fatura');
    else if (/^(sub)?total\b|^saldo\b|^limite/.test(nome) || (!t.quando && RESUMO.test(nome))) deixar(t, 'Resumo');
    else if (!t.quando && tabela && !pagina.img) deixar(t, 'Sem data');
    else compras.push(t);
  });

  if (!tabela) {
    const datas = ts.filter(soData);
    // Nome sem valor que dê para ler, com a data embaixo: também não pode sumir
    if (pagina.img) {
      ts.forEach((t, i) => {
        const prox = ts[i + 1];
        if (t.valor || t.quando || !prox || !soData(prox) || prox.meio - t.meio > t.h * 3 || !/\p{L}{3}.*\d{2}$/u.test(t.txt) || RESUMO.test(norm(t.txt))) return;
        compras.push({ ...t, txt: semValorNoFim(t.txt) });
      });
      compras.sort((a, b) => a.meio - b.meio);
    }
    darDatas(compras, datas);
  }

  const pronta = (t) => {
    const { d, par } = nomeEParcela(t.txt);
    const date = dataCompleta(t.quando, op);
    const duv = [];
    if (!date || t.certezaData < 70) duv.push('data');
    if (!t.valor || t.valor.duv) duv.push('valor');
    return { date, d: d || 'Sem descrição', v: t.valor ? t.valor.v : null, par: t.par || par, id: '', duv, letra: t.valor ? t.valor.letra : '', onde: { pag, ps: t.ps } };
  };
  return { linhas: compras.map(pronta), fora: fora.map(({ t, motivo }) => ({ ...pronta(t), duv: [], motivo })), ...resumo };
}

/* ---------------- O arquivo inteiro ---------------- */

export function lerFatura(paginas, op) {
  const r = { linhas: [], fora: [], totais: [], venc: '' };
  paginas.forEach((p, i) => {
    const x = lerPagina(p, i, op);
    r.linhas.push(x.linhas);
    r.fora.push(...x.fora);
    r.totais.push(...x.totais.map((t) => ({ ...t, pag: i })));
    if (!r.venc && x.venc) {
      const [a, m] = op.mes.split('-').map(Number);
      const ano = x.venc.ano || (x.venc.mes - m > 6 ? a - 1 : x.venc.mes - m < -6 ? a + 1 : a);
      r.venc = ano + '-' + doisZeros(x.venc.mes);
    }
  });
  const { linhas, repetidas } = semRepetir(r.linhas, paginas);
  r.linhas = linhas;
  r.repetidas = repetidas;
  ajustarSinais(r.linhas.concat(r.fora), op);
  const vistos = new Set();
  r.fora = r.fora.filter((l) => {
    const k = norm(l.d) + '|' + l.v + '|' + l.date;
    return !vistos.has(k) && vistos.add(k);
  });
  const soma = somaLida(r.linhas);
  // Um total igual à soma é, sem dúvida, o que interessa
  r.totais = r.totais.filter((t) => t.v > 0).sort((a, b) => (Math.abs(b.v - soma) < 0.011) - (Math.abs(a.v - soma) < 0.011) || b.peso - a.peso).map(({ v, d, pag }) => ({ v, d, pag }));
  return r;
}

export const somaLida = (linhas) => Math.round(linhas.reduce((a, l) => a + (l.v || 0), 0) * 100) / 100;

/** Deixa todos os gastos positivos. No extrato da conta, o gasto costuma vir com o sinal de menos. */
function ajustarSinais(linhas, { cartao }) {
  const lidas = linhas.filter((l) => l.v !== null);
  const letras = lidas.some((l) => l.letra === 'D');
  const menos = !cartao && !letras && lidas.some((l) => l.v < 0);
  for (const l of lidas) {
    const v = Math.abs(l.v);
    if (l.letra) l.v = l.letra === 'C' ? -v : v;
    else if (menos) l.v = l.v < 0 ? v : -v;
    else if (!cartao) l.v = ENTROU.test(norm(l.d)) ? -v : v;
  }
  for (const l of linhas) delete l.letra;
}

/** As últimas linhas de um print costumam ser as primeiras do seguinte: conta uma vez só. */
function semRepetir(listas, paginas) {
  const l = listas.map((x) => x.slice());
  let repetidas = 0;
  const mesma = (a, b) => {
    if (a.v === null || b.v === null || Math.abs(a.v - b.v) > 0.004) return false;
    if (a.date && b.date && a.date !== b.date && !a.duv.includes('data') && !b.duv.includes('data')) return false;
    const [x, y] = [a.d, b.d].map((s) => norm(s).replace(/[^a-z0-9]/g, ''));
    return x === y || (x.length > 3 && y.length > 3 && (x.startsWith(y) || y.startsWith(x)));
  };
  /** Quantas linhas do fim de a são as do começo de b */
  const emenda = (a, b) => {
    for (let k = Math.min(a.length, b.length); k >= 1; k--) if (a.slice(-k).every((x, i) => mesma(x, b[i]))) return k;
    return 0;
  };
  const melhor = (a, b) => (b.duv.length < a.duv.length ? b : a);
  for (let i = 0; i < l.length; i++) {
    for (let j = i + 1; j < l.length; j++) {
      if (!paginas[i].img || !paginas[j].img) continue;
      const ij = emenda(l[i], l[j]);
      const ji = emenda(l[j], l[i]);
      if (!ij && !ji) continue;
      const k = Math.max(ij, ji);
      if (ij >= ji) {
        const base = l[i].length - k;
        for (let n = 0; n < k; n++) l[i][base + n] = melhor(l[i][base + n], l[j][n]);
        l[j] = l[j].slice(k);
      } else {
        const base = l[j].length - k;
        for (let n = 0; n < k; n++) l[i][n] = melhor(l[i][n], l[j][base + n]);
        l[j] = l[j].slice(0, base);
      }
      repetidas += k;
    }
  }
  return { linhas: l.flat(), repetidas };
}

// Importação de extratos e faturas exportados pelo banco (OFX ou CSV).
// Tudo acontece no computador: o arquivo é lido aqui e nada sai da máquina.
//
// lerArquivo(bytes) -> { linhas: [{ date, d, v, id }], formato }
//   v mantém o sinal do arquivo (negativo/positivo); quem decide o que é
//   gasto ou entrada é `classificar`, porque cada banco usa uma convenção.

import { S } from './store.js';
import { asTx } from './calc.js';
import { comprasParaEstorno, partesDoEstorno } from './estornos.js';
import { R, br, norm } from './util.js';

/** Bytes -> texto. Tenta UTF-8; se não for, usa o padrão do Windows (bancos antigos). */
export function decodificar(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function lerArquivo(bytes, ano) {
  const txt = decodificar(bytes);
  if (/<OFX>|OFXHEADER|<STMTTRN>/i.test(txt)) return { formato: 'OFX', linhas: lerOFX(txt) };
  return { formato: 'CSV', linhas: lerCSV(txt, ano) };
}

/* ---------------- OFX ---------------- */

export function lerOFX(txt) {
  const linhas = [];
  const blocos = txt.split(/<STMTTRN>/i).slice(1);
  for (const b0 of blocos) {
    const b = b0.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
    const tag = (n) => {
      const m = b.match(new RegExp('<' + n + '>([^<\\r\\n]*)', 'i'));
      return m ? m[1].trim() : '';
    };
    const dt = tag('DTPOSTED').match(/^(\d{4})(\d{2})(\d{2})/);
    const v = numero(tag('TRNAMT'));
    if (!dt || isNaN(v)) continue;
    const d = limparTexto(tag('MEMO') || tag('NAME') || 'Sem descrição');
    linhas.push({ date: dt[1] + '-' + dt[2] + '-' + dt[3], d, v, id: tag('FITID') });
  }
  return linhas;
}

/* ---------------- CSV ---------------- */

/** Divide o texto em linhas e colunas, respeitando aspas. */
export function separarCSV(txt) {
  const primeiras = txt.split(/\r?\n/).filter((l) => l.trim()).slice(0, 15);
  const conta = (c) => primeiras.reduce((n, l) => n + (l.split(c).length - 1), 0);
  const sep = [';', ',', '\t'].sort((a, b) => conta(b) - conta(a))[0];
  const rows = [];
  let row = [];
  let cel = '';
  let aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (aspas) {
      if (ch === '"' && txt[i + 1] === '"') {
        cel += '"';
        i++;
      } else if (ch === '"') aspas = false;
      else cel += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) {
      row.push(cel);
      cel = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && txt[i + 1] === '\n') i++;
      row.push(cel);
      if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
      row = [];
      cel = '';
    } else cel += ch;
  }
  row.push(cel);
  if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
  return rows;
}

const CAB = {
  data: /^(data|date|dt)\b|data (da )?(compra|lancamento|transacao|movimento)/,
  desc: /descri|title|titulo|estabelecimento|memo|detalhe/,
  hist: /historico|lancamento$|^tipo/,
  valor: /^(valor|amount|value|quantia)|valor \(?r\$|valor em r\$/,
  credito: /credito|entrada/,
  debito: /debito|saida/,
};

export function lerCSV(txt, ano) {
  const rows = separarCSV(txt);
  // Procura a linha de cabeçalho (alguns bancos põem um texto antes da tabela).
  let h = -1;
  let col = null;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const c = rows[i].map(norm);
    const data = c.findIndex((x) => CAB.data.test(x));
    const valor = c.findIndex((x) => CAB.valor.test(x) && !/saldo/.test(x));
    const credito = c.findIndex((x) => CAB.credito.test(x) && !/data|saldo/.test(x));
    const debito = c.findIndex((x) => CAB.debito.test(x) && !/data|saldo/.test(x));
    let desc = c.findIndex((x, j) => CAB.desc.test(x) && j !== data && j !== valor);
    const hist = c.findIndex((x, j) => CAB.hist.test(x) && j !== data && j !== valor && j !== desc);
    if (data >= 0 && (valor >= 0 || (credito >= 0 && debito >= 0))) {
      if (desc < 0) desc = c.findIndex((x, j) => j !== data && j !== valor && j !== credito && j !== debito && !/saldo|categoria|category|identificador|id\b/.test(x));
      h = i;
      col = { data, desc, hist, valor, credito, debito };
      break;
    }
  }
  if (!col) col = adivinharColunas(rows);
  if (!col) return [];
  const linhas = [];
  for (const r of rows.slice(h + 1)) {
    const date = data(r[col.data], ano);
    let v;
    if (col.valor >= 0) v = numero(r[col.valor]);
    else {
      const cr = numero(r[col.credito]);
      const db = numero(r[col.debito]);
      v = (isNaN(cr) ? 0 : Math.abs(cr)) - (isNaN(db) ? 0 : Math.abs(db));
    }
    if (!date || isNaN(v) || Math.abs(v) < 0.005) continue;
    // Alguns bancos separam o tipo ("Pix enviado") de quem recebeu ("Aluguel João"): junta os dois.
    const partes = [col.hist >= 0 ? r[col.hist] : '', col.desc >= 0 ? r[col.desc] : ''].filter(Boolean);
    const d = limparTexto(partes.join(' · ') || 'Sem descrição');
    if (/^saldo\b/i.test(norm(d))) continue; // linhas de saldo do dia
    linhas.push({ date, d, v, id: '' });
  }
  return linhas;
}

/** Sem cabeçalho reconhecível: escolhe as colunas pelo conteúdo. */
function adivinharColunas(rows) {
  const amostra = rows.slice(0, 30);
  const n = Math.max(0, ...amostra.map((r) => r.length));
  const nota = (f) => {
    const p = [];
    for (let j = 0; j < n; j++) p.push(amostra.filter((r) => f(r[j])).length);
    return p;
  };
  const datas = nota((x) => !!data(x, 2000));
  const nums = nota((x) => x && !data(x, 2000) && !isNaN(numero(x)));
  const textos = nota((x) => x && /[a-z]{3}/i.test(x) && isNaN(numero(x)));
  const melhor = (p, fora = []) => {
    let b = -1;
    p.forEach((v, j) => {
      if (!fora.includes(j) && v > 0 && (b < 0 || v > p[b])) b = j;
    });
    return b;
  };
  const d = melhor(datas);
  const v = melhor(nums, [d]);
  if (d < 0 || v < 0) return null;
  return { data: d, valor: v, desc: melhor(textos, [d, v]), hist: -1, credito: -1, debito: -1 };
}

/** "R$ -1.234,56" / "-1234.56" / "1.234,56-" -> número */
export function numero(s) {
  if (s == null) return NaN;
  let t = String(s).replace(/R\$|\s| /g, '');
  if (!t) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(t)) {
    neg = true;
    t = t.slice(1, -1);
  }
  if (/-$/.test(t)) {
    neg = true;
    t = t.slice(0, -1);
  }
  if (/^[-−]/.test(t)) {
    neg = !neg;
    t = t.slice(1);
  }
  t = t.replace(/^\+/, '');
  if (!/^[\d.,]+$/.test(t)) return NaN;
  const ultVirg = t.lastIndexOf(',');
  const ultPonto = t.lastIndexOf('.');
  if (ultVirg > ultPonto) t = t.replace(/\./g, '').replace(',', '.');
  else if (ultPonto > ultVirg && ultVirg >= 0) t = t.replace(/,/g, '');
  else if (ultPonto >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = parseFloat(t);
  if (isNaN(v)) return NaN;
  return Math.round((neg ? -v : v) * 100) / 100;
}

/** "31/12/2026", "31/12/26", "2026-12-31", "31/12" -> "AAAA-MM-DD" */
export function data(s, ano) {
  if (!s) return '';
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?:\s|$)/);
  if (!m) return '';
  let a = m[3] ? +m[3] : ano;
  if (!a) return '';
  if (a < 100) a += 2000;
  const mes = +m[2];
  const dia = +m[1];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
  return a + '-' + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
}

function limparTexto(s) {
  return String(s).replace(/\s+/g, ' ').trim().slice(0, 120);
}

/* ---------------- Classificação ---------------- */

/** Chave para reconhecer a mesma loja: sem acento, sem números, sem "parcela x/y". */
export function chaveLoja(d) {
  return norm(d)
    .replace(/parcela\s*\d+\s*(de|\/)\s*\d+/g, ' ')
    .replace(/\d+\s*\/\s*\d+/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 4)
    .join(' ');
}

// Palavras que sozinhas não dizem qual é a loja.
const GENERICAS = /^(pix|ted|doc|compra|compras|pagamento|pag|pgto|transferencia|transf|debito|credito|boleto|enviado|recebido|saque|tarifa|cartao|loja|mp|pg|ec|com|br)$/;

/** Palavras que identificam a loja, sem as genéricas ("Pix enviado · Aluguel João" -> aluguel joao). */
function palavrasLoja(d) {
  return chaveLoja(norm(d).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x && !GENERICAS.test(x) && !/^(enviad|recebid|efetuad)/.test(x)).join(' '));
}

/** Procura a categoria lembrada pelo começo do nome: 4 palavras, depois 3, 2 e 1. */
export function lembrar(mem, d) {
  const w = palavrasLoja(d).split(' ').filter(Boolean);
  for (let n = w.length; n >= 1; n--) {
    if (n === 1 && (w[0].length < 4 || GENERICAS.test(w[0]))) break;
    const k = w.slice(0, n).join(' ');
    if (mem[k]) return mem[k];
  }
  return null;
}

/** "Loja - Parcela 2/3" ou "LOJA 02/03" -> "2/3" */
export function parcelaDe(d) {
  const m = norm(d).match(/(?:parcela\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/) || norm(d).match(/parcela\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/);
  if (!m) return '';
  const a = +m[1];
  const b = +m[2];
  return a >= 1 && b >= 2 && a <= b ? a + '/' + b : '';
}

/** O que você já lançou antes ensina a categoria e o tipo (fixo ou dia a dia). */
export function memoriaCategorias() {
  const mem = {};
  const ordem = S.tx.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  for (const t of ordem) {
    if (t.k !== 'var' && t.k !== 'fixo') continue;
    if (!t.c) continue;
    const w = palavrasLoja(t.d).split(' ').filter(Boolean);
    for (let n = 1; n <= w.length; n++) mem[w.slice(0, n).join(' ')] = { c: t.c, k: t.k };
  }
  return mem;
}

// Num extrato da conta, só é estorno o que diz que é. Na fatura, é tudo o que voltou e não é pagamento dela.
const PARECE_ESTORNO = /\b(estorno|estornad[ao]|devolucao|reembolso|chargeback)\b/;
const PARECE_FATURA = /pagamento (de |da )?fatura|pgto fatura|pag fatura|fatura (do )?cart|pagamento recebido|pagamento efetuado/;

/**
 * Transforma as linhas do arquivo em propostas de lançamento.
 * pay: forma de pagamento escolhida (cartão ou Pix/Débito/...).
 * cartao: true se for fatura de cartão (tudo vai para o mês da fatura).
 */
export function classificar(linhas, { pay, cartao, mesFatura, sinal }) {
  // O sinal que aparece mais é o dos gastos (faturas e extratos têm mais saídas).
  // sinal: de PDF e print (src/lib/lerFatura.js) o gasto já vem positivo.
  const neg = linhas.filter((l) => l.v < 0).length;
  const sinalGasto = sinal || (neg >= linhas.length - neg ? -1 : 1);
  const mem = memoriaCategorias();
  return linhas.map((l, i) => {
    const gasto = l.v === null || Math.sign(l.v) === sinalGasto; // null = não deu para ler o valor
    const fatura = PARECE_FATURA.test(norm(l.d));
    const voltou = !gasto && (cartao ? !fatura : PARECE_ESTORNO.test(norm(l.d)));
    const m = cartao ? mesFatura : l.date.slice(0, 7);
    const p = {
      n: i,
      date: l.date,
      m,
      d: l.d,
      v: l.v === null ? null : Math.abs(l.v),
      k: gasto ? 'var' : voltou ? 'est' : 'in',
      c: '',
      pay: gasto || voltou ? pay : '',
      par: !gasto ? '' : l.par === undefined ? parcelaDe(l.d) : l.par,
      marcado: true,
      aviso: '',
    };
    const lembra = (gasto || voltou) && lembrar(mem, l.d);
    if (lembra) {
      p.c = lembra.c;
      if (gasto && lembra.k === 'fixo') p.k = 'fixo';
    }
    if (voltou) {
      ligarEstorno(p);
      p.marcado = !cartao; // na fatura, a pessoa confere antes
    } else if (cartao && !gasto) {
      p.marcado = false;
      p.aviso = 'Pagamento da fatura';
    } else if (!cartao && fatura) {
      p.marcado = false;
      p.aviso = 'Parece pagamento de fatura (os gastos já entram pelo cartão)';
    }
    return marcarRepetido(p);
  });
}

/** O que já está no app não entra de novo: desmarca e diz por quê. p.ja = 1 enquanto isso valer. */
function marcarRepetido(p) {
  if (p.v === null) return p;
  const dup = jaLancado(p);
  const as = !dup && (p.k === 'var' || p.k === 'fixo') && assinaturaDoMes(p);
  if (!dup && !as) return p;
  p.ja = 1;
  p.marcado = false;
  if (dup) p.aviso = 'Já lançado' + (dup.date ? ' em ' + br(dup.date) : '') + (norm(dup.d) === norm(p.d) ? '' : ': ' + dup.d);
  else p.aviso = 'É a assinatura ' + as.d + ' (já entra sozinha no mês)' + (Math.abs(as.v - p.v) > 0.004 ? '. No app ela está com ' + R(as.v) + '; se o preço mudou, ajuste em Assinaturas' : '');
  return p;
}

/** Depois que a pessoa corrige a data, o valor ou o tipo: pode ser que já esteja no app, ou que deixe de estar. */
export function reconferir(p) {
  const era = p.ja;
  delete p.ja;
  if (era) p.aviso = '';
  if (p.k === 'est') {
    delete p.compra;
    ligarEstorno(p);
  }
  marcarRepetido(p);
  if (era && !p.ja) p.marcado = true;
  return p;
}

/** Liga o estorno p à compra que ele devolve, se achar, e diz isso no aviso da linha */
export function ligarEstorno(p) {
  const x = compraDoEstorno(p);
  const partes = x ? partesDoEstorno(x, p.v) : [];
  if (x) Object.assign(p, { compra: x.id, c: x.c });
  p.aviso = !x ? 'Dinheiro que voltou: conta como gasto a menos'
    : 'Voltou a compra ' + x.d + ', de ' + br(x.date) + (partes.length ? '. Desconta ' + partes.map((q) => R(q.v) + ' do que ' + q.w + ' te deve').join(' e ') : '');
  return p;
}

/** Procura um lançamento igual no mesmo mês: mesmo valor e mesma data ou mesma loja. */
export function jaLancado(p) {
  const loja = chaveLoja(p.d);
  // O estorno guarda o valor negativo. Um que foi anotado como entrada, antes de existir o tipo Estorno, também vale.
  const mesmo = (t) => (p.k === 'est' ? t.est || t.k === 'in' : p.k === 'in' ? t.k === 'in' : t.k !== 'in' && t.k !== 'inv' && !t.est);
  return S.tx.find((t) => t.m === p.m && Math.abs((t.est ? -t.v : t.v) - p.v) < 0.011 && mesmo(t) && (t.date === p.date || (loja && chaveLoja(t.d) === loja)));
}

/**
 * A compra que o estorno p devolve, ou null: a da mesma loja, no mesmo pagamento e de antes dele (de preferência
 * com o mesmo valor). Sem o nome da loja, a única que tem exatamente esse valor.
 */
export function compraDoEstorno(p) {
  const loja = palavrasLoja(norm(p.d).replace(/\b(estorno|estornad[ao]|devolucao|reembolso|chargeback|cancelad[ao])\b( de| da| do)?/g, ' '));
  const l = comprasParaEstorno().filter((x) => x.pay === p.pay && x.date <= p.date && x.resta >= p.v - 0.011);
  const igual = (x) => Math.abs(x.total - p.v) < 0.011;
  const daLoja = !loja ? [] : l.filter((x) => {
    const n = palavrasLoja(x.d);
    return !!n && (n === loja || (n + ' ').startsWith(loja + ' ') || (loja + ' ').startsWith(n + ' '));
  });
  const iguais = l.filter(igual);
  return daLoja.find(igual) || daLoja[0] || (iguais.length === 1 ? iguais[0] : null);
}

/** Só letras e números, sem espaço: "Prime Video" -> "primevideo" */
function compacto(s) {
  return norm(s).replace(/[^a-z0-9]/g, '');
}

/**
 * As assinaturas não ficam em S.tx: entram sozinhas no mês (asTx). Uma cobrança da
 * fatura é a assinatura se o nome aparece na descrição ("NETFLIX.COM" -> Netflix),
 * ou se tem o mesmo valor no mesmo cartão.
 */
export function assinaturaDoMes(p) {
  const desc = compacto(p.d);
  const lista = asTx(p.m);
  const porNome = lista.find((t) => {
    const n = compacto(t.d);
    if (n.length >= 4 && desc.includes(n)) return true;
    const w = norm(t.d).split(/\s+/).find((x) => x.length >= 5);
    return !!w && desc.includes(compacto(w));
  });
  if (porNome) return porNome;
  return lista.find((t) => Math.abs(t.v - p.v) < 0.011 && t.pay && t.pay === p.pay);
}

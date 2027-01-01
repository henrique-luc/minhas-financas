// Funções da página Ajustes que mexem em muitos dados de uma vez:
// pessoas (renomear e juntar), categorias (renomear e trocar), tema e
// exportação para planilha. Quem chama faz o commit().

import { S } from './store.js';
import { aReceber, abatimentos, calc, dividaSaldo, isMe, ofs, pagamentosDivida } from './calc.js';
import { mesDaCompra } from './faturas.js';
import { detalharMarcas, moverRecebidos } from './recebidos.js';
import { CASH, br, diaNoMes, hoje, lbl, mesAtual, mesTexto, norm, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------------------
// Tema
// ---------------------------------------------------------------------------

/** Tema que vale agora: 'claro' ou 'escuro' ('sistema' segue o Windows/Mac). */
export function temaAtivo() {
  if (S.tema === 'escuro') return 'escuro';
  if (S.tema === 'sistema') {
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  }
  return 'claro';
}

// ---------------------------------------------------------------------------
// Pessoas
// ---------------------------------------------------------------------------

/** Cor fixa de uma pessoa (sempre a mesma para o mesmo nome). */
export function corPessoa(n) {
  const cores = ['#257DE0', '#00B894', '#E24D8B', '#F2A600', '#F47230', '#7A3FC4', '#008A17'];
  let h = 0;
  for (const ch of norm(n)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return cores[h % cores.length];
}

/** Todas as pessoas que aparecem nos dados, com o que cada uma tem e deve. */
export function pessoas() {
  const P = {};
  const pega = (w) => {
    if (!w || w === 'Eu' || isMe(w)) return null;
    return (P[w] = P[w] || { n: w, assin: new Set(), div: 0, desde: '', ultimo: '', deve: 0, dividas: 0, voceDeve: 0 });
  };
  const mes = (p, m) => {
    if (!m) return;
    if (!p.desde || m < p.desde) p.desde = m;
    if (!p.ultimo || m > p.ultimo) p.ultimo = m;
  };
  S.tx.forEach((t) =>
    ofs(t).forEach((o) => {
      const p = pega(o.w);
      if (!p || t.est) return;
      p.div++;
      mes(p, t.m || (t.date || '').slice(0, 7));
    })
  );
  (S.assin || []).forEach((a) => {
    const nomes = new Set(a.parts || []);
    (a.prev || []).forEach((x) => ((x.cfg && x.cfg.parts) || []).forEach((q) => nomes.add(q)));
    Object.values(a.resp || {}).forEach((q) => nomes.add(q));
    nomes.forEach((w) => {
      const p = pega(w);
      if (!p) return;
      if (a.ativo !== false && (a.parts || []).includes(w)) p.assin.add(a.id);
      mes(p, a.ini || a.desde);
    });
  });
  (S.pessoas || []).forEach((w) => pega(w));

  // Quem te emprestou ou pagou algo por você (dívidas parceladas são de bancos/lojas: ficam de fora).
  (S.dividas || []).forEach((d) => {
    if (d.parc || d.tipo === 'parc') return;
    const p = pega(d.pessoa);
    if (!p) return;
    p.dividas++;
    p.voceDeve += Math.max(0, dividaSaldo(d));
    d.itens.forEach((i) => mes(p, (i.dt || '').slice(0, 7)));
  });

  // Quanto deve: gastos divididos e assinaturas ainda não recebidos.
  const dv = aReceber();
  Object.keys(dv).forEach((w) => {
    const p = pega(w);
    if (p) p.deve += dv[w].tot;
  });

  return Object.values(P)
    .map((p) => ({ ...p, assin: p.assin.size, deve: r2(p.deve), voceDeve: r2(p.voceDeve) }))
    .sort((a, b) => b.deve - a.deve || (b.ultimo > a.ultimo ? 1 : b.ultimo < a.ultimo ? -1 : 0) || a.n.localeCompare(b.n, 'pt-BR'));
}

/** Nomes para sugerir ao dividir (datalist): rápido, sem calcular quanto cada um deve. */
export function nomesPessoas() {
  const n = new Set();
  S.tx.forEach((t) => ofs(t).forEach((o) => n.add(o.w)));
  (S.assin || []).forEach((a) => (a.parts || []).forEach((q) => n.add(q)));
  (S.pessoas || []).forEach((q) => n.add(q));
  (S.dividas || []).forEach((d) => !d.parc && d.tipo !== 'parc' && n.add(d.pessoa));
  return [...n].filter((w) => w && w !== 'Eu' && !isMe(w)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const chavePar = (a, b) => [norm(a), norm(b)].sort().join('|');

/** Pares de nomes que parecem a mesma pessoa ("Gui" e "Guilherme", "Jose" e "José"). */
export function parecidas(lista) {
  const dif = new Set(S.pesDif || []);
  const out = [];
  for (let i = 0; i < lista.length; i++) {
    for (let j = i + 1; j < lista.length; j++) {
      const a = lista[i].n;
      const b = lista[j].n;
      if (dif.has(chavePar(a, b))) continue;
      const x = norm(a);
      const y = norm(b);
      const [curto, longo] = x.length <= y.length ? [x, y] : [y, x];
      const primeiro = longo.split(' ')[0];
      const igual = x === y;
      const apelido = curto.length >= 3 && !curto.includes(' ') && primeiro.startsWith(curto) && curto !== longo;
      if (igual || apelido) {
        // Junta no nome mais usado (o "principal" fica com tudo).
        const [de, para] = lista[i].div + lista[i].assin >= lista[j].div + lista[j].assin ? [b, a] : [a, b];
        out.push({ de, para, pd: de === a ? lista[i] : lista[j] });
      }
    }
  }
  return out;
}

/** "São diferentes": não sugerir mais juntar esse par. */
export function marcarDiferentes(a, b) {
  S.pesDif = (S.pesDif || []).concat(chavePar(a, b));
}

/** Pessoa cadastrada à mão (sem nada dividido ainda). */
export function adicionarPessoa(n) {
  S.pessoas = (S.pessoas || []).filter((x) => x !== n).concat(n);
}

/**
 * Troca o nome de uma pessoa em todos os dados. Se o nome novo já existe,
 * as duas viram uma só (o que estava em "de" passa para "para").
 */
export function renomearPessoa(de, para) {
  if (!de || !para || de === para) return;
  const troca = (w) => (w === de ? para : w);
  const semRepetir = (l) => l.filter((x, i) => l.indexOf(x) === i);
  detalharMarcas(de, para);

  S.tx.forEach((t) => {
    if (t.os) {
      // Se a pessoa já estava no mesmo gasto com o outro nome, soma as partes.
      const os = [];
      t.os.forEach((o) => {
        const w = troca(o.w);
        const j = os.findIndex((x) => x.w === w);
        if (j >= 0) os[j] = { ...os[j], v: r2(os[j].v + o.v) };
        else os.push(w === o.w ? o : { ...o, w });
      });
      t.os = os;
    }
    if (t.o && t.o.w === de) t.o = { ...t.o, w: para };
  });

  (S.assin || []).forEach((a) => {
    if (a.parts) a.parts = semRepetir(a.parts.map(troca));
    (a.prev || []).forEach((x) => {
      if (x.cfg && x.cfg.parts) x.cfg.parts = semRepetir(x.cfg.parts.map(troca));
    });
    if (a.resp) Object.keys(a.resp).forEach((m) => (a.resp[m] = troca(a.resp[m])));
  });

  (S.dividas || []).forEach((d) => {
    if (d.pessoa === de) d.pessoa = para;
  });

  // Chaves "AAAA-MM|Nome" e "AAAA-MM|Nome|idAssinatura".
  const novaChave = (k) => {
    const p = k.split('|');
    if (p[1] !== de) return k;
    p[1] = para;
    return p.join('|');
  };
  const moverMapa = (obj, juntar) => {
    if (!obj) return;
    Object.keys(obj).forEach((k) => {
      const nk = novaChave(k);
      if (nk === k) return;
      obj[nk] = nk in obj ? juntar(obj[nk], obj[k]) : obj[k];
      delete obj[k];
    });
  };
  Object.keys(S.rc).forEach((k) => novaChave(k) !== k && moverRecebidos(k, novaChave(k)));
  moverMapa(S.ab, (a, b) => a.concat(b));
  Object.values(S.ab || {}).forEach((l) => l.forEach((a) => a.de && (a.de = novaChave(a.de))));
  if (S.cl) {
    if (S.cl['dv|' + de]) S.cl['dv|' + para] = S.cl['dv|' + de];
    delete S.cl['dv|' + de];
  }
  if (S.pessoas) S.pessoas = semRepetir(S.pessoas.map(troca));
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

/** Quantos lançamentos usam cada categoria. */
export function usoCategorias() {
  const u = {};
  S.tx.forEach((t) => {
    if (t.c) u[t.c] = (u[t.c] || 0) + 1;
  });
  Object.keys(S.ab || {}).forEach((k) =>
    abatimentos(k).forEach((a) => {
      if (a.g && a.c) u[a.c] = (u[a.c] || 0) + 1;
    })
  );
  // As assinaturas entram sozinhas como "Assinaturas".
  if ((S.assin || []).length) u.Assinaturas = (u.Assinaturas || 0) + S.assin.length;
  return u;
}

/** Troca a categoria "de" por "para" em todos os lançamentos (e tira "de" da lista). */
export function trocarCategoria(de, para) {
  if (!de || !para || de === para) return;
  S.tx.forEach((t) => {
    if (t.c === de) t.c = para;
  });
  (S.gasFixos || []).forEach((e) => {
    if (e.c === de) e.c = para;
  });
  Object.keys(S.ab || {}).forEach((k) =>
    abatimentos(k).forEach((a) => {
      if (a.c === de) a.c = para;
    })
  );
  // O limite vai junto; se a outra já tinha um, vale o dela.
  if (S.lim && S.lim[de]) {
    S.lim[para] = S.lim[para] || S.lim[de];
    delete S.lim[de];
  }
  if (S.icones) delete S.icones[de]; // quem renomeia escolhe o ícone na mesma janela
  S.cats = S.cats.filter((c) => c !== de);
  if (!S.cats.includes(para)) S.cats.push(para);
}

// ---------------------------------------------------------------------------
// Cartões
// ---------------------------------------------------------------------------

/** Quantos lançamentos e até quando cada cartão foi usado. */
export function usoCartoes() {
  const u = {};
  S.tx.forEach((t) => {
    if (!t.pay) return;
    const x = (u[t.pay] = u[t.pay] || { n: 0, ultimo: '' });
    x.n++;
    const m = t.m || (t.date || '').slice(0, 7);
    if (m > x.ultimo) x.ultimo = m;
  });
  return u;
}

/** Já existe cartão, vale ou outra forma de pagamento com esse nome? menos = o nome que está sendo trocado */
export function pagamentoExiste(n, menos) {
  return CASH.concat(S.cards.concat(S.vales || []).map((x) => x.n)).some((x) => x !== menos && norm(x) === norm(n));
}

/** Troca o nome de um cartão em todos os lançamentos, assinaturas e faturas pagas. */
export function renomearCartao(de, para) {
  const c = S.cards.find((x) => x.n === de);
  if (!c || !para || de === para || pagamentoExiste(para, de)) return false;
  c.n = para;
  S.tx.forEach((t) => {
    if (t.pay === de) t.pay = para;
  });
  (S.gasFixos || []).forEach((e) => {
    if (e.pay === de) e.pay = para;
  });
  (S.assin || []).forEach((x) => {
    if (x.cartao === de) x.cartao = para;
    (x.prev || []).forEach((q) => {
      if (q.cfg && q.cfg.cartao === de) q.cfg.cartao = para;
    });
  });
  Object.keys(S.cp || {}).forEach((k) => {
    const i = k.indexOf('|');
    if (k.slice(i + 1) !== de) return;
    S.cp[k.slice(0, i) + '|' + para] = S.cp[k];
    delete S.cp[k];
  });
  if (S.defCard === de) S.defCard = para;
  return true;
}

/** Texto sobre o fechamento: "Comprou a partir do dia 3, vai para a fatura seguinte." */
export function dicaFechamento(c) {
  if (!c.cl) return 'Preencha os dias para o app saber em qual fatura cai cada compra.';
  if (c.vc && c.vc <= c.cl) return 'Fecha dia ' + c.cl + ' e vence dia ' + c.vc + ' do mês seguinte. Comprou a partir do dia ' + c.cl + ', vai para a fatura depois dessa.';
  return 'Comprou a partir do dia ' + c.cl + ', vai para a fatura seguinte.';
}

/** Na lista de cartões: quando se paga uma compra feita hoje nele */
export function quandoPaga(c) {
  if (!c.cl) return 'Falta o dia em que fecha';
  const m = mesDaCompra(c.n, hoje());
  return c.vc ? 'Comprou hoje, paga em ' + br(diaNoMes(m, c.vc)).slice(0, 5) : 'Comprou hoje, entra na fatura de ' + mesTexto(m);
}

// ---------------------------------------------------------------------------
// Exportar para planilha
// ---------------------------------------------------------------------------

const TIPOS = { in: 'Entrada', fixo: 'Gasto fixo', var: 'Gasto variável', inv: 'Guardar e investir', divpag: 'Pagamento de dívida' };

/** Anos que têm lançamentos (do mais novo para o mais velho). */
export function anosComDados() {
  const a = new Set(S.tx.map((t) => (t.m || t.date || '').slice(0, 4)).filter(Boolean));
  const atual = mesAtual().slice(0, 4);
  a.add(atual);
  (S.assin || []).forEach((x) => {
    if (x.ativo !== false) for (let y = +(x.desde || '').slice(0, 4) || Infinity; y < +atual; y++) a.add(String(y));
  });
  (S.dividas || []).forEach((dv) => pagamentosDivida(dv).forEach((p) => p.m && a.add(p.m.slice(0, 4))));
  return [...a].sort().reverse();
}

/**
 * Tudo o que aparece no Mês, no período: lançamentos, assinaturas (até o mês atual),
 * pagamentos feitos em Dívidas, o que outras pessoas te pagaram e abatimentos que
 * viraram gasto seu. Dinheiro de outra pessoa fica com "Sua parte" vazia.
 */
function linhasDaPlanilha(ano) {
  const anos = ano ? [ano] : anosComDados();
  const atual = mesAtual();
  const l = [];
  const meses = anos.flatMap((y) => Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0')));
  meses.forEach((m) => {
    const c = calc(m);
    c.t.forEach((t) => {
      if (t.as && m > atual) return;
      const outros = sum(ofs(t).map((o) => ({ v: o.v })));
      l.push({ date: t.date || '', m, d: t.d, tipo: t.as ? 'Assinatura' : t.est ? 'Estorno' : TIPOS[t.k] || t.k, c: t.c, pay: t.pay, par: t.par, v: t.v, outros, sua: t.v - outros });
    });
    c.dvPag.forEach((p) => l.push({ date: p.dt || '', m, d: p.parc ? p.pessoa : 'Pagamento para ' + p.pessoa, tipo: TIPOS.divpag, v: p.v, sua: p.v }));
    c.recLst.forEach((g) => l.push({ date: g.date, m, d: 'Recebido de ' + g.w + (g.as ? ' (' + g.nomes.join(', ') + ')' : ''), tipo: 'Recebido de outra pessoa', v: g.v }));
    c.abg.forEach((a) => l.push({ date: a.dt || '', m, d: a.d || 'Abatimento de ' + a.w, tipo: 'Abatimento (gasto seu)', c: a.c, v: a.v, sua: a.v }));
  });
  const ordem = (x) => x.date || x.m;
  return l.sort((a, b) => (ordem(a) < ordem(b) ? -1 : ordem(a) > ordem(b) ? 1 : 0));
}

/**
 * Lançamentos do período em CSV para o Excel em português: separador ";",
 * vírgula decimal e BOM para os acentos abrirem certo.
 */
export function planilha(ano) {
  const cel = (s) => {
    s = String(s == null ? '' : s);
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const num = (v) => (Math.round((+v || 0) * 100) / 100).toFixed(2).replace('.', ',');
  const linhas = [['Data', 'Mês da fatura', 'Descrição', 'Tipo', 'Categoria', 'Pagamento', 'Parcela', 'Valor', 'Parte de outros', 'Sua parte']];
  linhasDaPlanilha(ano).forEach((t) => {
    const [y, mm, d] = t.date.split('-');
    linhas.push([
      d ? d + '/' + mm + '/' + y : '',
      lbl(t.m),
      t.d,
      t.tipo,
      t.c || '',
      t.pay || '',
      t.par || '',
      num(t.v),
      t.outros ? num(t.outros) : '',
      t.sua == null ? '' : num(t.sua),
    ]);
  });
  return '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n');
}

/** Baixa um texto como arquivo (no app e no navegador). */
export function baixarArquivo(nome, texto, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}



// Contas do app: totais do mês, divisões com outras pessoas e assinaturas.
// Tudo aqui só LÊ os dados (S); nada é alterado.

import { S } from './store.js';
import { CASH, CORES_PAGAMENTO, MN, R, az, sum, lbl, mIdx, mkm, norm, mesAtual } from './util.js';

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

/** Lançamentos do mês "AAAA-MM" */
export function inM(m) {
  return S.tx.filter((t) => (t.m || t.date.slice(0, 7)) === m);
}

/** Partes de um gasto que são de outras pessoas: [{w: nome, v: valor}] */
export function ofs(x) {
  return x.os || (x.o ? [x.o] : []);
}

/** Soma das partes das outras pessoas */
export function ovs(x) {
  return sum(ofs(x).map((o) => ({ v: o.v })));
}

/** Cor de uma forma de pagamento (cartão ou Pix/Débito/...) */
export function pc(n) {
  const f = S.cards.find((c) => c.n === n);
  return f ? f.c : CORES_PAGAMENTO[n] || '#94a3b8';
}

/** Formas de pagamento para escolher num lançamento */
export function formasPagamento() {
  return CASH.concat(S.cards.map((c) => c.n)).sort(az);
}

/** Todos os números do mês */
export function calc(m) {
  const t = inM(m).concat(asTx(m));
  const ent = sum(t.filter((x) => x.k === 'in'));
  const inv = sum(t.filter((x) => x.k === 'inv'));
  const sp = t.filter((x) => x.k === 'fixo' || x.k === 'var');
  const ct = {};
  S.cards.forEach((c) => {
    ct[c.n] = sum(sp.filter((x) => x.pay === c.n));
  });
  let out = sum(sp.filter((x) => !(x.pay in ct)));
  S.cards.forEach((c) => {
    if (S.cp[m + '|' + c.n]) out += ct[c.n];
  });

  const oth = {};
  let rec = 0;
  let pen = 0;
  let recAs = 0;
  const recMx = {};
  const RL = {};
  sp.forEach((x) => {
    ofs(x).forEach((o) => {
      oth[o.w] = (oth[o.w] || 0) + o.v;
      const ok = x.as ? S.rc[m + '|' + o.w + '|' + x.as] : S.rc[m + '|' + o.w];
      if (ok) {
        rec += o.v;
        if (x.as) recAs += o.v;
        else recMx[o.w] = (recMx[o.w] || 0) + o.v;
        const kk = x.as ? m + '|' + o.w + '|' + x.as : m + '|' + o.w;
        const g = RL[kk] || (RL[kk] = { key: kk, w: o.w, v: 0, as: x.as || '', nomes: [], date: typeof ok === 'string' ? ok : '' });
        g.v += o.v;
        if (x.as && g.nomes.indexOf(x.d) < 0) g.nomes.push(x.d);
      } else pen += o.v;
    });
  });
  const recMan = Object.keys(recMx)
    .map((w) => ({ w, v: Math.round(recMx[w] * 100) / 100 }))
    .filter((q) => q.v > 0.004);

  const dvPag = [];
  (S.dividas || []).forEach((dv) => {
    dv.pagamentos.forEach((pg) => {
      if (pg.m === m) dvPag.push({ pessoa: dv.pessoa, v: pg.v, dt: pg.dt, id: pg.id, dividaId: dv.id });
    });
  });
  const dpx = t.filter((x) => x.k === 'divpag');
  const dvOut = sum(dvPag) + sum(dpx);
  out += dvOut;

  let emAberto = 0;
  S.cards.forEach((c) => {
    if (!S.cp[m + '|' + c.n]) emAberto += ct[c.n];
  });

  return {
    ent: ent + rec, inv, out, saldo: ent + rec - out - inv, ct, sp, t, oth, rec, pen, dvPag, dpx, dvOut, emAberto, recAs, recMan,
    recLst: Object.keys(RL).map((k) => RL[k]),
  };
}

// ---------------------------------------------------------------------------
// Dívidas
// ---------------------------------------------------------------------------

export function dividaSaldo(dv) {
  return sum(dv.itens) - sum(dv.pagamentos);
}

// ---------------------------------------------------------------------------
// Assinaturas
// ---------------------------------------------------------------------------

// Campos que podem mudar "a partir de um mês" (o histórico fica em a.prev).
export const CFGK = ['v', 'parts', 'eu', 'eupos', 'modo', 'cartao', 'dia'];

/** Configuração da assinatura válida no mês m */
export function cfgFor(a, m) {
  const ps = (a.prev || []).slice().sort((x, y) => (x.ate < y.ate ? -1 : 1));
  for (let i = 0; i < ps.length; i++) {
    if (m <= ps[i].ate) return Object.assign({}, a, ps[i].cfg);
  }
  return a;
}

/** O nome é o do usuário (cadastrado em Ajustes)? */
export function isMe(n) {
  const me = S.me && S.me.nome;
  if (!me) return false;
  const a = norm(n);
  const b = norm(me);
  return a === b || a === b.split(' ')[0];
}

export function meNorm(n) {
  return n === 'Eu' || isMe(n) ? 'Eu' : n;
}

/** Primeiro nome */
export function pnome(w) {
  return String(w).split(' ')[0];
}

/** Participantes na ordem do rodízio, com "Eu" na posição certa */
export function aPeople(a) {
  const l = (a.parts || []).map(meNorm).filter((x, i, ar) => ar.indexOf(x) === i);
  if (a.eu && l.indexOf('Eu') < 0) l.splice(Math.min(Math.max((a.eupos || 1) - 1, 0), l.length), 0, 'Eu');
  return l;
}

/** Quem paga no mês m pela ordem do rodízio */
export function respAuto(a, m) {
  const o = aPeople(cfgFor(a, m));
  if (!o.length) return '';
  return o[(((mIdx(m) - mIdx(a.ini || m)) % o.length) + o.length) % o.length];
}

/** Quem paga no mês m (considera trocas feitas à mão) */
export function respDe(a, m) {
  return meNorm(a.resp && a.resp[m] ? a.resp[m] : respAuto(a, m));
}

/** A assinatura entra nos gastos do mês m? */
export function asAtiva(a, m) {
  return a.ativo !== false && !!a.desde && m >= a.desde && !(a.fim && m >= a.fim);
}

/** Quanto cada um paga da assinatura no mês m */
export function asCalc(a, m) {
  const c = cfgFor(a, m);
  let os = [];
  let r = '';
  if (c.modo === 'rodizio') {
    r = respDe(a, m);
    if (r && r !== 'Eu') os = [{ w: r, v: c.v }];
  } else if (c.modo === 'igual') {
    const pe = aPeople(c);
    if (pe.length) {
      const sh = Math.round((c.v / pe.length) * 100) / 100;
      os = pe.filter((q) => q !== 'Eu').map((q) => ({ w: q, v: sh }));
    }
  }
  const ot = sum(os.map((o) => ({ v: o.v })));
  return { resp: r, os, ot, sua: Math.round((c.v - ot) * 100) / 100, cfg: c };
}

/** Assinaturas como lançamentos do mês m (entram nos gastos fixos) */
export function asTx(m) {
  const out = [];
  (S.assin || []).forEach((a) => {
    if (!asAtiva(a, m)) return;
    const r = asCalc(a, m);
    const c = r.cfg;
    out.push({
      id: 'as:' + a.id + ':' + m, as: a.id, k: 'fixo', date: m + '-' + String(Math.min(c.dia || 1, 28)).padStart(2, '0'), m, d: a.n,
      c: 'Assinaturas', pay: c.cartao || S.defCard || '', par: '', v: c.v, paid: false, os: r.os.length ? r.os : undefined,
    });
  });
  return out;
}

/** Em quantos dias a assinatura cobra (null se não tem dia definido) */
export function nextCharge(a) {
  if (!a.dia) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const y = t.getFullYear();
  const mo = t.getMonth();
  let d = new Date(y, mo, Math.min(a.dia, new Date(y, mo + 1, 0).getDate()));
  if (d < t) d = new Date(y, mo + 1, Math.min(a.dia, new Date(y, mo + 2, 0).getDate()));
  return { dias: Math.round((d - t) / 864e5) };
}

/** Texto do contrato: "contrato de 12 meses: jan/2026 a dez/2026 (faltam 3 meses)" */
export function contrato(a, ym) {
  if (!a.tempo) return 'contrato indeterminado';
  let s = 'contrato de ' + a.tempo + (a.tempo === 1 ? ' mês' : ' meses');
  if (a.cini) {
    const e = mkm(mIdx(a.cini) + a.tempo - 1);
    const f = mIdx(e) - mIdx(ym);
    s += ': ' + lbl(a.cini) + ' a ' + lbl(e) + (f > 0 ? ' (faltam ' + f + (f === 1 ? ' mês' : ' meses') + ')' : f === 0 ? ' (último mês)' : ' (já terminou)');
  }
  return s;
}

/** "jan, fev e mar/2026" */
export function mesesTxt(ms) {
  const ys = {};
  ms.forEach((m) => {
    ys[m.slice(0, 4)] = 1;
  });
  const multi = Object.keys(ys).length > 1;
  const n = ms.map((m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase() + (multi ? '/' + m.slice(2, 4) : ''));
  const t = n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] : n[0];
  return multi ? t : t + '/' + ms[0].slice(0, 4);
}

/** Repasses de assinaturas ainda não recebidos, por pessoa, até o mês atual */
export function devidos() {
  const cur = mesAtual();
  const r = {};
  (S.assin || []).forEach((a) => {
    if (a.ativo === false || !a.desde) return;
    const s = mIdx(a.desde);
    for (let i = s, e = mIdx(cur); i <= e && i - s < 120; i++) {
      const m = mkm(i);
      if (!asAtiva(a, m)) continue;
      asCalc(a, m).os.forEach((o) => {
        if (S.rc[m + '|' + o.w + '|' + a.id]) return;
        const x = (r[o.w] = r[o.w] || { tot: 0, it: [] });
        x.tot = Math.round((x.tot + o.v) * 100) / 100;
        x.it.push({ a: a.n, m, v: o.v });
      });
    }
  });
  return r;
}

/** ["Netflix (jan e fev/2026)", ...] */
export function porAssin(x) {
  const by = {};
  x.it.forEach((i) => {
    (by[i.a] = by[i.a] || []).push(i.m);
  });
  return Object.keys(by).map((k) => k + ' (' + mesesTxt(by[k]) + ')');
}

export function msgPix() {
  return S.me && S.me.pix ? ' Pix: ' + S.me.pix : '';
}

/** Mensagem de cobrança de uma assinatura no mês */
export function mensagemCobranca(a, w, ym) {
  const r = asCalc(a, ym);
  const o = r.os.find((q) => q.w === w);
  if (!o) return null;
  const mes = MN[+ym.split('-')[1] - 1].toLowerCase();
  return (
    'Oi, ' + pnome(w) + '! ' +
    (r.cfg.modo === 'rodizio'
      ? 'Este mês (' + mes + ') é a sua vez de pagar o ' + a.n + ': ' + R(o.v) + '.'
      : 'A sua parte do ' + a.n + ' em ' + mes + ' é ' + R(o.v) + '.') +
    msgPix()
  );
}

/** Mensagem cobrando tudo o que a pessoa deve */
export function mensagemCobrarTudo(w) {
  const x = devidos()[w];
  if (!x) return null;
  return 'Oi, ' + pnome(w) + '! Passando pra lembrar dos repasses das assinaturas que ainda estão pendentes: ' + porAssin(x).join(', ') + '. Total: ' + R(x.tot) + '.' + msgPix();
}

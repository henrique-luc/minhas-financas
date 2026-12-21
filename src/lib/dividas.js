// Funções da página Dívidas: resumo de cada dívida, pagamentos do mês,
// previsão de quando quita e o "acerto" com quem também te deve.
// As que mexem nos dados não chamam commit(): quem chama faz.

import { S } from './store.js';
import { MESES_ATRASO, abatimentos, asAtiva, asCalc, chaveReceber, dividaSaldo, dividaTotal, gruposAReceber, pagamentosDivida, parcelas } from './calc.js';
import { addM, hoje, mIdx, mesAtual, mkm, sum, uid } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;

export const TIPOS = { emp: 'emprestou', parc: 'parcelado', pagou: 'pagou por você' };

export function tipoDe(dv) {
  return dv.parc ? 'parc' : dv.tipo === 'pagou' ? 'pagou' : 'emp';
}

/** Dia "AAAA-MM-DD" do mês m (dia 31 vira o último dia em meses curtos) */
export function diaNoMes(m, dia) {
  const [y, mo] = m.split('-').map(Number);
  return m + '-' + String(Math.min(dia || 1, new Date(y, mo, 0).getDate())).padStart(2, '0');
}

/** Já pagou algo (de verdade, sem contar acerto) no mês m? */
function pagouNoMes(dv, m) {
  return dv.pagamentos.some((p) => p.m === m && !p.ac);
}

/** Quantos pagamentos combinados ainda vêm antes do mês m, a partir do mês atual */
function combinadosAntes(dv, m) {
  let n = 0;
  for (let x = mesAtual(); x < m; x = addM(x, 1)) if (!pagouNoMes(dv, x)) n++;
  return n;
}

/** Mês em que a dívida acaba, pagando o combinado / as parcelas (null = sem previsão) */
export function previsao(dv) {
  const saldo = dividaSaldo(dv);
  if (saldo <= 0.004) return null;
  if (dv.parc) {
    const l = parcelas(dv).filter((x) => !x.pago);
    return l.length ? l[l.length - 1].m : null;
  }
  if (tipoDe(dv) !== 'emp' || !(dv.mensal > 0)) return null;
  const cur = mesAtual();
  const ini = pagouNoMes(dv, cur) ? addM(cur, 1) : cur;
  return addM(ini, Math.ceil(saldo / dv.mensal - 1e-9) - 1);
}

/** Mês em que foi quitada (último pagamento) */
export function quitadaEm(dv) {
  const ms = pagamentosDivida(dv).map((p) => p.m).filter(Boolean).sort();
  if (ms.length) return ms[ms.length - 1];
  // Parcelado cadastrado com todas as parcelas já pagas: acabou no mês da última.
  return dv.parc && dv.parc.ini ? addM(dv.parc.ini, dv.parc.n - 1) : '';
}

export function resumo(dv) {
  const total = r2(dividaTotal(dv));
  const saldo = r2(Math.max(0, dividaSaldo(dv)));
  const pago = r2(Math.max(0, total - saldo));
  return { tipo: tipoDe(dv), total, saldo, pago, pct: total > 0 ? Math.min(100, Math.round((pago / total) * 100)) : 0, quita: previsao(dv) };
}

export const quitada = (dv) => dividaTotal(dv) > 0.004 && dividaSaldo(dv) <= 0.004;

/**
 * O que pagar no mês m, em ordem de dia:
 * [{dv, dia, v, feito, parcela, livre}]. Empréstimo sem valor combinado não entra.
 * livre = "quando puder" (alguém pagou por você, sem combinado): aparece na
 * lista, mas não soma no "Para pagar" do mês.
 */
export function agendaMes(m) {
  const l = [];
  (S.dividas || []).forEach((dv) => {
    const t = tipoDe(dv);
    const saldo = dividaSaldo(dv);
    if (t === 'parc') {
      const x = parcelas(dv).find((p) => p.m === m);
      if (x) l.push({ dv, dia: dv.parc.dia || null, v: x.v, feito: !!x.pago, parcela: x.i });
    } else if (t === 'emp') {
      if (!(dv.mensal > 0) || (dv.itens[0] && dv.itens.map((i) => (i.dt || '').slice(0, 7)).sort()[0] > m)) return;
      const pagoMes = sum(dv.pagamentos.filter((p) => p.m === m && !p.ac));
      if (pagoMes > 0.004) l.push({ dv, dia: dv.dia || null, v: r2(pagoMes), feito: true });
      else {
        const resta = r2(saldo - dv.mensal * combinadosAntes(dv, m));
        if (resta > 0.004) l.push({ dv, dia: dv.dia || null, v: Math.min(dv.mensal, resta), feito: false });
      }
    } else if (saldo > 0.004) {
      l.push({ dv, dia: null, v: r2(saldo), feito: false, livre: true });
    }
  });
  return l.sort((a, b) => (a.dia || 99) - (b.dia || 99));
}

/** Registra o pagamento do item da agenda do mês m */
export function pagar(item, m) {
  const { dv } = item;
  const dt = m === mesAtual() ? hoje() : diaNoMes(m, item.dia);
  const pg = { id: uid(), v: item.v, dt, m };
  if (dv.parc) pg.ps = [m];
  dv.pagamentos.push(pg);
}

/** Registra o pagamento da próxima parcela em aberto (no mês m) */
export function pagarProxima(dv, m) {
  const x = parcelas(dv).find((p) => !p.pago);
  if (!x) return null;
  dv.pagamentos.push({ id: uid(), v: x.v, dt: m === mesAtual() ? hoje() : diaNoMes(m, dv.parc.dia), m, ps: [x.m] });
  return x;
}

/** Paga as últimas k parcelas em aberto de uma vez, pelo valor v (com desconto, se houver) */
export function antecipar(dv, k, v, m) {
  const l = parcelas(dv).filter((p) => !p.pago).slice(-k);
  if (!l.length) return;
  dv.pagamentos.push({ id: uid(), v, dt: m === mesAtual() ? hoje() : diaNoMes(m, dv.parc.dia), m, ps: l.map((x) => x.m) });
}

/** Liga/desliga "lançar a parcela sozinha". Ao desligar, as que já foram lançadas viram pagamentos normais. */
export function alternarAuto(dv) {
  const p = dv.parc;
  if (p.auto) {
    pagamentosDivida(dv).filter((x) => x.auto).forEach((x) => {
      dv.pagamentos.push({ id: uid(), v: x.v, dt: x.dt, m: x.m, ps: x.ps });
    });
    p.auto = false;
  } else {
    p.auto = true;
    p.autoDesde = mesAtual();
  }
}

// ---------------------------------------------------------------------------
// Acerto: a pessoa a quem você deve também te deve (repasses e divididos)
// ---------------------------------------------------------------------------

/** O que a pessoa w ainda te deve: [{key, m, v}] do mais antigo ao mais novo */
export function deveAMim(w) {
  const l = [];
  const cur = mesAtual();
  (S.assin || []).forEach((a) => {
    if (a.ativo === false || !a.desde) return;
    const s = mIdx(a.desde);
    for (let i = s, e = mIdx(cur); i <= e && i - s < 120; i++) {
      const m = mkm(i);
      if (!asAtiva(a, m)) continue;
      asCalc(a, m).os.forEach((o) => {
        if (o.w !== w) return;
        const key = chaveReceber(m, o.w, a.id);
        if (S.rc[key]) return;
        const v = r2(o.v - sum(abatimentos(key)));
        if (v > 0.004) l.push({ key, m, v, as: a.n });
      });
    }
  });
  for (let i = 0; i <= MESES_ATRASO; i++) {
    gruposAReceber(addM(cur, -i)).forEach((g) => {
      if (!g.as && g.w === w && !g.recebido && g.v > 0.004) l.push({ key: g.key, m: g.m, v: g.v });
    });
  }
  return l.sort((a, b) => (a.m < b.m ? -1 : a.m > b.m ? 1 : 0));
}

/** Quanto dá para acertar com a pessoa da dívida (0 = nada) */
export function valorAcerto(dv) {
  if (tipoDe(dv) === 'parc') return { deve: 0, v: 0, l: [] };
  const l = deveAMim(dv.pessoa);
  const deve = r2(sum(l));
  return { deve, v: r2(Math.min(deve, Math.max(0, dividaSaldo(dv)))), l };
}

/**
 * Faz o acerto: abate o que a pessoa te deve (do mais antigo ao mais novo) e
 * desconta o mesmo valor da dívida. Não entra dinheiro nem sai: nada muda no saldo do Mês.
 */
export function acertar(dv, m) {
  const { v, l } = valorAcerto(dv);
  if (v <= 0.004) return 0;
  let falta = v;
  S.ab = S.ab || {};
  l.forEach((x) => {
    if (falta <= 0.004) return;
    const parte = r2(Math.min(x.v, falta));
    (S.ab[x.key] = S.ab[x.key] || []).push({ id: uid(), v: parte, d: 'Acerto da dívida', dt: hoje() });
    falta = r2(falta - parte);
  });
  dv.pagamentos.push({ id: uid(), v, dt: hoje(), m, ac: 1 });
  return v;
}

/**
 * Situação de cada item (empréstimo / pagou por você).
 * Pagamento com `it` vai para aquele item; pagamento sem item (avulso, acerto)
 * quita os itens mais antigos primeiro.
 * Devolve {itens: [{x, pago, falta, quitadoEm, proprio, avulso}], avulsos: [pagamentos sem item]}
 */
export function situacaoItens(dv) {
  const ord = dv.itens.map((x, i) => ({ x, i })).sort((a, b) => ((a.x.dt || '') < (b.x.dt || '') ? -1 : (a.x.dt || '') > (b.x.dt || '') ? 1 : a.i - b.i));
  const l = ord.map(({ x }) => {
    const meus = dv.pagamentos.filter((p) => p.it === x.id).sort((a, b) => ((a.dt || '') < (b.dt || '') ? -1 : 1));
    const pago = r2(Math.min(x.v, sum(meus)));
    const quitadoEm = pago >= x.v - 0.004 && meus.length ? meus[meus.length - 1].dt || '' : '';
    return { x, pago, proprio: pago, avulso: 0, quitadoEm };
  });
  const ids = new Set(dv.itens.map((x) => x.id));
  const avulsos = dv.pagamentos.filter((p) => !p.it || !ids.has(p.it)).sort((a, b) => ((a.dt || '') < (b.dt || '') ? -1 : 1));
  // Sobra de pagamentos com item (pagou mais que o item) também vira avulso.
  let sobraItens = 0;
  l.forEach((s) => {
    sobraItens += Math.max(0, sum(dv.pagamentos.filter((p) => p.it === s.x.id)) - s.x.v);
  });
  const fila = avulsos.map((p) => ({ v: p.v, dt: p.dt || '' }));
  if (sobraItens > 0.004) fila.push({ v: r2(sobraItens), dt: '' });
  let k = 0;
  l.forEach((s) => {
    while (s.x.v - s.pago > 0.004 && k < fila.length) {
      const usa = r2(Math.min(fila[k].v, s.x.v - s.pago));
      s.pago = r2(s.pago + usa);
      s.avulso = r2(s.avulso + usa);
      fila[k].v = r2(fila[k].v - usa);
      if (s.x.v - s.pago <= 0.004) s.quitadoEm = [s.quitadoEm, fila[k].dt].sort().pop() || '';
      if (fila[k].v <= 0.004) k++;
    }
  });
  l.forEach((s) => (s.falta = r2(Math.max(0, s.x.v - s.pago))));
  return { itens: l, avulsos };
}

/** Quanto ainda falta pagar de um item */
export function faltaItem(dv, item) {
  const s = situacaoItens(dv).itens.find((y) => y.x.id === item.id);
  return s ? s.falta : 0;
}

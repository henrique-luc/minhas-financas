// Página Agenda: o que cai em cada dia e quanto deve haver no banco no fim dele. Nada aqui é
// gravado: o calendário se monta com o que já está no app (contas, faturas, entradas, assinaturas,
// dívidas, vale e pessoas), mais os lembretes (lembretes.js).
//
// O saldo usa as mesmas contas do Mês: parte de "No banco hoje" e termina em "Deve terminar com"
// (conta.js). Aqui cada parte só ganha o dia em que acontece:
//   - a fatura sai inteira no vencimento, com o que ainda está previsto nela;
//   - o que passou do dia sem ser pago (ou sem chegar) conta hoje;
//   - o que não tem dia, e o que as pessoas devolvem, conta no último dia do mês;
//   - a estimativa do dia a dia se divide por igual entre os dias que faltam.

import { S } from './store.js';
import { asTx, calc, cfgFor } from './calc.js';
import { baseDaConta, contaNoMes } from './conta.js';
import { agendaMes } from './dividas.js';
import { gastoFixo } from './gastosFixos.js';
import { experimentar, lembretesDoMes, lembretesParaAvisar, adiar, somaDias } from './lembretes.js';
import { aindaPrevisto } from './previsao.js';
import { doBolso, recargaEm, valesAtivos } from './vales.js';
import { R, addM, diaNoMes, hoje, mesAtual, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;
const ehGasto = (t) => t.k === 'fixo' || t.k === 'var';
const noCartao = (t) => S.cards.some((c) => c.n === t.pay);
/** Sai (ou entra) na conta no próprio dia: cartão conta na fatura, e o vale tem o saldo dele */
const naConta = (t) => !ehGasto(t) || (!noCartao(t) && doBolso(t));
/** Quanto um lançamento soma na conta (estorno e dinheiro tirado da meta são negativos: somam) */
const efeito = (t) => (t.k === 'in' ? t.v : -t.v);
const dentro = (dt, m) => (dt < m ? m + '-01' : dt.slice(0, 7) > m ? diaNoMes(m, 31) : dt);

/** Faturas de meses que já passaram e ainda estão em aberto, desde o saldo informado (sem ele, até 3 meses) */
function faturasDeAntes() {
  const cur = mesAtual();
  const base = baseDaConta(cur);
  const l = [];
  for (let m = base && base.m < cur ? base.m : base ? cur : addM(cur, -3); m < cur; m = addM(m, 1)) {
    const { ct } = calc(m, true);
    S.cards.forEach((c) => !S.cp[m + '|' + c.n] && Math.abs(ct[c.n]) > MIN && l.push({ c, m, v: ct[c.n] }));
  }
  return l;
}

/**
 * Tudo o que aparece no mês m: [{ id, tipo, d, det, v, s, feito, dt, b, ... }]
 *   tipo 'entrada' | 'conta' | 'fatura' | 'assin' | 'divida' | 'vale' | 'lem' | 'tx' | 'recebido'
 *   s    'in' (vai entrar), 'sai', 'lem' (lembrete) ou 'info' (o valor já está na fatura ou no vale)
 *   dt   o dia (null = sem dia marcado)
 *   b    quanto ainda vai mexer na conta (0 = nada, ou já mexeu)
 *   antes: 1 = de um mês que já passou: não cabe no calendário, só em "Hoje"
 * e, para os botões: p (previsto), cartao e m (fatura), dv (dívida), x (lembrete).
 */
function itensDoMes(m) {
  const cur = mesAtual();
  const hj = hoje();
  const c = calc(m, true);
  const l = [];
  const por = (x) => l.push({ b: 0, feito: false, det: '', ...x, v: r2(x.v || 0) });
  const futuro = (dt) => m >= cur && dt > hj;
  const noMes = (dt) => dt.slice(0, 7) === m;

  // O que já está anotado: entradas, contas que se repetem e o que tem data que ainda vem
  c.t.forEach((t) => {
    if (t.as || t.lem) return;
    const dt = dentro(t.date, m);
    const vem = futuro(t.date);
    const b = vem && naConta(t) ? efeito(t) : 0;
    if (t.k === 'in') por({ id: t.id, tipo: 'tx', d: t.d, det: vem ? 'já anotado' : 'entrou', v: t.v, s: 'in', dt, b, feito: !vem });
    else if (t.k === 'inv') vem && por({ id: t.id, tipo: 'tx', d: t.d, det: t.v < 0 ? 'volta das metas' : 'vai para as metas', v: Math.abs(t.v), s: t.v < 0 ? 'in' : 'sai', dt, b });
    else if (t.k === 'divpag') por({ id: t.id, tipo: 'tx', d: t.d, det: vem ? 'dívida, já anotado' : 'dívida paga', v: t.v, s: 'sai', dt, b, feito: !vem });
    else if (vem && naConta(t)) por({ id: t.id, tipo: 'tx', d: t.d, det: 'já anotado', v: Math.abs(t.v), s: t.v < 0 ? 'in' : 'sai', dt, b });
  });
  S.tx.forEach((t) => {
    if (ehGasto(t) && t.ef && gastoFixo(t.ef) && !t.pt && noMes(t.date) && !(futuro(t.date) && naConta(t))) {
      por({ id: t.id, tipo: 'tx', d: t.d, det: 'conta paga', v: t.v, s: 'sai', dt: t.date, feito: !futuro(t.date) });
    }
  });

  // O previsto: entradas que se repetem e contas. A cobrança no cartão pode ser de uma fatura mais à frente.
  c.prevLst.forEach((p) => por({ id: 'e' + p.id, tipo: 'entrada', d: p.d, det: 'entrada prevista', v: p.v, s: 'in', dt: p.date, b: m >= cur ? p.v : 0, p }));
  [0, 1, 2].forEach((i) => {
    (i ? calc(addM(m, i), true) : c).gprevLst.forEach((p) => {
      if (p.lem) return;
      const dt = p.sd ? null : p.date;
      const antes = !i && m === cur && dt && dt < m; // cobrança do mês passado que ninguém confirmou
      if (dt ? !noMes(dt) && !antes : i) return;
      const sai = naConta({ k: 'fixo', pay: p.pay });
      por({
        id: 'g' + p.id + i, tipo: 'conta', d: p.d, v: p.v, s: sai ? 'sai' : 'info', dt, b: sai && m >= cur ? -p.v : 0, p, antes: antes ? 1 : undefined,
        det: sai ? (p.so ? 'gasto que vem' : 'conta prevista') : noCartao(p) ? 'prevista na fatura do ' + p.pay : 'prevista no ' + p.pay,
      });
    });
  });

  // Faturas, com o que ainda está previsto nelas
  S.cards.forEach((k) => {
    const prev = m >= cur ? sum(c.gprevLst.filter((p) => p.pay === k.n)) : 0;
    const paga = !!S.cp[m + '|' + k.n];
    const v = c.ct[k.n] + (paga ? 0 : prev);
    if (Math.abs(v) <= MIN && !prev) return;
    por({
      id: 'f' + k.n, tipo: 'fatura', d: k.n, v: Math.abs(v), s: v < 0 ? 'info' : 'sai', dt: k.vc ? diaNoMes(m, k.vc) : null, feito: paga, cartao: k.n, m,
      b: m < cur ? 0 : paga ? -prev : -v,
      det: paga ? 'fatura paga' : v < 0 ? 'crédito, nada a pagar' : 'fatura' + (prev > MIN ? ', com ' + R(prev) + ' ainda previstos' : m > cur ? ', com o que já foi anotado' : ''),
    });
  });
  if (m === cur) faturasDeAntes().forEach((f) => por({ id: 'f' + f.m + f.c.n, tipo: 'fatura', d: f.c.n, det: 'fatura em aberto', v: Math.abs(f.v), s: f.v < 0 ? 'info' : 'sai', dt: diaNoMes(f.m, f.c.vc || 31), b: -f.v, cartao: f.c.n, m: f.m, antes: 1 }));

  // Assinaturas: na fatura só informam; no Pix, saem no dia
  asTx(m).forEach((t) => {
    const { dia } = cfgFor((S.assin || []).find((a) => a.id === t.as), m);
    const sai = naConta(t);
    if (!dia && !sai) return;
    const vem = futuro(t.date);
    por({ id: t.id, tipo: 'assin', d: t.d, det: sai ? 'assinatura' : 'assinatura, já na fatura do ' + t.pay, v: t.v, s: sai ? 'sai' : 'info', dt: diaNoMes(m, dia || 1), b: vem && sai ? -t.v : 0, feito: sai && !vem });
  });

  // Dívidas: o que foi pago e, do mês atual em diante, o que está combinado
  c.dvPag.forEach((p) => {
    const vem = futuro(p.dt || '');
    por({ id: 'p' + p.id, tipo: 'tx', d: p.pessoa, det: vem ? 'dívida, já anotado' : 'dívida paga', v: p.v, s: 'sai', dt: dentro(p.dt || m, m), b: vem ? -p.v : 0, feito: !vem });
  });
  const prev = m >= cur ? aindaPrevisto(m, c) : null;
  if (prev) {
    const combinadas = agendaMes(m).filter((it) => !it.feito && !it.livre);
    combinadas.forEach((it) => por({
      id: 'd' + it.dv.id, tipo: 'divida', d: it.dv.pessoa, det: it.parcela ? 'parcela ' + it.parcela + ' de ' + it.dv.parc.n + (it.dv.parc.auto ? ', entra sozinha no dia' : '') : 'dívida, valor combinado', auto: it.parcela && it.dv.parc.auto ? 1 : undefined,
      v: it.v, s: 'sai', dt: it.dia ? diaNoMes(m, it.dia) : null, b: -it.v, it, m,
    }));
    prev.dividasLst.filter((x) => x.vencidas).forEach((x) => por({ id: 'v' + x.dv.id, tipo: 'divida', d: x.dv.pessoa, det: x.vencidas === 1 ? 'parcela atrasada' : x.vencidas + ' parcelas atrasadas', v: x.v, s: 'sai', dt: null, b: -x.v, antes: 1 }));
  }

  // Quem pagou o que devia, e o dia em que entra o vale
  c.recLst.forEach((g) => por({ id: 'r' + g.key + g.pg, tipo: 'recebido', d: g.w, det: 'te pagou', v: g.v, s: 'in', dt: dentro(g.date || m, m), feito: true }));
  valesAtivos().forEach((vale) => {
    const r = recargaEm(vale, m);
    const dt = diaNoMes(m, r.dia);
    if (r.v > 0 && dt >= vale.sd[0].dt.slice(0, 7)) por({ id: 'vale' + vale.id, tipo: 'vale', d: vale.n, det: 'entra no vale, fora do banco', v: r.v, s: 'in', dt, feito: dt <= hj });
  });

  lembretesDoMes(m).forEach((x) => por({ id: 'l' + x.id + x.vez, tipo: 'lem', d: x.d, det: x.t ? 'lembrete, pago' : 'lembrete', v: x.v, s: 'lem', dt: x.dt, b: !x.feito && m >= cur ? -x.v : 0, feito: x.feito, x }));
  // Os de antes deste mês que ficaram por fazer (os com valor já não contam na previsão do mês)
  if (m === cur) lembretesParaAvisar().filter((x) => x.dt < m).forEach((x) => por({ id: 'l' + x.id + x.vez, tipo: 'lem', d: x.d, det: 'lembrete', v: x.v, s: 'lem', dt: x.dt, x, antes: 1 }));

  return { c, prev, l };
}

const ORDEM = { sai: 0, in: 1, lem: 2, info: 4 };
const ordem = (x) => (x.feito ? 3 : ORDEM[x.s]);

/**
 * O que já mexeu na conta em cada dia do mês m: { dia: valor }. A fatura paga não tem data:
 * vale o vencimento (ou hoje, se ele ainda não chegou).
 */
export function jaMexeu(m, c) {
  const hj = hoje();
  const ate = m === mesAtual() ? hj : diaNoMes(m, 31);
  const r = {};
  const por = (dt, v) => {
    const d = dentro(dt || m, m);
    const dia = +(d > ate ? ate : d).slice(8);
    r[dia] = (r[dia] || 0) + v;
  };
  const vale = (dt) => m < mesAtual() || (dt || '') <= hj;
  c.t.forEach((t) => naConta(t) && vale(t.date) && por(t.date, efeito(t)));
  c.dvPag.forEach((p) => vale(p.dt) && por(p.dt, -p.v));
  c.recLst.forEach((g) => por(g.date, g.v));
  S.cards.forEach((k) => S.cp[m + '|' + k.n] && por(diaNoMes(m, k.vc || 31), -c.ct[k.n]));
  return r;
}

/**
 * O mês m dia por dia:
 *   quando 'passado' | 'atual' | 'futuro'
 *   dias    [{ dia, dt, itens, saldo (no fim do dia, ou null), ap (apertado) }]
 *   atrasados, semDia   itens que passaram do dia sem ser feitos, e os que não têm dia
 *   pessoas [{ w, v, itens, prev }]  quem te deve no mês (prev: a parte dela num gasto ainda previsto)
 *   banco   { ini, hoje?, fim, entra, sai, porDia } ou null, quando a conta não está sendo usada
 *   antes   o mês é de antes de informar o saldo: 'AAAA-MM' em que ele começa a valer
 *   lim     abaixo de quanto o dia é apertado: 10% do que entra no mês, como em Próximos meses
 *   pior    { dia, v } o dia com menos dinheiro, de hoje em diante (num mês que passou, no mês todo)
 *   vazio   nada que venha sozinho: nem conta, nem entrada, nem lembrete
 */
export function agendaDoMes(m) {
  const cur = mesAtual();
  const hj = hoje();
  const quando = m < cur ? 'passado' : m === cur ? 'atual' : 'futuro';
  const { c, prev, l } = itensDoMes(m);
  const n = +diaNoMes(m, 31).slice(8);
  const diaHoje = +hj.slice(8);
  const dias = Array.from({ length: n }, (_, i) => ({ dia: i + 1, dt: diaNoMes(m, i + 1), itens: [], saldo: null, ap: false }));
  l.forEach((x) => x.dt && !x.antes && dias[+x.dt.slice(8) - 1].itens.push(x));
  dias.forEach((d) => d.itens.sort((a, b) => ordem(a) - ordem(b)));

  const atrasados = quando !== 'atual' ? [] : l.filter((x) => !x.feito && x.s !== 'info' && (x.antes || (x.dt && x.dt < hj && x.tipo !== 'vale'))).sort((a, b) => ((a.dt || '') < (b.dt || '') ? -1 : 1));
  const semDia = l.filter((x) => !x.dt && !x.antes && !x.feito);

  const pessoas = [];
  ((prev && prev.voltaLst) || []).forEach((g) => {
    const p = !!g.prev;
    let x = pessoas.find((y) => y.w === g.w && y.prev === p);
    if (!x) pessoas.push((x = { w: g.w, v: 0, itens: [], prev: p }));
    x.v = r2(x.v + g.v);
    x.itens.push(...g.itens.filter((i) => !x.itens.includes(i)));
  });
  pessoas.sort((a, b) => a.prev - b.prev || b.v - a.v);
  const nomes = [...new Set(pessoas.map((p) => p.w))];
  pessoas.sort((a, b) => nomes.indexOf(a.w) - nomes.indexOf(b.w) || a.prev - b.prev);

  const conta = S.contaOff ? null : contaNoMes(m);
  const r = { m, quando, dias, atrasados, semDia, pessoas, banco: null, antes: (conta && conta.antes) || '', lim: 0, pior: null, entra: 0, sai: 0, vazio: !l.length };
  const volta = prev ? prev.volta : 0;
  r.entra = r2(quando === 'passado' ? c.ent + c.ret : sum(l.filter((x) => x.b > 0).map((x) => ({ v: x.b }))) + volta);
  r.sai = r2(quando === 'passado' ? c.out + c.inv : -sum(l.filter((x) => x.b < 0).map((x) => ({ v: x.b }))));
  if (!conta || conta.antes) return r;

  let s = conta.ini;
  const ja = quando === 'futuro' ? {} : jaMexeu(m, c);
  const de = quando === 'futuro' ? 1 : diaHoje; // primeiro dia da previsão
  const ate = quando === 'passado' ? n : quando === 'atual' ? diaHoje - 1 : 0;
  for (let d = 1; d <= ate; d++) dias[d - 1].saldo = r2((s += ja[d] || 0));
  let porDia = 0;
  if (quando === 'passado') dias[n - 1].saldo = conta.fim;
  else {
    const falta = {};
    l.forEach((x) => {
      if (!x.b) return;
      const d = x.antes ? de : x.dt ? Math.max(de, +x.dt.slice(8)) : n;
      falta[d] = (falta[d] || 0) + x.b;
    });
    const resta = quando === 'atual' ? n - diaHoje : n;
    porDia = resta ? prev.dia / resta : 0;
    s = quando === 'atual' ? conta.hoje : conta.ini;
    for (let d = de; d <= n; d++) {
      s += (falta[d] || 0) - (quando === 'futuro' || d > diaHoje ? porDia : 0);
      dias[d - 1].saldo = r2(s);
    }
    dias[n - 1].saldo = conta.fim; // a mesma do Mês, com o que as pessoas devolvem
  }
  r.banco = { ini: conta.ini, hoje: conta.hoje, fim: conta.fim, porDia: r2(porDia) };
  r.lim = r2((sum(c.t.filter((t) => t.k === 'in')) + c.prev) * 0.1);
  const vale = quando === 'atual' ? dias.slice(diaHoje - 1) : dias;
  const pior = vale.reduce((a, d) => (d.saldo < a.saldo - MIN ? d : a));
  r.pior = { dia: pior.dia, v: pior.saldo };
  if (quando !== 'passado') vale.forEach((d) => (d.ap = d.saldo < Math.max(r.lim, 0) - MIN));
  return r;
}

/** O que vem depois do dia dt, até o fim do mês dele e, se for pouco, no começo do seguinte */
export function proximos(r, dt, minimo = 4) {
  const vem = (x) => x.dias.flatMap((d) => d.itens.filter((i) => d.dt > dt && !i.feito && i.s !== 'info'));
  const l = vem(r);
  return l.length >= minimo ? l : l.concat(vem(agendaDoMes(addM(r.m, 1))).slice(0, minimo - l.length));
}

/** A primeira entrada depois do dia (para "no dia 15 entra Salário") */
export function proximaEntrada(r, dia) {
  for (const d of r.dias.slice(dia)) {
    const i = d.itens.filter((x) => x.b > 0).sort((a, b) => b.b - a.b)[0];
    if (i) return { dia: d.dia, d: i.d };
  }
  return null;
}

/** Dias sugeridos para adiar o lembrete x: [{ dt, por }] o dia seguinte, depois do dinheiro que entra e uma semana depois */
export function diasParaAdiar(x) {
  const de = x.dt < hoje() ? hoje() : x.dt;
  const l = [{ dt: somaDias(de, 1), por: 'O dia seguinte' }];
  const entra = x.v > 0 && proximaEntrada(agendaDoMes(de.slice(0, 7)), +de.slice(8));
  if (entra) l.push({ dt: somaDias(diaNoMes(de.slice(0, 7), entra.dia), 1), por: 'Depois de entrar ' + entra.d });
  l.push({ dt: somaDias(de, 7), por: 'Uma semana depois' });
  return l.filter((a, i) => l.findIndex((b) => b.dt === a.dt) === i).sort((a, b) => (a.dt < b.dt ? -1 : 1));
}

/** Como ficaria o dia mais apertado do mês do lembrete x se ele fosse para o dia dt: { dia, v } (null = sem saldo do banco) */
export const seAdiar = (x, dt) => experimentar(() => adiar(x.id, x.vez, dt), () => agendaDoMes(x.dt < mesAtual() ? mesAtual() : x.dt.slice(0, 7)).pior);

/**
 * O que o Windows avisa ao ligar o computador, daqui até o fim do mês que vem: os lembretes e as
 * faturas em aberto. [{ de (a partir de que dia avisa), dt, t, v }] Só texto: o main.js guarda e mostra.
 */
export function avisosDoComputador() {
  const cur = mesAtual();
  const l = [];
  [addM(cur, -1), cur, addM(cur, 1)].forEach((m) => {
    lembretesDoMes(m).forEach((x) => !x.feito && l.push({ de: somaDias(x.dt, -x.av), dt: x.dt, t: x.d, v: x.v > 0 ? R(x.v) : '' }));
    const { ct } = calc(m, true);
    S.cards.forEach((c) => {
      if (!c.vc || !(ct[c.n] > MIN) || S.cp[m + '|' + c.n]) return;
      const dt = diaNoMes(m, c.vc);
      l.push({ de: somaDias(dt, -1), dt, t: 'Fatura do ' + c.n, v: R(ct[c.n]) });
    });
  });
  const desde = somaDias(hoje(), -7);
  return l.filter((x) => x.dt >= desde).sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0));
}

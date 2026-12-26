// O prêmio do cartão fidelidade: a pessoa escolhe o que ganha e com quantos carimbos do ano.
//
// S.premio[AAAA] = { n, q, v?, uso?, gv?, lan? }
//   n = o que ganha; q = quantos carimbos; v = quanto pode custar (só um lembrete)
//   uso = data em que foi usado; gv = quanto custou; lan = id do gasto anotado no Mês
// S.premioNao = AAAA em que a pessoa disse "Agora não": o convite só volta no ano seguinte.

import { S } from './store.js';
import { cartaoDoAno } from './fidelidade.js';
import { mesDaCompra } from './faturas.js';
import { apagarLancamento } from './lixeira.js';
import { mesAtual, uid } from './util.js';

const OPCOES = [6, 8, 10, 12];
const MINIMO = 3; // com menos carimbos possíveis no ano, o convite já é para o ano seguinte

const anoAtual = () => mesAtual().slice(0, 4);
export const anoSeguinte = (y) => String(+y + 1);
export const premioDe = (y) => (S.premio || {})[y] || null;

const ARTIGO = /^(um|uma|uns|umas|o|a|os|as)\s/i;
/** O nome do prêmio no meio da frase: "Um jantar" vira "um jantar"; "PlayStation" fica como está */
export const noMeio = (n) => (ARTIGO.test(n) ? n[0].toLowerCase() + n.slice(1) : n);
/** "para um jantar", ou "para o prêmio: Jantar" quando o nome não começa com artigo */
export const paraOPremio = (n) => (ARTIGO.test(n) ? 'para ' + noMeio(n) : 'para o prêmio: ' + n);

/** Os meses do ano que ainda podem dar carimbo: o atual, os que vêm e os que falta conferir */
const queRestam = (c) => c.meses.filter((x) => x.estado === 'aberto' || x.estado === 'futuro' || x.estado === 'conferir').length;

/**
 * O que mostrar embaixo do cartão do ano y (null = nada): { y, p, estado, carimbos, restam, falta, ... }
 *   convite   nenhum prêmio ainda; para = ano que dá para escolher (o seguinte, se este está no fim)
 *   marcado   o prêmio já é o do ano seguinte (o y é o dele)
 *   andando   falta carimbo, e ainda dá tempo
 *   apertado  neste ano não dá mais tempo; faltou = o ano acabou. levar: 1 = dá para levar para o ano seguinte
 *   liberado  juntou os carimbos (em = o mês do último); usado
 */
export function premioNoCartao(y, c = cartaoDoAno(y)) {
  const este = y === anoAtual();
  const restam = queRestam(c);
  const p = premioDe(y);
  const prox = anoSeguinte(y);
  const x = { y, p, carimbos: c.carimbos, restam };
  if (p) {
    const falta = Math.max(0, p.q - c.carimbos);
    if (p.uso) {
      const t = p.lan && S.tx.find((q) => q.id === p.lan); // o gasto pode ter sido corrigido no lápis
      return { ...x, estado: 'usado', falta: 0, custou: t ? t.v : p.gv || 0 };
    }
    if (!falta) return { ...x, estado: 'liberado', falta, em: c.meses.filter((q) => q.estado === 'azul')[p.q - 1].m };
    if (falta <= restam) return { ...x, estado: 'andando', falta };
    return { ...x, estado: este ? 'apertado' : 'faltou', falta, levar: prox >= anoAtual() && !premioDe(prox) ? 1 : 0 };
  }
  if (!este) return null;
  if (premioDe(prox)) return { ...x, y: prox, p: premioDe(prox), estado: 'marcado', falta: premioDe(prox).q };
  if (S.premioNao === y) return null;
  return { ...x, estado: 'convite', falta: 0, para: c.carimbos + restam >= MINIMO ? y : prox };
}

/**
 * Quantos carimbos dá para pedir no ano y: { opcoes (até 4), max, sugerido }. Só o que ainda dá
 * para juntar; q = o que já estava escolhido, que continua na lista.
 */
export function opcoesDeCarimbos(y, q) {
  const c = cartaoDoAno(y);
  const tem = y > anoAtual() ? 0 : c.carimbos;
  const max = y > anoAtual() ? 12 : tem + queRestam(c);
  let l = OPCOES.filter((n) => n > tem && n < max).concat(max);
  if (max < OPCOES[0]) l = Array.from({ length: max - tem }, (_, i) => tem + 1 + i);
  if (q && !l.includes(q)) l.push(q);
  l.sort((a, b) => a - b);
  while (l.length > 4) l.splice(l[0] === q ? 1 : 0, 1);
  return { opcoes: l, max, sugerido: q || (l.includes(10) ? 10 : l[l.length - 1]) };
}

export function salvarPremio(y, { n, q, v }) {
  const p = { ...premioDe(y), n, q };
  if (v > 0) p.v = v;
  else delete p.v;
  S.premio = { ...S.premio, [y]: p };
}

export function tirarPremio(y) {
  S.premio = { ...S.premio };
  delete S.premio[y];
}

/** O mesmo prêmio passa a valer no cartão do ano seguinte. Devolve a função que desfaz. */
export function levarPremio(y) {
  const { n, q, v } = premioDe(y);
  const antes = S.premio;
  const dados = S;
  tirarPremio(y);
  salvarPremio(anoSeguinte(y), { n, q, v });
  return () => {
    if (S !== dados) return false; // um backup foi restaurado nesse meio-tempo
    S.premio = antes;
    return true;
  };
}

/** Marca como usado. Com gasto ({ c, pay }), anota também no Mês e devolve o mês em que ele entrou. */
export function usarPremio(y, { dt, v, gasto }) {
  const p = { ...premioDe(y), uso: dt };
  if (v > 0) p.gv = v;
  let m = '';
  if (gasto) {
    m = mesDaCompra(gasto.pay, dt);
    p.lan = uid();
    S.tx.push({ id: p.lan, k: 'var', date: dt, m, d: p.n, c: gasto.c, pay: gasto.pay, par: '', v, paid: false });
  }
  S.premio = { ...S.premio, [y]: p };
  return m;
}

/** O prêmio volta a ficar liberado, e o gasto dele sai do Mês. Devolve { gasto, desfazer }. */
export function desfazerUso(y) {
  const era = premioDe(y);
  const dados = S;
  const volta = era.lan ? apagarLancamento(era.lan) : null;
  const { n, q, v } = era;
  S.premio = { ...S.premio, [y]: { n, q, ...(v ? { v } : {}) } };
  return {
    gasto: !!volta,
    desfazer: () => {
      if (S !== dados || !premioDe(y)) return false;
      if (volta) volta();
      S.premio = { ...S.premio, [y]: era };
      return true;
    },
  };
}

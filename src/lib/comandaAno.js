// A comanda do ano: como o ano fechou, em um papel só. Em janeiro ela abre pelo botão da comanda
// de dezembro; depois, pelo "Ver comanda" da página Ano. As contas são as da página Ano
// (painelAno), do cartão fidelidade e das metas. Só LÊ os dados.

import { S } from './store.js';
import { painelAno } from './ano.js';
import { calc } from './calc.js';
import { fechamento } from './coado.js';
import { cartaoDoAno } from './fidelidade.js';
import { acharMeta, situacao } from './metas.js';
import { mesAtual, sum } from './util.js';

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;
const MESES_COMPARAR = 3; // "Gastou menos em" só compara anos com pelo menos isto de meses fechados
const MENOS_MINIMO = 10; // e só quando a diferença passa de R$ 10 por mês

/** O ano y já acabou e teve algum mês usado */
export function temComandaDoAno(y, c = cartaoDoAno(y)) {
  return y < mesAtual().slice(0, 4) && c.meses.some((x) => x.estado !== 'vazio');
}

/** Quantos meses seguidos no azul até dezembro */
function fimNoAzul(meses) {
  let n = 0;
  while (n < 12 && meses[11 - n].estado === 'azul') n++;
  return n;
}

/**
 * A comanda do ano y (null = o ano não acabou ou não teve nada):
 *   entrou, voltou, gastos, dividas, saiu, guardou, metas (nomes), vale, sobra, xicara { pct, modo, base }
 *   media (quanto sobrou por mês), antes { y, dif } (comparação da média com o ano anterior)
 *   cartao (cartaoDoAno), fim (meses seguidos no azul até dezembro), primeiros [de, ate] = começou a usar no ano
 *   maior { c, v, med } = onde mais gastou (só a sua parte, sem o vale)
 *   melhor { m, v }, cheias [{ n, v }] (metas), quitadas [{ pessoa, m }], menos { c, v } (R$ por mês a menos)
 *   conferir = meses com conta prevista sem confirmar
 */
export function comandaDoAno(y) {
  const cartao = cartaoDoAno(y);
  if (!temComandaDoAno(y, cartao)) return null;
  const p = painelAno(y);
  const meu = painelAno(y, true);
  const meses = cartao.meses.map((x) => calc(x.m, true));
  const soma = (f) => r2(meses.reduce((s, c) => s + f(c), 0));
  const entrou = soma((c) => c.ent);
  const voltou = soma((c) => c.ret);
  const gastos = soma((c) => sum(c.sp) - c.vale);
  const dividas = soma((c) => c.dvOut);
  const sobra = r2(p.sobra);
  const total = entrou > MIN ? entrou : voltou;
  const inv = meses.flatMap((c) => c.t.filter((t) => t.k === 'inv' && t.v > 0));

  const usados = cartao.meses.filter((x) => x.estado !== 'vazio');
  const comecou = usados[0].m.slice(5) !== '01' && cartaoDoAno(String(+y - 1)).meses.every((x) => x.estado === 'vazio');
  const melhor = usados.length > 1 ? usados.reduce((a, b) => (b.v > a.v ? b : a)) : null;

  const cats = meu.cats.map((c) => ({ c: c.k, v: r2(c.v - c.vale), med: r2((c.v - c.vale) / (meu.nMed || 1)), dif: c.medAnt ? r2(c.medAnt - c.med) : 0 }));
  const maior = cats.filter((c) => c.v > MIN).sort((a, b) => b.v - a.v)[0] || null;
  const compara = meu.nMed >= MESES_COMPARAR && meu.medAnt && meu.medAnt.n >= MESES_COMPARAR;
  const menos = compara ? cats.filter((c) => c.dif >= MENOS_MINIMO).sort((a, b) => b.dif - a.dif)[0] : null;

  return {
    y, entrou, voltou, gastos, dividas, saiu: r2(gastos + dividas), guardou: soma((c) => c.inv), vale: soma((c) => c.vale), sobra,
    metas: [...new Set(inv.map((t) => (acharMeta(t.meta) || {}).n || ''))],
    xicara: sobra > MIN && total > MIN ? { modo: '', pct: Math.min(100, (sobra / total) * 100), base: entrou > MIN ? '' : 'metas' } : { modo: 'seca', pct: 0, base: '' },
    media: r2(p.med.res),
    antes: p.medAnt ? { y: String(+y - 1), dif: r2(p.med.res - p.medAnt.res) } : null,
    cartao, fim: fimNoAzul(cartao.meses),
    primeiros: comecou ? [usados[0].m, usados[usados.length - 1].m] : null,
    maior,
    melhor: melhor && melhor.v > MIN ? { m: melhor.m, v: melhor.v } : null,
    cheias: S.goals.filter((g) => g.t > 0 && situacao(g).chegouEm.slice(0, 4) === y).map((g) => ({ n: g.n, v: g.t })),
    quitadas: p.dividas.quitadas,
    menos: menos ? { c: menos.c, v: menos.dif } : null,
    conferir: usados.filter((x) => (fechamento(x.m) || { falta: [] }).falta.length).map((x) => x.m),
  };
}

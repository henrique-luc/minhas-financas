// Busca do Mês: no mês aberto ou em todos os meses.

import { S } from './store.js';
import { asAtiva, cfgFor, ehAnual, gruposAReceber, ofs, pagamentosDivida } from './calc.js';
import { addM, mesAtual, norm } from './util.js';

/**
 * Devolve acha(textos, valor): combina com um pedaço de qualquer texto (sem ligar para acento
 * ou maiúscula) ou com o valor. "89,9" acha 89,90; "89" acha de 89,00 a 89,99.
 */
export function filtroBusca(busca) {
  const b = norm(busca);
  if (!b) return () => true;
  const n = b.replace(/^r\$/, '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(/\.(?=\d{1,2}$)/, ',');
  const valor = /^\d+(,\d{0,2})?$/.test(n) ? n : '';
  const bate = (v) => {
    const t = Math.abs(v).toFixed(2).replace('.', ',');
    return valor.includes(',') ? t.startsWith(valor) : t.split(',')[0] === valor;
  };
  return (textos, v) => norm(textos.filter(Boolean).join(' ')).includes(b) || (!!valor && v != null && bate(v));
}

/** Textos de um lançamento que a busca olha */
export const textosTx = (t) => [t.d, t.est && 'estorno', t.c, t.pay, ...ofs(t).map((o) => o.w)];
export const tituloRecebido = (g) => (g.as ? g.nomes.join(', ') + ' (' + g.w + ')' : 'Recebido de ' + g.w);
export const nomePagamento = (x) => (x.parc ? '' : 'Pagamento para ') + x.pessoa;

/**
 * O que combina fora do mês `fora`: { meses: [{ m, itens }] do mais novo ao mais antigo, assin }.
 * Item: { id, data, v, t } (lançamento) ou { id, data, v, d, tag } (recebido de alguém, dívida paga).
 * A assinatura aparece uma vez, com as cobranças até o mês atual: { a, n, v, total }.
 */
export function buscarTudo(busca, fora) {
  const acha = filtroBusca(busca);
  const M = {};
  const por = (m, x) => m !== fora && (M[m] = M[m] || []).push(x);

  S.tx.forEach((t) => acha(textosTx(t), t.v) && por(t.m || t.date.slice(0, 7), { id: t.id, data: t.date, v: t.v, t }));

  const meses = new Set(Object.keys(S.rc).filter((k) => S.rc[k]).map((k) => k.slice(0, 7)));
  meses.forEach((m) =>
    gruposAReceber(m).forEach((g) => {
      g.pgs.forEach((p) => {
        if (acha([tituloRecebido(g), g.w, ...g.nomes], p.v)) por(p.m, { id: 'rc' + g.key + p.id, data: p.dt, v: p.v, d: tituloRecebido(g), tag: 'recebido' });
      });
    })
  );

  (S.dividas || []).forEach((dv) =>
    pagamentosDivida(dv).forEach((p) => {
      const d = nomePagamento({ parc: !!dv.parc, pessoa: dv.pessoa });
      if (!p.ac && acha([d], p.v)) por(p.m, { id: 'dv' + dv.id + p.id, data: p.dt || '', v: p.v, d, tag: 'dívida' });
    })
  );

  const cur = mesAtual();
  const assin = [];
  (S.assin || []).forEach((a) => {
    if (a.ativo === false || !a.desde || !acha([a.n, 'Assinaturas', a.cartao || S.defCard, ...(a.parts || [])], a.v)) return;
    let n = 0;
    let total = 0;
    for (let m = a.desde; m <= cur; m = addM(m, 1)) {
      if (!asAtiva(a, m)) continue;
      n++;
      total += cfgFor(a, m).v;
    }
    assin.push({ a, n, v: cfgFor(a, cur).v, total, anual: ehAnual(cfgFor(a, cur)) });
  });

  return {
    meses: Object.keys(M).sort().reverse().map((m) => ({ m, itens: M[m].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0)) })),
    assin,
  };
}

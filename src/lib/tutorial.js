// Primeiros passos de quem começa e a explicação de cada página.
//
// S.tut = { e, nao, pag, rever }
//   e: 'passos' = as etapas estão no alto do Mês, no lugar da jornada; 'fim' = terminou ou pulou.
//   nao: { cartao: 1, contas: 1 } = etapas que a pessoa disse que não usa.
//   pag: { mes: 1, metas: 1… } = páginas que já se explicaram. Sem `pag`, nenhuma se explica sozinha.
//   rever: 1 = abriu de novo por Ajustes ou pelo menu Ajuda, com tudo já feito.
// Quem já usava o app não tem S.tut: nada abre sozinho.
//
// Uma etapa está feita quando o dado existe, por qualquer caminho que a pessoa tenha usado.

import { S } from './store.js';
import { VERSAO_ATUAL } from './novidades.js';

export const PASSOS = ['nome', 'cartao', 'entrada', 'contas', 'gasto'];

const tem = (l) => (l || []).length > 0;

/** Ninguém anotou nada ainda? (o nome sozinho não conta) */
export function semNada() {
  return ![S.tx, S.cards, S.vales, S.assin, S.dividas, S.goals, S.lista, S.entFixas, S.gasFixos, S.conta, S.lembretes].some(tem);
}

/** Primeira vez que o app abre: liga os primeiros passos. Devolve true se é mesmo a primeira vez. */
export function comecar() {
  if (S.tut || S.nov || !semNada()) return false;
  S.tut = { e: 'passos', pag: {} };
  S.nov = VERSAO_ATUAL; // para quem começa, nada é novidade
  return true;
}

export function passoFeito(p) {
  if (S.tut && S.tut.nao && S.tut.nao[p]) return true;
  if (p === 'nome') return !!(S.me && S.me.nome);
  if (p === 'cartao') return tem(S.cards) || tem(S.vales);
  if (p === 'entrada') return tem(S.entFixas) || S.tx.some((t) => t.k === 'in');
  if (p === 'contas') return (S.gasFixos || []).some((e) => !e.so);
  return S.tx.some((t) => t.k === 'var' || t.k === 'fixo');
}

/** A primeira etapa que falta, ou null quando todas estão feitas */
export const proximoPasso = () => PASSOS.find((p) => !passoFeito(p)) || null;

export const emPassos = () => !!S.tut && S.tut.e === 'passos';

/** "Não uso cartão", "Não tenho" */
export function naoUso(p) {
  S.tut.nao = { ...S.tut.nao, [p]: 1 };
}

/** Abre as etapas de novo (Ajustes e menu Ajuda) */
export function reverPassos() {
  S.tut = { ...S.tut, e: 'passos' };
  if (proximoPasso()) delete S.tut.rever;
  else S.tut.rever = 1;
}

/** Fecha as etapas no fim. O Mês já se explicou no último quadro. */
export function terminarPassos() {
  S.tut = { ...S.tut, e: 'fim' };
  delete S.tut.rever;
  if (S.tut.pag) S.tut.pag = { ...S.tut.pag, mes: 1 };
}

/** "Pular": nada mais aparece sozinho */
export function pularTutorial() {
  terminarPassos();
  delete S.tut.pag;
}

/** Primeira visita à página? No Mês, só depois das etapas. */
export function seExplica(pagina) {
  return !!(S.tut && S.tut.pag && !S.tut.pag[pagina]) && !(pagina === 'mes' && emPassos());
}

export function jaExplicou(pagina) {
  if (S.tut && S.tut.pag) S.tut.pag = { ...S.tut.pag, [pagina]: 1 };
}

/** As páginas voltam a se explicar, uma vez cada (menos a que está aberta) */
export function explicarDeNovo(aberta) {
  S.tut = { e: 'fim', ...S.tut, pag: { [aberta]: 1 } };
}

/** "Oi, Ana! Café na mão?" Nome comprido vira só o primeiro. */
export function saudacao() {
  const nome = ((S.me && S.me.nome) || '').trim();
  const curto = nome.length > 20 ? nome.split(/\s+/)[0].slice(0, 20) : nome;
  return 'Oi' + (curto ? ', ' + curto : '') + '! Café na mão? Então vamos ao mês.';
}

// Onde os dados do app ficam guardados.
//
// Tudo fica no localStorage, na chave "fin_v1" (a mesma que o main.js usa para
// os backups). O FORMATO DOS DADOS É O MESMO da versão antiga (HTML puro), então
// quem atualizar o programa continua com tudo como estava.
//
// Como funciona: o objeto `S` guarda todos os dados. As telas alteram `S` e
// chamam `commit()`, que salva e avisa o React para redesenhar a tela.

import { useSyncExternalStore } from 'react';
import { PALETA, arrumarData, uid, fd, sum, mesAtual, norm } from './util.js';

// Mesma chave usada no main.js (constante CHAVE). Se mudar aqui, mude lá.
export const CHAVE = 'fin_v1';

export const CATEGORIAS_INICIAIS = [
  'Moradia', 'Supermercado', 'Combustível', 'Restaurantes / Bares', 'Assinaturas',
  'Luz', 'Água', 'Internet', 'Telefone', 'Seguro', 'Saúde', 'Educação', 'Lazer',
  'Viagem', 'Presentes', 'Roupas', 'Outros',
];

// Dados de quem abre o app pela primeira vez.
const SEED = { tx: [], cp: {}, cards: [], cats: CATEGORIAS_INICIAIS, mae: [], lista: [], str: [], proj: [] };

/** Os dados do app. Sempre leia por aqui (o valor muda quando um backup é restaurado). */
export let S = null;

let versao = 0;
const ouvintes = new Set();

export function save() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(S));
  } catch {
    // sem espaço ou sem acesso: não há o que fazer aqui
  }
}

/** Salva e redesenha a tela. Chame depois de alterar `S`. */
export function commit() {
  save();
  versao++;
  ouvintes.forEach((f) => f());
}

/** Faz o componente redesenhar quando os dados mudam. */
export function useDados() {
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => versao
  );
  return S;
}

/** Troca todos os dados (usado pelo "Restaurar" backup). */
export function substituirDados(novo) {
  migrar(novo);
  S = novo;
  commit();
}

// Ajustes nos dados salvos por versões antigas do app. Mantidos iguais aos da
// versão antiga para que dados antigos continuem abrindo do mesmo jeito.
function migrar(S) {
  S.tx = S.tx || [];
  // Datas com o ano digitado pela metade (0026 em vez de 2026) saíam fora de ordem.
  S.tx.forEach((t) => {
    if (/^00\d\d-/.test(t.date || '')) t.date = arrumarData(t.date) || t.date;
  });
  S.goals = S.goals || [];
  S.goals.forEach((g) => {
    g.dep = g.dep || [];
  });
  S.ig = S.ig || {};
  if (!S.seeded) {
    S.mae = SEED.mae;
    S.lista = SEED.lista;
    S.str = SEED.str;
    S.seeded = 1;
  }
  S.cards = (S.cards || []).map((c, i) => (typeof c !== 'string' ? c : { n: c, c: PALETA[i % PALETA.length] }));
  if (!(S.seedV >= 2)) {
    S.tx = S.tx.filter((t) => !/^[sz]\d{3,4}$/.test(t.id)).concat(SEED.tx);
    S.cp = Object.assign(S.cp || {}, SEED.cp);
    S.seedV = 2;
  }
  if (S.seedV === 2) S.seedV = 3;
  S.cp = S.cp || {};
  S.cats = S.cats || SEED.cats.slice();
  S.rc = S.rc || {};
  if (!S.dividas) {
    // Versões antigas guardavam a dívida com a mãe em S.mae (itens "pagar").
    const pg = (S.mae || []).filter((x) => x.t === 'pagar');
    const pagos = pg.filter((x) => x.paid);
    S.dividas = pg.length
      ? [{
          id: uid(),
          pessoa: 'Mãe',
          itens: pg.map((x) => ({ id: uid(), d: x.d, v: x.v, dt: fd(new Date()) })),
          pagamentos: pagos.length ? [{ id: uid(), v: sum(pagos), dt: fd(new Date()), m: mesAtual() }] : [],
        }]
      : [];
  }
  // O mesmo acerto do ano nas dívidas (itens, pagamentos e primeira parcela).
  const ano = (o, k) => {
    if (!/^00\d\d-/.test(o[k] || '')) return;
    const c = arrumarData((o[k] + '-01').slice(0, 10));
    if (c) o[k] = c.slice(0, o[k].length);
  };
  S.dividas.forEach((dv) => {
    (dv.itens || []).forEach((i) => ano(i, 'dt'));
    (dv.pagamentos || []).forEach((p) => {
      ano(p, 'dt');
      ano(p, 'm');
      (p.ps || []).forEach((_, i) => ano(p.ps, i));
    });
    if (dv.parc) ano(dv.parc, 'ini');
  });
  // E nas datas de recebimento dos divididos.
  Object.keys(S.rc || {}).forEach((k) => typeof S.rc[k] === 'string' && ano(S.rc, k));
  S.lista = S.lista || [];
  S.str = S.str || [];
  if (!S.assin) {
    // Versões antigas tinham "streamings" (S.str) com um nome por mês.
    S.assin = S.str.map((s) => {
      const rp = {};
      const nm = {};
      let first = '';
      (s.who || []).forEach((w, i) => {
        w = (w || '').trim();
        if (w) {
          const mm = '2026-' + String(i + 1).padStart(2, '0');
          rp[mm] = w;
          nm[w] = 1;
          if (!first) first = mm;
        }
      });
      return {
        id: s.id, n: s.n, v: s.v, cartao: '', dia: null, vagas: /spotify/i.test(s.n) ? 6 : 0, modo: 'rodizio',
        eu: false, parts: Object.keys(nm), ini: first || '2026-01', desde: '2027-01', resp: rp, ativo: true,
      };
    });
  }
}

/** Lançamentos chamados "Mãe" em "Guardar e investir" (versões antigas usavam assim para dívidas). */
export function lancamentosMaeComoInvestimento() {
  return S.tx.filter((t) => t.k === 'inv' && norm(t.d) === 'mae');
}

function carregar() {
  let dados = null;
  try {
    dados = JSON.parse(localStorage.getItem(CHAVE));
  } catch {
    dados = null;
  }
  dados = dados || { tx: [], cp: {}, goals: [], ig: {}, cards: [] };
  migrar(dados);
  return dados;
}

S = carregar();
save();

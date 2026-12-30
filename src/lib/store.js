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

/**
 * Os dados salvos não abriram ({ motivo: 'estragado', texto }) ou sumiram
 * ({ motivo: 'vazio' }). Enquanto isso não for resolvido (veja ui/Recuperar.jsx),
 * nada é gravado, para não passar por cima do que ainda dá para salvar.
 */
export let recuperacao = null;

/** Última gravação que falhou ({ cheio }) ou null. O aviso fica em ui/AvisoSalvar.jsx. */
export let falhaSalvar = null;

/** No celular, cada gravação vai também para um arquivo do app (celular/src/guardar.js): f(texto, gravou no localStorage). */
let depoisDeSalvar = null;
export function quandoSalvar(f) {
  depoisDeSalvar = f;
}

function avisar() {
  versao++;
  ouvintes.forEach((f) => f());
}

/** Grava os dados. Devolve false se não conseguiu (a tela mostra o aviso sozinha). */
export function save() {
  if (recuperacao) return false;
  let falha = null;
  const texto = JSON.stringify(S);
  try {
    localStorage.setItem(CHAVE, texto);
  } catch (erro) {
    falha = { cheio: !!erro && erro.name === 'QuotaExceededError' };
  }
  if (depoisDeSalvar) depoisDeSalvar(texto, !falha);
  const mudou = !falha !== !falhaSalvar;
  if (mudou) {
    falhaSalvar = falha;
    avisar();
  }
  return !falha;
}

/** Salva e redesenha a tela. Chame depois de alterar `S`. */
export function commit() {
  save();
  avisar();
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

/** Sai da recuperação com os dados da cópia escolhida ou, sem nada, com o app vazio. */
export function recuperar(novo) {
  if (novo) migrar(novo);
  const { texto } = recuperacao || {};
  recuperacao = null;
  if (novo) S = novo;
  commit();
  if (!texto) return;
  try {
    localStorage.setItem(CHAVE + '_estragado', texto);
  } catch {
    // sem espaço: no programa instalado ele já está na pasta das cópias
  }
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
  guardarRecebidos(S);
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

/**
 * Até a 2.16 o "recebido" valia por tudo o que a pessoa tivesse no mês, até o que fosse dividido depois
 * de ela pagar. Agora ele guarda o que foi pago (src/lib/recebidos.js): o que já estava marcado vira um
 * pagamento com os gastos de agora, e os números continuam os mesmos. As assinaturas (chave com três
 * partes) continuam só com a marca.
 */
function guardarRecebidos(S) {
  S.rcPg = S.rcPg || {};
  Object.keys(S.rcPg).forEach((k) => {
    const u = S.rcPg[k][S.rcPg[k].length - 1];
    if (!u || S.rc[k] !== (u.dt || true)) delete S.rcPg[k]; // desmarcado, ou marcado de novo, numa versão antiga
  });
  const marcas = Object.keys(S.rc).filter((k) => S.rc[k] && k.split('|').length === 2 && !S.rcPg[k]);
  if (!marcas.length) return;
  const partes = {};
  S.tx.forEach((t) => {
    if ((t.k !== 'fixo' && t.k !== 'var') || t.est) return;
    (t.os || (t.o ? [t.o] : [])).forEach((o) => {
      const k = (t.m || (t.date || '').slice(0, 7)) + '|' + o.w;
      const it = (partes[k] = partes[k] || {});
      it[t.id] = Math.round(((it[t.id] || 0) + o.v) * 100) / 100;
    });
  });
  marcas.forEach((k) => {
    const it = partes[k];
    const mes = S.rcMes && S.rcMes[k];
    if (!it) {
      // Sem nenhum gasto, a marca não aparecia em lugar nenhum: se ficasse, o próximo já nasceria pago.
      S.rc[k] = false;
      if (mes) delete S.rcMes[k];
      return;
    }
    const deve = Object.values(it).reduce((s, v) => s + v, 0) - sum((S.ab && S.ab[k]) || []);
    S.rcPg[k] = [{ id: uid(), dt: typeof S.rc[k] === 'string' ? S.rc[k] : '', m: mes || k.slice(0, 7), v: Math.max(0, Math.round(deve * 100) / 100), it }];
  });
}

/** Lançamentos chamados "Mãe" em "Guardar e investir" (versões antigas usavam assim para dívidas). */
export function lancamentosMaeComoInvestimento() {
  return S.tx.filter((t) => t.k === 'inv' && norm(t.d) === 'mae');
}

function carregar() {
  let texto = null;
  try {
    texto = localStorage.getItem(CHAVE);
  } catch {
    // sem acesso: o save() logo abaixo também falha e a tela avisa
  }
  if (texto !== null) {
    try {
      const dados = JSON.parse(texto);
      if (!dados || typeof dados !== 'object' || (dados.tx && !Array.isArray(dados.tx))) throw new Error('formato inesperado');
      migrar(dados);
      return dados;
    } catch {
      recuperacao = { motivo: 'estragado', texto };
    }
  } else if (typeof window !== 'undefined' && window.coffree && window.coffree.copiaBoa) {
    // Primeira vez que abre, ou os dados sumiram? Só a pasta das cópias sabe dizer.
    recuperacao = { motivo: 'vazio' };
  }
  const dados = { tx: [], cp: {}, goals: [], ig: {}, cards: [] };
  migrar(dados);
  return dados;
}

S = carregar();
save();

// Cartão fidelidade (página Ano): um carimbo por mês que fechou no azul, 12 por ano.
// O carimbo só sai quando não falta confirmar nada, igual ao da comanda (fechamento() em coado.js).
//
// S.carimbo = 'AAAA-MM': último carimbo já visto no cartão. Um mais novo que ele cai no
//   cartão com a animação ('0' = nenhum ainda). Sem o campo, o que já passou não anima.

import { S } from './store.js';
import { fechamento } from './coado.js';
import { addM, mesAtual } from './util.js';

/** Como o mês está no cartão: { m, estado, v }. v = quanto sobrou (negativo = faltou) */
function casa(m) {
  const atual = mesAtual();
  if (m > atual) return { m, estado: 'futuro', v: 0 };
  if (m === atual) return { m, estado: 'aberto', v: 0 };
  const f = fechamento(m);
  if (!f || !f.usado) return { m, estado: 'vazio', v: 0 }; // antes de usar o app, ou sem nada anotado
  if (f.selo) return { m, estado: 'azul', v: f.sobra };
  // No vermelho só muda se ainda falta confirmar uma entrada.
  const podeMudar = f.sobra > -0.004 || f.falta.some((p) => p.entra);
  return { m, estado: podeMudar ? 'conferir' : 'vermelho', v: f.sobra };
}

/**
 * O cartão do ano y: { meses (12 casas), carimbos, fechados, melhor: { n, de, ate } | null, cheio }
 * fechados = meses que já têm resultado (os que falta conferir ficam de fora)
 */
export function cartaoDoAno(y) {
  const meses = Array.from({ length: 12 }, (_, i) => casa(y + '-' + String(i + 1).padStart(2, '0')));
  let seq = 0;
  let melhor = null;
  meses.forEach((x, i) => {
    seq = x.estado === 'azul' ? seq + 1 : 0;
    if (seq > 1 && (!melhor || seq > melhor.n)) melhor = { n: seq, de: meses[i - seq + 1].m, ate: x.m };
  });
  const carimbos = meses.filter((x) => x.estado === 'azul').length;
  return { meses, carimbos, fechados: carimbos + meses.filter((x) => x.estado === 'vermelho').length, melhor, cheio: carimbos === 12 };
}

/** O carimbo do mês m é o quantos do ano? */
export function numeroDoCarimbo(m) {
  let n = 0;
  for (let x = m.slice(0, 4) + '-01'; x <= m; x = addM(x, 1)) if (casa(x).estado === 'azul') n++;
  return n;
}

/** O mês do carimbo mais novo ('0' = nenhum nos últimos 2 anos) */
export function ultimoCarimbo() {
  let m = mesAtual();
  for (let i = 0; i < 24; i++) {
    m = addM(m, -1);
    if (casa(m).estado === 'azul') return m;
  }
  return '0';
}

/**
 * Marca como vistos os carimbos até hoje. y = só se o mais novo é do ano y (o cartão que está
 * na tela). Devolve true se mudou (quem chama grava com save()).
 */
export function verCarimbos(y = '') {
  const u = ultimoCarimbo();
  if (!u.startsWith(y)) return false;
  if (S.carimbo && S.carimbo >= u) return false;
  S.carimbo = u;
  return true;
}

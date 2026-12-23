// Metas (S.goals) e a lista "Quero comprar" (S.lista): contas e ações.
//
// O dinheiro de uma meta vem de dois lugares:
//   - lançamentos de "Guardar e investir" com t.meta = id da meta. Valor negativo é
//     dinheiro tirado da meta, que volta para o saldo do mês;
//   - g.dep, que não mexe em nenhum mês: o que foi anotado na meta nas versões
//     antigas, "já tinha guardado antes" (a:1), dinheiro que passou de uma meta para
//     outra (tr: id da outra) ou que ficou guardado sem meta (sm:1).
//
// Campos da meta: n (nome), t (valor), dep, pz (prazo 'AAAA-MM'), cor, cr (mês em que
// foi criada) e fim (data em que o dinheiro foi usado: a meta fica em Concluídas).
// Campos do item de "Quero comprar": meta (id da meta que ele virou), cdt (data da
// compra) e lan (ids do que foi lançado na compra, para dar para desfazer).

import { S } from './store.js';
import { addM, hoje, mIdx, mesAtual, sum, uid } from './util.js';

export const CORES_META = [['#E17055', 'Coral'], ['#00B894', 'Verde'], ['#2457D6', 'Azul'], ['#7A3FC4', 'Roxo'], ['#E24D8B', 'Rosa'], ['#F2A541', 'Laranja']];
export const MESES_RITMO = 3;

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;

export function acharMeta(id) {
  return id ? S.goals.find((g) => g.id === id) : undefined;
}

export function corMeta(g) {
  return g.cor || CORES_META[Math.max(0, S.goals.indexOf(g)) % CORES_META.length][0];
}

/** Cor sugerida para uma meta nova: a menos usada */
export function corSugerida() {
  const uso = (c) => S.goals.filter((g) => corMeta(g) === c).length;
  return CORES_META.map((c) => c[0]).reduce((a, b) => (uso(b) < uso(a) ? b : a));
}

const mesTx = (t) => t.m || (t.date || '').slice(0, 7);

/** Histórico da meta, do mais antigo para o mais novo: [{id, dt, m, v, tipo, d, tr}] */
export function historico(g) {
  const doMes = S.tx
    .filter((t) => t.k === 'inv' && t.meta === g.id)
    .map((t) => ({ id: t.id, dt: t.date, m: t.v < 0 ? t.date.slice(0, 7) : mesTx(t), v: t.v, tipo: t.v < 0 ? 'tirou' : 'guardou', d: t.d }));
  const anotado = (g.dep || []).map((x) => ({
    id: x.id, dt: x.d || '', m: (x.d || '').slice(0, 7), v: x.v, tr: x.tr, tipo: x.a ? 'antes' : x.tr ? 'passou' : x.sm ? 'semmeta' : 'anotado',
  }));
  return anotado.concat(doMes).sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0));
}

/** Quanto a meta tem hoje (o que está anotado para meses que ainda não chegaram não conta) */
export function guardado(g) {
  const cur = mesAtual();
  return Math.max(0, r2(sum(historico(g).filter((x) => x.m <= cur))));
}

/** Quanto já tinha antes de criar a meta (campo da janela de editar) */
export function guardadoAntes(g) {
  return r2(sum((g.dep || []).filter((x) => x.a)));
}

export function mudarGuardadoAntes(g, v) {
  const x = (g.dep || []).find((y) => y.a);
  g.dep = (g.dep || []).filter((y) => !y.a);
  if (v > 0) g.dep.unshift({ id: x ? x.id : uid(), d: x ? x.d : hoje(), v, a: 1 });
}

/** Guardado para a meta em cada mês (só lançamentos do Mês): { 'AAAA-MM': valor } */
export function porMes(g) {
  const out = {};
  historico(g).forEach((x) => {
    if (x.tipo === 'guardou') out[x.m] = r2((out[x.m] || 0) + x.v);
  });
  return out;
}

/** Quanto precisa guardar por mês para juntar `falta` até o mês `pz` */
export function precisaPorMes(falta, pz) {
  if (!pz || !(falta > MIN)) return 0;
  return r2(falta / Math.max(1, mIdx(pz) - mIdx(mesAtual())));
}

/**
 * Tudo o que a tela mostra de uma meta. O ritmo é a média guardada por mês nos
 * últimos 3 meses; o mês atual só entra depois que algo foi guardado nele, para
 * a média não cair no dia 1.
 * estado: 'usada', 'chegou', 'passou' (prazo), 'nova', 'parada', 'livre' (sem prazo), 'ok' ou 'baixo'.
 */
export function situacao(g) {
  const cur = mesAtual();
  const tem = guardado(g);
  const falta = Math.max(0, r2(g.t - tem));
  const meses = porMes(g);
  const com = Object.keys(meses).filter((m) => m <= cur).sort();
  const ate = meses[cur] > MIN ? cur : addM(cur, -1);
  let soma = 0;
  for (let i = 0; i < MESES_RITMO; i++) soma += meses[addM(ate, -i)] || 0;
  // Meta com menos de 3 meses: a média é dos meses que ela tem.
  const inicio = historico(g).map((x) => x.m).concat(g.cr || []).filter(Boolean).sort()[0] || '';
  const n = inicio ? Math.min(MESES_RITMO, Math.max(1, mIdx(ate) - mIdx(inicio) + 1)) : 1;
  const ritmo = r2(soma / n);
  const nova = inicio === cur;
  const chega = !nova && ritmo > MIN && falta > MIN ? addM(cur, Math.ceil(falta / ritmo - 1e-9)) : '';

  let estado;
  if (g.fim) estado = 'usada';
  else if (falta <= MIN) estado = 'chegou';
  else if (g.pz && g.pz < cur) estado = 'passou';
  else if (nova) estado = 'nova';
  else if (ritmo <= MIN) estado = 'parada';
  else if (!g.pz) estado = 'livre';
  else estado = chega <= g.pz ? 'ok' : 'baixo';

  return {
    g, estado, falta, meses, chega,
    guardado: tem,
    ritmo: nova ? 0 : ritmo,
    nuncaGuardou: !com.length,
    usou: historico(g).some((x) => x.tipo === 'tirou'),
    juntou: g.fim ? auge(g) : tem, // o que ela chegou a juntar (depois de usada, o pote mostra isso)
    pct: g.t > 0 ? Math.min(falta > MIN ? 99 : 100, Math.round((tem / g.t) * 100)) : 0, // 100% só quando chega
    precisa: g.pz && g.pz >= cur ? precisaPorMes(falta, g.pz) : 0,
    chegouEm: chegouEm(g),
  };
}

/** Mês em que a meta juntou o valor todo ('' se nunca juntou) */
function chegouEm(g) {
  const cur = mesAtual();
  let s = 0;
  let em = '';
  historico(g).forEach((x) => {
    if (x.m > cur) return;
    const antes = s;
    s = r2(s + x.v);
    if (antes < g.t - MIN && s >= g.t - MIN) em = x.m;
  });
  return em;
}

/** O máximo que a meta já teve guardado */
function auge(g) {
  let s = 0;
  return historico(g).reduce((max, x) => Math.max(max, (s = r2(s + x.v))), 0);
}

/** Quantos grãos o pote mostra. Um grão só completa quando o dinheiro chega nele. */
export function graosDoPote(v, g, total) {
  return g.t > 0 ? Math.max(0, Math.min(total, Math.floor((v / g.t) * total + 1e-6))) : 0;
}

/** Metas que ainda podem receber dinheiro (mais a que já estava escolhida) */
export function metasAbertas(atual) {
  return S.goals.filter((g) => g.id === atual || (!g.fim && guardado(g) < g.t - MIN));
}

/** Os números da página Metas */
export function painelMetas() {
  const cur = mesAtual();
  const todas = S.goals.map(situacao);
  // A que chega primeiro em cima; sem previsão vai para o fim (as paradas por último).
  const ordem = (s) => s.chega || (s.estado === 'parada' || s.nuncaGuardou ? '9999' : '9998') + (s.g.pz || '9');
  const abertas = todas.filter((s) => s.estado !== 'usada' && s.estado !== 'chegou').sort((a, b) => (ordem(a) < ordem(b) ? -1 : ordem(a) > ordem(b) ? 1 : 0));
  const quando = (s) => s.g.fim || s.chegouEm || '';
  const concluidas = todas.filter((s) => s.estado === 'usada' || s.estado === 'chegou').sort((a, b) => (quando(a) > quando(b) ? -1 : 1));

  const depositos = S.tx.filter((t) => t.k === 'inv' && t.v > 0 && mesTx(t) === cur).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const tirou = r2(-sum(S.tx.filter((t) => t.k === 'inv' && t.v < 0 && t.meta && mesTx(t) === cur)));
  const comMeta = r2(sum(depositos.filter((t) => acharMeta(t.meta))));

  const grafico = [];
  for (let i = 5; i >= 0; i--) {
    const m = addM(cur, -i);
    grafico.push({ m, v: r2(todas.reduce((x, s) => x + (s.meses[m] || 0), 0)) });
  }
  const primeiro = grafico.findIndex((x) => x.v > MIN);
  const uteis = primeiro < 0 ? [] : grafico.slice(primeiro);

  return {
    abertas, concluidas, depositos, tirou, comMeta, grafico,
    semMeta: r2(sum(depositos) - comMeta),
    guardado: r2(abertas.reduce((x, s) => x + s.guardado, 0)),
    total: r2(abertas.reduce((x, s) => x + s.g.t, 0)),
    proxima: abertas.find((s) => s.chega) || null,
    media: uteis.length ? r2(sum(uteis) / uteis.length) : 0,
  };
}

// ---------------------------------------------------------------------------
// Ações. Alteram S; quem chama faz o commit().
// ---------------------------------------------------------------------------

/** Cria uma meta. item: o item de "Quero comprar" que virou meta. */
export function criarMeta({ n, t, pz, cor, antes, item }) {
  const g = { id: uid(), n, t, dep: [], cr: mesAtual(), cor };
  if (pz) g.pz = pz;
  S.goals.push(g);
  mudarGuardadoAntes(g, antes);
  if (item) item.meta = g.id;
  return g;
}

/** Dinheiro tirado da meta que volta para o saldo do mês m */
function voltarAoSaldo(g, v, dt, m) {
  const id = uid();
  S.tx.push({ id, k: 'inv', date: dt, m, d: 'Tirado de ' + g.n, c: '', pay: '', par: '', v: -v, paid: false, meta: g.id });
  return id;
}

/**
 * Tira dinheiro da meta. destino: 'usar' (volta para o saldo do mês da data),
 * 'sem' (continua guardado, sem meta) ou o id da outra meta.
 */
export function tirarDaMeta(g, v, dt, destino) {
  const tem = guardado(g);
  v = r2(v);
  if (!(v > 0) || v > tem + MIN) return false;
  const completa = tem >= g.t - MIN;
  if (destino === 'usar') voltarAoSaldo(g, v, dt, dt.slice(0, 7));
  else if (destino === 'sem') g.dep.push({ id: uid(), d: dt, v: -v, sm: 1 });
  else {
    const outra = acharMeta(destino);
    if (!outra || outra === g) return false;
    const id = uid(); // o mesmo nas duas pontas, para desfazer junto
    g.dep.push({ id, d: dt, v: -v, tr: outra.id });
    outra.dep = outra.dep || [];
    outra.dep.push({ id, d: dt, v, tr: g.id });
  }
  // Meta que já tinha chegado e foi usada inteira: fica em Concluídas.
  if (completa && v >= tem - MIN) g.fim = dt;
  return true;
}

/** Exclui um lançamento de Guardar e investir. Se era dinheiro tirado da meta, ela volta a ficar aberta. */
export function apagarGuardado(id) {
  const t = S.tx.find((x) => x.id === id);
  if (!t) return;
  const g = t.v < 0 && acharMeta(t.meta);
  if (g) delete g.fim;
  S.tx = S.tx.filter((x) => x !== t);
}

/** Apaga uma anotação da meta (nas duas metas, se o dinheiro passou de uma para outra) */
export function apagarAnotacao(id) {
  S.goals.forEach((g) => {
    if ((g.dep || []).some((x) => x.id === id && x.v < 0)) delete g.fim;
    g.dep = (g.dep || []).filter((x) => x.id !== id);
  });
}

/** Exclui a meta. O que foi guardado no Mês continua lá, só fica sem meta. */
export function excluirMeta(g) {
  S.tx.forEach((t) => {
    if (t.meta === g.id) delete t.meta;
  });
  S.lista.forEach((x) => {
    if (x.meta === g.id) delete x.meta;
  });
  S.goals = S.goals.filter((x) => x !== g);
}

/** Meta de um item de "Quero comprar", se ainda existir */
export function metaDoItem(x) {
  return acharMeta(x.meta);
}

/** Itens por comprar (por data, sem data no fim) e comprados */
export function listaCompras() {
  const pend = S.lista.filter((x) => !x.ok).sort((a, b) => ((a.dt || '9') < (b.dt || '9') ? -1 : (a.dt || '9') > (b.dt || '9') ? 1 : 0));
  return { pend, feitos: S.lista.filter((x) => x.ok), total: r2(sum(pend.filter((x) => !metaDoItem(x)).map((x) => ({ v: x.c || 0 })))) };
}

/**
 * Lança a compra de um item. A compra entra inteira nos gastos; com daMeta, o
 * dinheiro da meta volta para o saldo no mesmo mês, então só sai do saldo o que
 * faltou. A meta vai para Concluídas e o que sobrar nela fica guardado sem meta.
 */
export function comprarItem(x, { v, dt, m, c, pay, n = 1, daMeta }) {
  const grp = n > 1 ? uid() : undefined;
  const lan = [];
  const parte = Math.floor((v / n) * 100 + 1e-6) / 100;
  for (let i = 0; i < n; i++) {
    lan.push(uid());
    S.tx.push({
      id: lan[i], k: 'var', date: dt, m: addM(m, i), d: x.n, c, pay,
      par: n > 1 ? i + 1 + '/' + n : '', v: i ? parte : r2(v - parte * (n - 1)), paid: false, grp,
    });
  }
  x.ok = true;
  x.cdt = dt;
  x.lan = lan;
  const g = metaDoItem(x);
  if (!g || g.fim) return;
  const tem = guardado(g);
  const usa = daMeta ? Math.min(tem, v) : 0;
  if (usa > MIN) lan.push(voltarAoSaldo(g, usa, dt, m));
  if (tem - usa > MIN) {
    const id = uid();
    lan.push(id);
    g.dep.push({ id, d: dt, v: -r2(tem - usa), sm: 1 });
  }
  g.fim = dt;
}

/** O item volta para a lista; o que foi lançado na compra sai do Mês e o dinheiro volta para a meta. */
export function desfazerCompra(x) {
  const ids = new Set(x.lan || []);
  if (ids.size) {
    S.tx = S.tx.filter((t) => !ids.has(t.id));
    const g = metaDoItem(x);
    if (g) {
      g.dep = g.dep.filter((y) => !ids.has(y.id));
      if (g.fim === x.cdt) delete g.fim;
    }
  }
  x.ok = false;
  delete x.cdt;
  delete x.lan;
}

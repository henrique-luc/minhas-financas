// Lembretes da Agenda: o que a pessoa anota num dia, com valor ou sem.
// O calc.js usa este arquivo, então aqui não se importa nada de lá.
//
// S.lembretes = [{ id, d, dt, dia?, v?, rep?, av?, ad?, ok?, fim? }]
//   d = o que é; dt = o dia (nos que repetem, a primeira vez); v = quanto custa, só se tiver valor
//   rep = 'mes' | 'ano' (ausente = uma vez só); dia = o dia do mês, nos que repetem
//   av = quantos dias antes avisar: 1 ou 3 (ausente = no próprio dia)
//   ad = { vez: 'AAAA-MM-DD' } as vezes que foram adiadas
//   ok = { vez: 1 (feito) | 'p' (pulada) }
//   fim = última vez, quando parou de repetir
// A "vez" é 'u' (uma vez só), 'AAAA-MM' (todo mês) ou 'AAAA' (todo ano): mudar o dia não
// desmarca o que já foi feito.
// tx.lem = 'id|vez' no gasto anotado por "Paguei". Com valor, a vez está feita enquanto esse
//   gasto existir: se ele for apagado, o lembrete volta.
//
// Com valor, entra nos previstos do mês (calc().gprevLst) e, por ali, em todas as previsões.

import { S } from './store.js';
import { addM, diaNoMes, fd, hoje, mesAtual, uid } from './util.js';

const MES = { u: 7, mes: 7, ano: 4 };

/** "AAAA-MM-DD" n dias depois (ou antes) */
export function somaDias(dt, n) {
  const [a, m, d] = dt.split('-').map(Number);
  return fd(new Date(a, m - 1, d + n));
}

/** Quantos dias faltam para dt (negativo = já passou) */
export const faltam = (dt) => Math.round((new Date(dt + 'T00:00') - new Date(hoje() + 'T00:00')) / 864e5);

export const acharLembrete = (id) => (S.lembretes || []).find((e) => e.id === id);

/** A vez de um lembrete que cai na data dt */
const vezDe = (e, dt) => (e.rep ? dt.slice(0, MES[e.rep]) : 'u');

/** O dia em que a vez cairia sem ser adiada */
function diaDaVez(e, vez) {
  if (!e.rep) return e.dt;
  return diaNoMes(e.rep === 'mes' ? vez : vez + e.dt.slice(4, 7), e.dia || +e.dt.slice(8));
}

/** As vezes que caem no mês m, contando as adiadas: [{ vez, dt }] */
function vezesNoMes(e, m) {
  const vezes = new Set(Object.keys(e.ad || {}));
  if (!e.rep) vezes.add('u');
  else if (e.rep === 'mes' || m.slice(5) === e.dt.slice(5, 7)) vezes.add(m.slice(0, MES[e.rep]));
  return [...vezes]
    .filter((vez) => !e.rep || (vez >= vezDe(e, e.dt) && (!e.fim || vez <= e.fim)))
    .map((vez) => ({ vez, dt: (e.ad || {})[vez] || diaDaVez(e, vez) }))
    .filter((x) => x.dt.slice(0, 7) === m);
}

/** O gasto que cada lembrete já virou: { 'id|vez': lançamento } */
function gastosDosLembretes() {
  const r = {};
  S.tx.forEach((t) => t.lem && (r[t.lem] = t));
  return r;
}

/** Os lembretes do mês m, em ordem de dia: [{ id, vez, e, d, v, dt, feito, t (o gasto anotado), rep, av }] */
export function lembretesDoMes(m) {
  const l = S.lembretes || [];
  if (!l.length) return [];
  const gastos = gastosDosLembretes();
  return l
    .flatMap((e) =>
      vezesNoMes(e, m)
        .filter((x) => (e.ok || {})[x.vez] !== 'p')
        .map(({ vez, dt }) => {
          const t = gastos[e.id + '|' + vez];
          return { id: e.id, vez, e, d: e.d, v: t ? t.v : e.v || 0, dt, feito: !!t || !!(e.ok || {})[vez], t, rep: e.rep || '', av: e.av || 0 };
        })
    )
    .sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0));
}

/** Os que têm valor e ainda não foram pagos, no formato de gastosPrevistos() (gastosFixos.js) */
export function lembretesPrevistos(m) {
  return lembretesDoMes(m)
    .filter((x) => x.v > 0 && !x.feito)
    .map((x) => ({
      id: 'lem|' + x.id + '|' + x.vez, lem: { id: x.id, vez: x.vez }, d: x.d, v: x.v, c: '', pay: '', os: [],
      dia: +x.dt.slice(8), date: x.dt, m, so: x.rep === 'mes' ? undefined : 1,
    }));
}

/**
 * O que a pessoa precisa ver hoje: lembretes que já entraram no prazo do aviso ou passaram do dia
 * sem ser feitos (até 30 dias). De um que repete, só a vez mais recente. [{ ...lembrete, dias }]
 */
export function lembretesParaAvisar() {
  const cur = mesAtual();
  const por = {};
  [addM(cur, -1), cur, addM(cur, 1)].flatMap(lembretesDoMes).forEach((x) => {
    const dias = faltam(x.dt);
    if (x.feito || dias > x.av || dias < -30) return;
    const y = por[x.id];
    if (!y || dias <= 0 || y.dias > 0) por[x.id] = { ...x, dias };
  });
  return Object.values(por).sort((a, b) => a.dias - b.dias);
}

// ---------------------------------------------------------------------------
// Mudanças
// ---------------------------------------------------------------------------

/** Cria um lembrete, ou muda o de id. vez = a que estava aberta, quando ele repete. */
export function salvarLembrete({ id, vez, d, dt, v, rep, av }) {
  S.lembretes = S.lembretes || [];
  let e = id && acharLembrete(id);
  if (!e) S.lembretes.push((e = { id: uid(), dt }));
  const mesmo = (e.rep || '') === (rep || '');
  if (!mesmo) ['ok', 'ad', 'fim'].forEach((k) => delete e[k]);
  // Nos que repetem, mudar só o dia vale para todas as vezes e não apaga as que já foram feitas.
  if (!(mesmo && rep && vez && dt.slice(0, MES[rep]) === vez && (rep === 'mes' || dt.slice(5, 7) === e.dt.slice(5, 7)))) e.dt = dt;
  e.d = d;
  if (rep) Object.assign(e, { rep, dia: +dt.slice(8) });
  else ['rep', 'dia'].forEach((k) => delete e[k]);
  if (e.ad && vez) delete e.ad[vez];
  if (v > 0) e.v = v;
  else delete e.v;
  if (av) e.av = av;
  else delete e.av;
  return e;
}

/** Marca a vez como feita. Devolve a função que desfaz. */
export function marcarFeito(id, vez) {
  const e = acharLembrete(id);
  e.ok = { ...e.ok, [vez]: 1 };
  return () => reabrir(id, vez);
}

/** Volta a ficar por fazer */
export function reabrir(id, vez) {
  const e = acharLembrete(id);
  if (!e || !e.ok) return false;
  delete e.ok[vez];
  return true;
}

/** Passa a vez para outro dia (uma vez só: muda a data dele) */
export function adiar(id, vez, dt) {
  const e = acharLembrete(id);
  if (!e.rep) e.dt = dt;
  else if (dt === diaDaVez(e, vez)) delete (e.ad || {})[vez];
  else e.ad = { ...e.ad, [vez]: dt };
}

/** Pula só esta vez de um que repete */
export function pularVez(id, vez) {
  const e = acharLembrete(id);
  e.ok = { ...e.ok, [vez]: 'p' };
}

/** Apaga: o de uma vez só some; o que repete para antes desta vez. Devolve a função que desfaz. */
export function apagarLembrete(id, vez) {
  const antes = structuredClone(S.lembretes);
  const e = acharLembrete(id);
  const feitas = e.rep && Object.keys(e.ok || {}).concat(S.tx.filter((t) => (t.lem || '').startsWith(id + '|')).map((t) => t.lem.split('|')[1])).some((k) => k < vez);
  if (feitas) {
    const ano = e.rep === 'ano';
    e.fim = ano ? String(+vez - 1) : addM(vez, -1);
    Object.keys(e.ad || {}).forEach((k) => k > e.fim && delete e.ad[k]);
  } else S.lembretes = S.lembretes.filter((x) => x.id !== id);
  return () => {
    S.lembretes = antes;
    return true;
  };
}

/**
 * Faz a mudança, lê o resultado e volta como estava, sem gravar nada: serve para mostrar
 * "se adiar para o dia 16, sobra R$ 222" antes de a pessoa decidir.
 */
export function experimentar(mudar, ler) {
  const antes = S.lembretes;
  S.lembretes = structuredClone(antes);
  try {
    mudar();
    return ler();
  } finally {
    S.lembretes = antes;
  }
}

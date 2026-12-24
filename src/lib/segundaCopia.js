// Segunda cópia dos dados, em outra pasta (OneDrive, pendrive…). Quem copia é o
// programa (main.js e copias.js); aqui fica só o que a tela mostra em Ajustes e nos Avisos.
//
// { tipo: 'nuvem' | 'disco' | 'rede' | 'aqui', servico, nome, caminho, ok (ms da última),
//   falta: 'disco' | 'pasta' | null, motivo (texto do erro) | null }, ou null se está desligada.

import { useSyncExternalStore } from 'react';

const DIAS_PARADA = 30; // só avisa no Mês depois disso

let estado = null;
const ouvintes = new Set();

export function mudarSegundaCopia(novo) {
  estado = novo || null;
  ouvintes.forEach((f) => f());
}

const ponte = typeof window !== 'undefined' && window.coffree && window.coffree.aoMudarSegundaCopia ? window.coffree : null;
if (ponte) {
  ponte.aoMudarSegundaCopia(mudarSegundaCopia);
  ponte.infoApp().then((x) => x && x.segunda && mudarSegundaCopia(x.segunda), () => {});
}

const assinar = (f) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

/** Redesenha quando a segunda cópia muda */
export function useSegundaCopia() {
  return useSyncExternalStore(assinar, () => estado);
}

/** Há quantos dias está parada (sem o pendrive, por exemplo), se já passou de 30; senão, null */
export function segundaCopiaParada() {
  if (!estado || !estado.ok || !(estado.falta || estado.motivo)) return null;
  const dia = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const n = Math.round((dia(new Date()) - dia(new Date(estado.ok))) / 864e5);
  return n >= DIAS_PARADA ? { dias: n, tipo: estado.tipo } : null;
}

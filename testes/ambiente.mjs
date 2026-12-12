// Prepara o Node para rodar as contas do app fora do navegador: o store.js
// lê e grava no localStorage ao carregar, então aqui ele vira um objeto em memória.
const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
  removeItem: (k) => guardado.delete(k),
  clear: () => guardado.clear(),
};

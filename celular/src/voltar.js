// O botão (ou gesto) de voltar do Android. Cada tela que abre por cima da outra diz o que é voltar
// dela; vale sempre a que abriu por último. O iPhone não tem esse botão: lá é a seta do alto.

import { useEffect, useRef } from 'react';

const pilha = [];

export function useVoltar(f, ligado = true) {
  const acao = useRef(f);
  acao.current = f;
  useEffect(() => {
    if (!ligado) return undefined;
    const item = () => acao.current();
    pilha.push(item);
    return () => pilha.splice(pilha.indexOf(item), 1);
  }, [ligado]);
}

/** Devolve false quando não há para onde voltar */
export function voltar() {
  const f = pilha[pilha.length - 1];
  if (!f) return false;
  f();
  return true;
}

// O teclado nas janelas (Dialogo e comanda): ao abrir, o foco entra nela; o Tab não sai
// para a página de trás; o Esc fecha; e o Enter, em qualquer campo, faz o botão principal.

import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { CELULAR } from '../config.js';

const PARADAS = 'button,a[href],input,select,textarea,summary,[tabindex]';
const SEM_TEXTO = ['checkbox', 'radio', 'file', 'color', 'range', 'button', 'submit', 'hidden'];

const aparece = (el) => el.getClientRects().length > 0;
const paradas = (caixa) => [...caixa.querySelectorAll(PARADAS)].filter((el) => !el.disabled && el.tabIndex >= 0 && aparece(el));

/** Campo em que se escreve ou escolhe (caixa de marcar não conta) */
export const ehCampo = (el) => !!el && (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !SEM_TEXTO.includes(el.type)) || !!el.isContentEditable);

/** O primeiro campo, só se ele aparece sem rolar: abrir uma janela nunca a rola para baixo. */
function primeiroCampo(corpo) {
  const el = [...corpo.querySelectorAll('input,select,textarea')].find((x) => ehCampo(x) && !x.disabled && !x.readOnly && aparece(x));
  if (!el) return null;
  const a = el.getBoundingClientRect();
  const b = corpo.getBoundingClientRect();
  return a.top >= b.top && a.bottom <= b.bottom ? el : null;
}

/**
 * caixa: ref da janela (com tabIndex -1). sair: o que o Esc faz.
 * comecarEm: seletor de onde o foco começa (janelas que apagam começam em Cancelar).
 */
export function useTecladoDaJanela(caixa, sair, comecarEm) {
  const acao = useRef(sair);
  acao.current = sair;

  useLayoutEffect(() => {
    const c = caixa.current;
    if (c.contains(document.activeElement)) return; // um campo com autoFocus já pegou
    const corpo = c.querySelector('.bb');
    // No celular o foco fica na janela: num campo, ele abriria o teclado em cima dela.
    const alvo = CELULAR ? c : (comecarEm && c.querySelector(comecarEm)) || (corpo && primeiroCampo(corpo)) || c;
    alvo.focus({ preventScroll: true });
    // Ao editar, o cursor fica no fim do texto
    if (alvo.tagName === 'INPUT' && ['text', 'search'].includes(alvo.type)) alvo.setSelectionRange(alvo.value.length, alvo.value.length);
  }, []);

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') {
        // Durante a abertura do programa, a tecla só pula a animação.
        if (!document.querySelector('.abertura:not(.sai)')) acao.current();
        return;
      }
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
      const c = caixa.current;
      const l = c ? paradas(c) : [];
      if (!l.length) return;
      const agora = document.activeElement;
      const fora = !c.contains(agora);
      const vira = e.shiftKey ? fora || agora === c || agora === l[0] : fora || agora === l[l.length - 1];
      if (!vira) return;
      e.preventDefault();
      l[e.shiftKey ? l.length - 1 : 0].focus();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
}

/** Enter num campo = clicar no botão principal. Quem já usa o Enter para outra coisa chama preventDefault antes. */
export function enterNoBotaoPrincipal(e, caixa) {
  const el = e.target;
  if (e.key !== 'Enter' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return;
  if (!ehCampo(el) || el.tagName === 'TEXTAREA') return;
  e.preventDefault();
  if (e.repeat) return; // segurou o Enter que abriu a janela
  flushSync(() => el.blur()); // como no clique: termina a conta do campo (16+16) antes de salvar
  caixa.querySelector('.bt .pri')?.click();
  if (el.isConnected && document.activeElement === document.body) el.focus({ preventScroll: true });
}

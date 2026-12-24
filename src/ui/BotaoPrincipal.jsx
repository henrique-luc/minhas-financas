// O botão que fica no canto de cada página (Novo lançamento, Nova meta…). A tecla N faz o mesmo.

import { useEffect, useRef } from 'react';
import Icone from './Icone.jsx';
import { ehCampo } from './teclado.js';

export default function BotaoPrincipal({ aoClicar, children }) {
  const acao = useRef(aoClicar);
  acao.current = aoClicar;
  useEffect(() => {
    const tecla = (e) => {
      if ((e.key !== 'n' && e.key !== 'N') || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      if (ehCampo(document.activeElement) || document.querySelector('[aria-modal="true"],.abertura')) return;
      e.preventDefault();
      acao.current();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  return (
    <button type="button" className="btn pri fab" title="Tecla N" aria-keyshortcuts="N" onClick={() => aoClicar()}>
      <Icone n="mais" tam={22} />
      {children}
      <kbd className="tecla" aria-hidden="true">N</kbd>
    </button>
  );
}

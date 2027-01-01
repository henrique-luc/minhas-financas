// O botão que fica no canto de cada página (Novo lançamento, Nova meta…). A tecla N faz o mesmo.
// No alto da página ele aparece com o nome; quando ela rola, encolhe para só o "+", na margem, e não
// tampa mais nada. Em página que não rola, encolhe se o nome ficar em cima de um botão ou campo.
// Com o mouse em cima, o nome aparece.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icone from './Icone.jsx';
import { ehCampo } from './teclado.js';

const ROLOU = 40; // a partir de quantos pixels a página conta como rolada
const CLICAVEIS = 'main button,main a,main input,main select,main summary';

/** Rolou a página, ou a coluna da direita (que tem rolagem própria)? */
const rolou = () => window.scrollY > ROLOU || (document.querySelector('.col-rola')?.scrollTop || 0) > ROLOU;

/** Dá para rolar a página o bastante para ele encolher? */
const rola = () => document.documentElement.scrollHeight - window.innerHeight > ROLOU;

/** O botão inteiro (l x a pixels, a 28 do canto) ficaria em cima de algo em que se clica? */
function tampa(botao, { l, a }) {
  const x = document.documentElement.clientWidth - 28;
  const y = window.innerHeight - 28;
  return [...document.querySelectorAll(CLICAVEIS)].some((el) => {
    if (el === botao) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.right > x - l && r.left < x && r.bottom > y - a && r.top < y;
  });
}

export default function BotaoPrincipal({ aoClicar, children }) {
  const acao = useRef(aoClicar);
  acao.current = aoClicar;
  const botao = useRef(null);
  const inteiro = useRef(null); // tamanho com o nome, medido antes de encolher
  const [mini, setMini] = useState(false);

  const conferir = useRef(null);
  conferir.current = () => {
    const b = botao.current;
    if (!b) return;
    if (!inteiro.current) inteiro.current = { l: b.offsetWidth, a: b.offsetHeight };
    setMini(rolou() || (!rola() && tampa(b, inteiro.current)));
  };
  // A cada mudança na tela (um aviso que some, uma lista que abre) e ao rolar ou mudar a janela
  useLayoutEffect(() => conferir.current());
  useEffect(() => {
    const f = () => conferir.current();
    document.addEventListener('scroll', f, { capture: true, passive: true });
    window.addEventListener('resize', f);
    return () => {
      document.removeEventListener('scroll', f, { capture: true });
      window.removeEventListener('resize', f);
    };
  }, []);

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
    <button ref={botao} type="button" className={'btn pri fab' + (mini ? ' mini' : '')} title="Tecla N" aria-keyshortcuts="N" onClick={() => aoClicar()}>
      <Icone n="mais" tam={22} />
      <span className="fab-t">
        {children}
        <kbd className="tecla" aria-hidden="true">N</kbd>
      </span>
    </button>
  );
}

// Escolher o ícone de uma categoria: todos por assunto, numa lista que rola, e uma busca que
// entende o nome do ícone e outras palavras ("dentista", "gasolina"). Lista em src/lib/categorias.js.

import { useLayoutEffect, useRef, useState } from 'react';
import { ICONES, nomeDoIcone, procurarIcones } from '../lib/categorias.js';
import { DesenhoCategoria } from './IconeCategoria.jsx';

const PASSO = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }; // fileiras de 8

export function EscolherIcone({ valor, onChange }) {
  const [q, setQ] = useState('');
  const lista = useRef(null);
  const buscando = !!q.trim();
  const achou = procurarIcones(q);
  const grupos = buscando ? [['', achou]] : ICONES.map(([assunto, l]) => [assunto, l.map(([id]) => id)]);
  const entra = achou.includes(valor) ? valor : achou[0]; // o Tab para em um só; as setas andam pelos outros

  // O escolhido fica à vista ao abrir e ao limpar a busca
  useLayoutEffect(() => {
    const on = lista.current.querySelector('.on');
    lista.current.scrollTop = on ? on.offsetTop - (lista.current.clientHeight - on.offsetHeight) / 2 : 0;
  }, [buscando]);

  const andar = (e) => {
    if (!PASSO[e.key]) return;
    e.preventDefault();
    const l = [...lista.current.querySelectorAll('button')];
    const b = l[l.indexOf(document.activeElement) + PASSO[e.key]];
    if (!b) return;
    b.focus();
    b.click();
  };
  const buscar = (e) => {
    if (e.key !== 'Enter' || !buscando) return;
    e.preventDefault(); // na busca, o Enter escolhe o ícone em vez de salvar a janela
    if (achou.length) onChange(achou[0]);
  };

  return (
    <>
      <p className="fl ic-rot">Ícone: <b>{nomeDoIcone(valor)}</b></p>
      <div className="ic-busca">
        <span className="bic"><DesenhoCategoria id={valor} tam={24} /></span>
        <input type="search" aria-label="Procurar ícone" placeholder="Procurar: pizza, dentista, moto…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={buscar} />
      </div>
      <div className="ic-lista" ref={lista} role="radiogroup" aria-label="Ícone" onKeyDown={andar}>
        {grupos.map(([assunto, ids]) => (
          <div key={assunto}>
            {assunto && <p className="ic-assunto">{assunto}</p>}
            <div className="ic-grade">
              {ids.map((id) => (
                <button key={id} type="button" role="radio" aria-checked={valor === id} tabIndex={id === entra ? 0 : -1} className={valor === id ? 'on' : undefined} aria-label={nomeDoIcone(id)} title={nomeDoIcone(id)} onClick={() => onChange(id)}>
                  <DesenhoCategoria id={id} tam={24} />
                </button>
              ))}
            </div>
          </div>
        ))}
        {!achou.length && <p className="mu ic-nada">Nenhum ícone para “{q.trim()}”. Tente outra palavra.</p>}
      </div>
    </>
  );
}

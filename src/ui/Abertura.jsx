// Animação de abertura do Coffree: o grão-cofre cai, quica, solta vapor de
// café e o nome "coffree" aparece letra por letra. Dura cerca de 2 segundos,
// some sozinha e não bloqueia nada (um clique ou tecla pula a animação).
// Com "reduzir movimento" ligado no sistema, só aparece e some rápido.

import { useEffect, useState } from 'react';

const DURACAO = 2100; // ms até começar a sumir
const SAIDA = 350; // ms do esmaecer final

export default function Abertura() {
  const [fase, setFase] = useState('entrando'); // entrando -> saindo -> fim

  useEffect(() => {
    // Para ajustar a animação: no "npm run dev", abra com ?abertura e ela não some.
    if (import.meta.env.DEV && location.search.includes('abertura')) return;
    const calmo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t1 = setTimeout(() => setFase('saindo'), calmo ? 600 : DURACAO);
    const pular = () => setFase((f) => (f === 'entrando' ? 'saindo' : f));
    window.addEventListener('keydown', pular);
    window.addEventListener('pointerdown', pular);
    return () => {
      clearTimeout(t1);
      window.removeEventListener('keydown', pular);
      window.removeEventListener('pointerdown', pular);
    };
  }, []);

  useEffect(() => {
    if (fase !== 'saindo') return;
    const t = setTimeout(() => setFase('fim'), SAIDA);
    return () => clearTimeout(t);
  }, [fase]);

  if (fase === 'fim') return null;

  return (
    <div className={'abertura' + (fase === 'saindo' ? ' sai' : '')} aria-hidden="true">
      <div className="ab-palco">
        <svg className="ab-vapor" width="90" height="70" viewBox="0 0 90 70">
          <path d="M30 64c-10-10 10-18 0-30s8-18 0-30" />
          <path d="M60 64c-10-10 10-18 0-30s8-18 0-30" />
        </svg>
        <div className="ab-grao">
          <svg width="120" height="120" viewBox="0 0 120 120">
            <ellipse cx="65" cy="65" rx="34" ry="46" transform="rotate(30 65 65)" fill="var(--sombra)" />
            <ellipse cx="60" cy="60" rx="34" ry="46" transform="rotate(30 60 60)" fill="#F2A541" stroke="#2A1A12" strokeWidth="5" />
            <g transform="rotate(30 60 60)">
              <rect className="ab-fenda" x="55" y="30" width="10" height="60" rx="5" fill="#2A1A12" />
            </g>
          </svg>
        </div>
        <div className="ab-chao" />
      </div>
      <p className="ab-nome">
        {'coffree'.split('').map((l, i) => (
          <span key={i} style={{ animationDelay: 0.85 + i * 0.06 + 's' }}>{l}</span>
        ))}
      </p>
    </div>
  );
}

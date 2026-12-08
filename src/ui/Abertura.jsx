// Animação de abertura do Coffree: o grão-cofre cai dentro da xícara (vista de
// cima), o café faz uma onda, a espuma gira e aparecem o nome e "Moendo os
// números…". Dura cerca de 2,6 segundos, some sozinha e não bloqueia nada
// (um clique ou tecla pula). Com "reduzir movimento" ligado, só aparece e some.

import { useEffect, useState } from 'react';
import { Xicara } from './Xicara.jsx';

const DURACAO = 2600; // ms até começar a sumir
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
        <Xicara tam={150} className="ab-xicara" />
        <span className="ab-onda" />
        <div className="ab-grao">
          <svg width="48" height="48" viewBox="0 0 120 120">
            <ellipse cx="60" cy="60" rx="34" ry="46" transform="rotate(30 60 60)" fill="#F2A541" stroke="#2A1A12" strokeWidth="6" />
            <rect x="54" y="28" width="12" height="64" rx="6" transform="rotate(30 60 60)" fill="#2A1A12" />
          </svg>
        </div>
      </div>
      <p className="ab-nome">
        {'coffree'.split('').map((l, i) => (
          <span key={i} style={{ animationDelay: 1.0 + i * 0.06 + 's' }}>{l}</span>
        ))}
      </p>
      <p className="ab-frase">Moendo os números…</p>
    </div>
  );
}

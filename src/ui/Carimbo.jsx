// O carimbo de "mês no azul": anel com a data em volta e o grão no meio, com falhas de tinta.
// O mesmo na comanda do mês e no cartão fidelidade; o pequeno, na comanda do ano e no prêmio.
// A cor é a do texto (currentColor).

import { useId } from 'react';

// Onde a tinta falhou: [raio, ângulo, tamanho], longe das letras. São 3 jeitos, para dois
// carimbos vizinhos não saírem iguais.
const FALHAS = [
  [[58, 20, 3.4], [57, 143, 2.6], [58, 150, 3.6], [57.5, 262, 2.4], [36, 75, 2.6], [36, 210, 2], [36, 302, 2.4]],
  [[58, 95, 3.6], [57, 102, 2.4], [57.5, 196, 3], [58, 318, 2.6], [36, 15, 2.2], [36, 140, 2.8], [36, 248, 2]],
  [[58, 60, 2.6], [57.5, 172, 3.4], [57, 180, 2.4], [58, 285, 3.4], [36, 50, 2], [36, 120, 2.2], [36, 340, 2.8]],
].map((l) => l.map(([r, a, q]) => [60 + r * Math.cos((a * Math.PI) / 180), 60 + r * Math.sin((a * Math.PI) / 180), q]));
const RISCOS = ['M50 70l6 3M66 46l5 1', 'M53 48l4-2M62 76l5-3', 'M48 62l5 1M68 58l5 2'];

// Ninguém carimba reto: giro (graus) e desvio (% do tamanho) de cada mês
const GIRO = [-14, 9, -11, 13, -6, 17, -9, -17, 8, 12, -13, 7];
const DX = [2, -3, 4, -2, 3, -4, 1, -3, 2, -1, 4, -2];
const DY = [-3, 2, 1, -4, 3, -1, 2, -2, 4, 1, -3, 2];

/** texto: em volta do anel. i: qual dos 12 jeitos (o mês, de 0 a 11). junto: letras menos espaçadas */
export function Carimbo({ texto, i = 0, junto, rotulo }) {
  const id = useId();
  return (
    <svg
      className="carimbo"
      viewBox="0 0 120 120"
      focusable="false"
      style={{ transform: `translate(${DX[i]}%, ${DY[i]}%) rotate(${GIRO[i]}deg)` }}
      {...(rotulo ? { role: 'img', 'aria-label': rotulo } : { 'aria-hidden': true })}
    >
      <mask id={id + 'm'} maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="140">
        <rect x="-10" y="-10" width="140" height="140" fill="#fff" />
        <g fill="#000" stroke="#000" strokeWidth="0.6" strokeLinecap="round">
          {FALHAS[i % 3].map(([x, y, r], n) => <circle key={n} cx={x} cy={y} r={r} />)}
          <path d={RISCOS[(i + 1) % 3]} strokeWidth="1.4" />
        </g>
        <path d="M68 43.9C56.6 54.3 64.6 64.6 52 76.1" fill="none" stroke="#000" strokeWidth="5.3" strokeLinecap="round" />
      </mask>
      <path id={id + 'p'} d="M18.5 60a41.5 41.5 0 1 1 83 0a41.5 41.5 0 1 1 -83 0" fill="none" />
      <g mask={`url(#${id}m)`} fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="55" strokeWidth="5" />
        <circle cx="60" cy="60" r="36" strokeWidth="2.2" />
        <text fill="currentColor" stroke="none" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="13.5" letterSpacing={junto ? 0.1 : 1.25}>
          <textPath href={'#' + id + 'p'}>{texto}</textPath>
        </text>
        <ellipse cx="60" cy="60" rx="15.5" ry="21.9" transform="rotate(28 60 60)" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

/** O carimbo pequeno, sem letras. estado: 'azul' (carimbado), 'vazio' (mês sem uso: um traço) ou outro (furo tracejado) */
export function CarimboPequeno({ estado, i = 0 }) {
  return (
    <svg className={'carp' + (estado === 'azul' ? ' azul' : '')} viewBox="0 0 32 32" aria-hidden="true" focusable="false" style={estado === 'azul' ? { transform: `rotate(${GIRO[i % 12]}deg)` } : undefined}>
      {estado === 'vazio' && <path d="M12 16h8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />}
      {estado !== 'vazio' && estado !== 'azul' && <circle cx="16" cy="16" r="13.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 3.5" />}
      {estado === 'azul' && (
        <>
          <circle cx="16" cy="16" r="13.8" fill="none" stroke="currentColor" strokeWidth="2.4" />
          <ellipse cx="16" cy="16" rx="6" ry="8.6" transform="rotate(28 16 16)" fill="currentColor" />
          <path d="M18.2 9.7C13.6 13.8 17.6 18 12.9 22.3" fill="none" stroke="var(--fenda, var(--superficie))" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

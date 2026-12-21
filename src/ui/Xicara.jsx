// A xícara do Coffree vista de cima (design system Coffree, grupo Xicara).
// A espuma (classe "espuma") pode girar via CSS: veja .gira em estilos.css.

export function Xicara({ tam = 56, className = '', gira = false }) {
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      className={'xicara' + (gira ? ' gira' : '') + (className ? ' ' + className : '')}
    >
      <rect x="92" y="52" width="24" height="20" rx="10" fill="var(--sombra)" />
      <rect x="88" y="48" width="24" height="20" rx="10" fill="#F2A541" stroke="#2A1A12" strokeWidth="4" />
      <circle cx="58" cy="62" r="46" fill="var(--sombra)" />
      <circle cx="54" cy="58" r="46" fill="#F2A541" stroke="#2A1A12" strokeWidth="4" />
      <circle cx="54" cy="58" r="33" fill="#2A1A12" />
      <path className="espuma" d="M68 47a18 18 0 1 0 0 22" fill="none" stroke="#F6E7D3" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** A xícara tombada com o café derramado (dados que não abriram). */
export function XicaraDerramada({ tam = 175 }) {
  const deitada = 'translate(57 61) rotate(98)';
  const corpo = 'M-38 -26C-38 8-26 32 0 32S38 8 38-26z';
  const asa = 'M-30 -14h-7a13 13 0 0 0 0 26h9';
  return (
    <svg width={tam} height={(tam * 108) / 186} viewBox="18 0 186 108" aria-hidden="true" focusable="false" className="xicara">
      <g transform={deitada} stroke="#2A1A12" strokeWidth="4" strokeLinejoin="round">
        <path d={asa} fill="none" strokeWidth="14" />
        <path d={asa} fill="none" stroke="#F2A541" strokeWidth="6" />
        <path d={corpo} fill="#F2A541" />
        <ellipse cx="0" cy="-26" rx="38" ry="14" fill="#F6E7D3" />
        <ellipse cx="3" cy="-26" rx="28" ry="8.5" fill="#6B3F22" />
      </g>
      <path d="M79 78c3-9 11-8 13 0 2 6 7 8 15 6 14-4 27-2 35 2 12-4 25-2 30 5 12-1 20 4 14 8-12 6-32 4-46 3-16 2-32 2-44 0-13-2-19-12-17-24z" fill="#6B3F22" stroke="#2A1A12" strokeWidth="4" strokeLinejoin="round" />
      {/* O café de dentro por cima, para a poça sair da xícara sem linha no meio */}
      <ellipse cx="3" cy="-26" rx="26" ry="6.5" transform={deitada} fill="#6B3F22" />
      <path d="M112 92c8-3 17-3 24-1" fill="none" stroke="#F6E7D3" strokeWidth="4" strokeLinecap="round" />
      <circle cx="163" cy="74" r="4" fill="#6B3F22" stroke="#2A1A12" strokeWidth="3" />
      <circle cx="184" cy="81" r="3" fill="#6B3F22" stroke="#2A1A12" strokeWidth="3" />
    </svg>
  );
}

/** A xícara vazia, vista de cima, só com a marquinha do café (dados que sumiram). */
export function XicaraVazia({ tam = 110 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 120 120" aria-hidden="true" focusable="false" className="xicara">
      <rect x="92" y="52" width="24" height="20" rx="10" fill="var(--sombra)" />
      <rect x="88" y="48" width="24" height="20" rx="10" fill="#F2A541" stroke="#2A1A12" strokeWidth="4" />
      <circle cx="58" cy="62" r="46" fill="var(--sombra)" />
      <circle cx="54" cy="58" r="46" fill="#F2A541" stroke="#2A1A12" strokeWidth="4" />
      <circle cx="54" cy="58" r="33" fill="#F6E7D3" stroke="#2A1A12" strokeWidth="4" />
      <circle cx="54" cy="58" r="21" fill="none" stroke="#6B3F22" strokeWidth="4" strokeLinecap="round" strokeDasharray="58 12 26 10 16 10" transform="rotate(-70 54 58)" />
    </svg>
  );
}

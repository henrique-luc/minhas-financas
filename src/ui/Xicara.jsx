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

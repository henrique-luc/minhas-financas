// O café que mostra informação: a xícara do mês (de lado, com o nível do que
// resta), o pote de grãos das metas, o coador da comanda e o saco do vale. São
// decorativos para leitores de tela: o mesmo número está sempre escrito ao lado.

import { useId, useState } from 'react';

const TRACO = '#2A1A12';
const CAFE = '#6B3F22';
const LEITE = '#F6E7D3';

// ---------------------------------------------------------------------------
// Xícara: por dentro, o café vai de y=34 (cheia) a y=89 (vazia)
// ---------------------------------------------------------------------------

const CORPO = 'M16 26h78l-5 48a26 26 0 0 1-26 23H47a26 26 0 0 1-26-23z';
const DENTRO = 'M24 34h62l-4 39a19 19 0 0 1-19 16H47a19 19 0 0 1-19-16z';
const ASA = 'M91 40h6a15 15 0 0 1 0 30h-9';

/** pct: quanto resta (0 a 100). modo: '' | 'espera' (nada entrou ainda) | 'seca' (saiu tudo, ou mais) */
function CorpoXicara({ pct, modo }) {
  const recorte = useId();
  // Um restinho sempre aparece, para não parecer vazia antes da hora.
  const y = 89 - 55 * Math.max(pct > 0 ? 0.09 : 0, Math.min(1, pct / 100));
  return (
    <>
      <g transform="translate(4 4)" fill="var(--sombra)" stroke="var(--sombra)" strokeWidth="4" strokeLinejoin="round">
        <path d={CORPO} />
        <path d={ASA} fill="none" strokeWidth="13" />
        <rect x="6" y="100" width="98" height="11" rx="5.5" />
      </g>
      <path d={ASA} fill="none" stroke={TRACO} strokeWidth="13" />
      <path d={ASA} fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
      <rect x="6" y="100" width="98" height="11" rx="5.5" fill="#FFFFFF" stroke={TRACO} strokeWidth="4" />
      <path d={CORPO} fill="#FFFFFF" stroke={TRACO} strokeWidth="4" strokeLinejoin="round" />
      <clipPath id={recorte}><path d={DENTRO} /></clipPath>
      <path d={DENTRO} fill={LEITE} />
      <g clipPath={`url(#${recorte})`}>
        {modo === 'espera' && <path d="M20 41h70" fill="none" stroke={CAFE} strokeWidth="3.5" strokeDasharray="7 6" />}
        {modo === 'seca' && (
          <>
            <path d="M20 84h70v10H20z" fill={CAFE} />
            <path d="M22 47h15M44 47h7" stroke={CAFE} strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {!modo && (
          <g className="xic-nivel" style={{ transform: `translateY(${y.toFixed(1)}px)` }}>
            <path d="M10 0h90v70H10z" fill={CAFE} />
            <path d="M10 0h90" stroke={TRACO} strokeWidth="3.5" />
          </g>
        )}
      </g>
      <path d={DENTRO} fill="none" stroke={TRACO} strokeWidth="3" strokeLinejoin="round" />
    </>
  );
}

/** A xícara do mês. O tamanho vem do CSS (.xic). */
export function XicaraMes({ pct = 0, modo = '' }) {
  return (
    <svg className="xic" viewBox="0 0 120 118" aria-hidden="true" focusable="false">
      {pct >= 10 && !modo && (
        <g fill="none" stroke={TRACO} strokeWidth="3.5" strokeLinecap="round">
          <path d="M43 18c-5-5 4-8 0-14M56 18c-5-5 4-8 0-14M69 18c-5-5 4-8 0-14" />
        </g>
      )}
      <CorpoXicara pct={pct} modo={modo} />
    </svg>
  );
}

/** Coador pingando na xícara (comanda do mês coado) */
export function Coador({ pct = 0, modo = '' }) {
  return (
    <svg className="coador" viewBox="0 0 130 176" aria-hidden="true" focusable="false">
      <g transform="translate(4 4)" fill="var(--sombra)" stroke="var(--sombra)" strokeWidth="4" strokeLinejoin="round">
        <path d="M15 4h88L76 46H42z" />
        <rect x="27" y="46" width="64" height="9" rx="4.5" />
      </g>
      <path d="M94 20h7a9 9 0 0 1 0 18h-14" fill="none" stroke={TRACO} strokeWidth="11" />
      <path d="M94 20h7a9 9 0 0 1 0 18h-14" fill="none" stroke="#FFFFFF" strokeWidth="4" />
      <path d="M15 4h88L93 20H25z" fill={LEITE} stroke={TRACO} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M18 13h82L76 46H42z" fill="#FFFFFF" stroke={TRACO} strokeWidth="4" strokeLinejoin="round" />
      <path d="M48 22l5 15M59 22v15M70 22l-5 15" fill="none" stroke={TRACO} strokeWidth="3" strokeLinecap="round" />
      <rect x="27" y="46" width="64" height="9" rx="4.5" fill="#FFFFFF" stroke={TRACO} strokeWidth="4" />
      <path className="pinga" d="M59 61c4 5 5 7 5 9a5 5 0 0 1-10 0c0-2 1-4 5-9z" fill={CAFE} stroke="var(--contorno)" strokeWidth="2.5" strokeLinejoin="round" />
      <g transform="translate(4 58)"><CorpoXicara pct={pct} modo={modo} /></g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Pote da meta: 10 grãos nas listas e 20 no detalhe
// ---------------------------------------------------------------------------

const GIROS = [28, -40, 72, 14, -22, 52, -64, 36, -12, 62, -34, 20, -70, 44, -18, 66, -48, 30, -8, 56];

/** Onde fica cada grão, de baixo para cima, e o desenho dele: [casca, fenda] */
function graos(total) {
  const lugares = [];
  let [rx, ry] = [9.4, 12.4];
  if (total === 10) [[27, 52, 77], [39.5, 64.5], [27, 52, 77], [39.5, 64.5]].forEach((l, i) => l.forEach((x) => lugares.push([x, 94 - 19.5 * i])));
  else {
    [rx, ry] = [7, 9.4];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) lugares.push([(i % 2 ? 29.5 : 20.5) + 18 * j, 97.5 - 16 * i]);
  }
  return lugares.map(([x, y], i) => {
    const a = (GIROS[i] * Math.PI) / 180;
    const p = (k) => (x - Math.sin(a) * k).toFixed(1) + ' ' + (y + Math.cos(a) * k).toFixed(1);
    const arco = `A${rx} ${ry} ${GIROS[i]} 1 1 `;
    return [`M${p(-ry)}${arco}${p(ry)}${arco}${p(-ry)}z`, `M${p(-ry * 0.56)}L${p(ry * 0.56)}`];
  });
}
const GRAOS = { 10: graos(10), 20: graos(20) };

/**
 * n: quantos grãos já completou. total: 10 ou 20. tampa: cor da tampa (meta que chegou).
 * de: quantos já estavam no pote ao abrir; os grãos novos caem (também quando n aumenta com o pote na tela).
 */
export function Pote({ n, total = 10, tam = 58, tampa, de = n }) {
  const [antes, setAntes] = useState({ n, de });
  if (antes.n !== n) setAntes({ n, de: antes.n });
  const traco = (v) => +((v * 104) / tam).toFixed(1);
  const [linha, casca, fenda] = [traco(2.6), traco(total === 10 ? 1.5 : 2), traco(total === 10 ? 2 : 3)];
  return (
    <svg className="pote" width={tam} height={Math.round((tam * 120) / 104)} viewBox="0 0 104 120" aria-hidden="true" focusable="false">
      <rect x="12" y="28" width="88" height="88" rx="20" fill="var(--sombra)" stroke="var(--sombra)" strokeWidth={linha} />
      <rect x="8" y="24" width="88" height="88" rx="20" fill="var(--superficie)" />
      {GRAOS[total].slice(0, n).map(([c, f], i) => (
        <g key={i} className={i >= antes.de ? 'cai' : undefined} style={i > antes.de ? { animationDelay: Math.min(i - antes.de, 8) * 0.09 + 's' } : undefined}>
          <path d={c} fill="var(--caramelo)" stroke={TRACO} strokeWidth={casca} />
          <path d={f} fill="none" stroke={TRACO} strokeWidth={fenda} strokeLinecap="round" />
        </g>
      ))}
      <rect x="8" y="24" width="88" height="88" rx="20" fill="none" stroke="var(--contorno)" strokeWidth={linha} />
      <rect x="20" y="11" width="64" height="13" rx="5" fill="var(--superficie)" stroke="var(--contorno)" strokeWidth={linha} />
      {tampa && <rect x="14" y="3" width="76" height="17" rx="6" fill={tampa} stroke="var(--contorno)" strokeWidth={linha} />}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Saco de café do vale: a janela dele mostra quanto resta
// ---------------------------------------------------------------------------

const SACO = 'M17 30h76l3 78a9 9 0 0 1-9 9H23a9 9 0 0 1-9-9z';
/** Os grãos atrás da janela, de baixo para cima: [x, y, giro] */
const NO_SACO = [
  [34, 100, 30], [46, 102, -38], [58, 100, 62], [70, 102, 12], [40, 90, -60], [52, 91, 24], [64, 89, -20], [76, 91, 48],
  [34, 80, 70], [46, 81, -12], [58, 79, 40], [70, 81, -52], [40, 70, 16], [52, 71, -34], [64, 69, 58], [76, 71, -8],
  [34, 60, -48], [46, 61, 34], [58, 59, -16], [70, 61, 66], [40, 50, 44], [52, 51, -62], [64, 49, 10], [76, 51, -36],
];

/** pct: quanto resta do vale (0 a 100). cor: a do vale, na faixa que fecha o saco. */
export function Saco({ pct = 0, cor, tam = 96 }) {
  const janela = useId();
  // Um restinho sempre aparece, como na xícara. O que já saiu é uma tampa branca que desce.
  const y = 108 - 62 * Math.max(0.13, Math.min(1, pct / 100));
  return (
    <svg className="saco" width={tam} height={Math.round((tam * 124) / 110)} viewBox="0 0 110 124" aria-hidden="true" focusable="false">
      <path d={SACO} transform="translate(5 5)" fill="var(--sombra)" stroke="var(--sombra)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24 6h62l4 20H20z" fill="#D3A871" stroke={TRACO} strokeWidth="4" strokeLinejoin="round" />
      <path d={SACO} fill="#EBCB9E" stroke={TRACO} strokeWidth="4" strokeLinejoin="round" />
      <rect x="10" y="22" width="90" height="12" rx="5" fill={cor} stroke={TRACO} strokeWidth="4" />
      <clipPath id={janela}><rect x="27" y="45" width="56" height="63" rx="11" /></clipPath>
      <g clipPath={`url(#${janela})`}>
        {pct > 0 ? (
          <>
            <path d="M20 40h70v75H20z" fill="#3F2414" />
            {NO_SACO.map(([x, gy, giro]) => (
              <g key={x + '-' + gy} transform={`rotate(${giro} ${x} ${gy})`}>
                <ellipse cx={x} cy={gy} rx="5.2" ry="7.2" fill={CAFE} stroke={TRACO} strokeWidth="1.6" />
                <path d={`M${x} ${gy - 4}v8`} stroke={TRACO} strokeWidth="1.8" strokeLinecap="round" />
              </g>
            ))}
            <g className="xic-nivel" style={{ transform: `translateY(${y.toFixed(1)}px)` }}>
              <path d="M20-80h70V0H20z" fill="#FFFFFF" />
              <path d="M20 0h70" stroke={TRACO} strokeWidth="3" />
            </g>
          </>
        ) : (
          <>
            <path d="M20 40h70v75H20z" fill="#FFFFFF" />
            <path d="M36 64h16M59 64h7" stroke={CAFE} strokeWidth="3" strokeLinecap="round" />
            <path d="M40 102h.1M52 104h.1M63 102h.1" stroke={CAFE} strokeWidth="4" strokeLinecap="round" />
          </>
        )}
      </g>
      <rect x="27" y="45" width="56" height="63" rx="11" fill="none" stroke={TRACO} strokeWidth="3.5" />
    </svg>
  );
}

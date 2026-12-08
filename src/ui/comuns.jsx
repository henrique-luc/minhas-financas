// Peças pequenas reaproveitadas nas várias telas.

import { S, commit } from '../lib/store.js';
import { pc } from '../lib/calc.js';
import { az } from '../lib/util.js';
import Icone from './Icone.jsx';

/** Etiqueta colorida com o nome do cartão / forma de pagamento */
export function Chip({ n }) {
  if (!n) return null;
  return <span className="chip" style={{ background: pc(n) }}>{n}</span>;
}

/** Quadro amarelo do topo: título, valor grande e números menores */
export function Hero({ titulo, valor, itens }) {
  return (
    <div className="hero">
      <small>{titulo}</small>
      <div className="big">{valor}</div>
      <div className="g4">
        {itens.map(([rotulo, v]) => (
          <div key={rotulo}><b>{v}</b><span>{rotulo}</span></div>
        ))}
      </div>
    </div>
  );
}

/** Campo com rótulo, usado nas janelas */
export function Campo({ rotulo, ...props }) {
  return (
    <label className="fl">
      {rotulo}
      <input {...props} />
    </label>
  );
}

/** Lista de categorias para escolher */
export function SelectCategoria({ value, onChange, vazio = 'Sem categoria', ...props }) {
  const l = S.cats.slice().sort(az);
  if (value && l.indexOf(value) < 0) l.push(value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">{vazio}</option>
      {l.map((c) => <option key={c}>{c}</option>)}
    </select>
  );
}

/** Seta das seções que abrem e fecham */
export function Seta({ fechado }) {
  return <span className={'ar' + (fechado ? ' fechado' : '')}><Icone n="abaixo" /></span>;
}

/** Seção que abre e fecha ao clicar no título. Lembra o estado em S.cl[chave]. aberta=true força aberta (ex.: durante uma busca). */
export function Recolhivel({ chave, titulo, aberta, children }) {
  const fechado = !aberta && !!(S.cl && S.cl[chave]);
  const alternar = () => {
    S.cl = S.cl || {};
    S.cl[chave] = !S.cl[chave];
    commit();
  };
  return (
    <div className="sec">
      <h2
        className="tg"
        role="button"
        tabIndex={0}
        aria-expanded={!fechado}
        onClick={alternar}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            alternar();
          }
        }}
      >
        <Seta fechado={fechado} /> <span>{titulo}</span>
      </h2>
      {!fechado && <div>{children}</div>}
    </div>
  );
}

/** Copia um texto para a área de transferência. Devolve uma Promise<boolean>. */
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = texto;
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** Lista ou página vazia: a xícara, um título opcional e a dica do que fazer. */
export function Vazio({ titulo, children, cartao }) {
  return (
    <div className={'empty vazio' + (cartao ? ' sec' : '')}>
      <Icone n="cafe" tam={cartao ? 32 : 22} className="vz-ico" />
      <div>
        {titulo && <b>{titulo}</b>}
        <span>{children}</span>
      </div>
    </div>
  );
}

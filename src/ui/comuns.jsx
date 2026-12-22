// Peças pequenas reaproveitadas nas várias telas.

import { S, commit } from '../lib/store.js';
import { pc } from '../lib/calc.js';
import { az, letraSobre } from '../lib/util.js';
import Icone from './Icone.jsx';
import { Xicara } from './Xicara.jsx';

/** Etiqueta colorida com o nome do cartão / forma de pagamento */
export function Chip({ n }) {
  if (!n) return null;
  const cor = pc(n);
  return <span className="chip" style={{ background: cor, color: letraSobre(cor) }}>{n}</span>;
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
export function Recolhivel({ id, chave, titulo, aberta, children }) {
  const fechado = !aberta && !!(S.cl && S.cl[chave]);
  const alternar = () => {
    S.cl = S.cl || {};
    S.cl[chave] = !S.cl[chave];
    commit();
  };
  return (
    <div className="sec" id={id}>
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
/**
 * Página inteira vazia (sem nenhuma dívida, assinatura, meta ou lançamento no ano):
 * a mesma em todas as páginas. Xícara grande, título, explicação e um botão no centro.
 * "sozinha" ocupa a altura da janela (quando não há mais nada na página).
 */
export function TelaVazia({ titulo, children, botao, aoClicar, sozinha, rotulo }) {
  return (
    <section className={'sec tela-vazia' + (sozinha ? ' sozinha' : '')} aria-label={rotulo || titulo}>
      <Xicara tam={120} />
      <h2>{titulo}</h2>
      <p className="mu">{children}</p>
      {botao && (
        <button type="button" className="btn pri" onClick={aoClicar}>
          <Icone n="mais" /> {botao}
        </button>
      )}
    </section>
  );
}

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

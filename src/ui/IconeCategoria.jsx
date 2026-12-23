// Ícones das categorias: a mesma grade dos outros (24px, traço 2, na cor do texto), num
// quadrinho leite. Qual é o de cada categoria: src/lib/categorias.js. O nome da categoria
// está sempre escrito ao lado, então o desenho é decorativo para leitores de tela.

import { iconeDe } from '../lib/categorias.js';
import Icone from './Icone.jsx';

/** id: [nome para quem escolhe, desenho] */
export const ICONES_CATEGORIA = {
  casa: ['Casa', <><path d="M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" /><path d="M10 20.5v-6h4v6" /></>],
  mercado: ['Mercado', <><path d="M3 4.5h2.4l2.4 10.5h9.8l2.4-7.5H6.1" /><circle cx="9" cy="19" r="1.4" /><circle cx="16.5" cy="19" r="1.4" /></>],
  bomba: ['Combustível', <><path d="M5 20.5v-15A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5v15M3.5 20.5h12M8 8h3" /><path d="M14 12h1a1.5 1.5 0 0 1 1.5 1.5V16a1.75 1.75 0 0 0 3.5 0V9.5L17 6.5" /></>],
  talher: ['Comida', <path d="M7 3.5v17M4.5 3.5V8a2.5 2.5 0 0 0 5 0V3.5M17.5 20.5v-17c-2.6 1-3.7 4-3.7 7.6v2.4h3.7" />],
  repete: ['Assinatura', <><path d="M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9" /><path d="M18 3.5v4h-4M6 20.5v-4h4" /></>],
  luz: ['Luz', <path d="M9.5 17.2c0-2-3.2-3.4-3.2-7.4a5.7 5.7 0 0 1 11.4 0c0 4-3.2 5.4-3.2 7.4zM10.5 20.5h3" />],
  gota: ['Água', <path d="M12 3.5c3.6 4.3 6 7.2 6 10.6a6 6 0 0 1-12 0c0-3.4 2.4-6.3 6-10.6z" />],
  wifi: ['Internet', <path d="M3.5 9.6a12.4 12.4 0 0 1 17 0M6.6 13.2a7.8 7.8 0 0 1 10.8 0M9.7 16.6a3.4 3.4 0 0 1 4.6 0M12 19.8v.1" />],
  fone: ['Telefone', <><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 17.8h2" /></>],
  escudo: ['Seguro', <><path d="M12 3.5l7 2.6v5.4c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6.1z" /><path d="M9.2 12l2 2 3.8-3.9" /></>],
  saude: ['Saúde', <path d="M12 20S4.5 15.4 4.5 9.9A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />],
  livro: ['Estudo', <path d="M12 6.8c-2-1.5-5-2-8-2v13c3 0 6 .5 8 2 2-1.5 5-2 8-2v-13c-3 0-6 .5-8 2zM12 6.8v13" />],
  ingresso: ['Lazer', <><path d="M4 8.2a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 8.2v1.6a2.2 2.2 0 0 0 0 4.4v1.6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 15.8v-1.6a2.2 2.2 0 0 0 0-4.4z" /><path d="M13.5 10v4" /></>],
  mala: ['Viagem', <><rect x="4" y="8" width="16" height="12" rx="2.5" /><path d="M9 8V5.7A1.7 1.7 0 0 1 10.7 4h2.6A1.7 1.7 0 0 1 15 5.7V8M9 12v4M15 12v4" /></>],
  presente: ['Presente', <><rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5.5 12.5v8h13v-8M12 8.5v12M12 8.5C10.5 4 7.3 3.8 7.3 6S9.8 8.5 12 8.5zM12 8.5c1.5-4.5 4.7-4.7 4.7-2.5S14.2 8.5 12 8.5z" /></>],
  roupa: ['Roupa', <path d="M8.5 4L3.5 7l2 4 2-1v10h9V10l2 1 2-4-5-3a3.5 3.5 0 0 1-7 0z" />],
  outros: ['Outros', <path d="M6 12h.1M12 12h.1M18 12h.1" strokeWidth="3.5" />],
  etiqueta: ['Etiqueta', <><path d="M4 4.5h7.2l8.8 8.8-6.7 6.7L4.5 11.2z" /><path d="M8.3 8.8v.1" /></>],
  onibus: ['Ônibus', <><rect x="5" y="4" width="14" height="13" rx="2.5" /><path d="M5 11h14M8 17v2.5M16 17v2.5M8.5 14h.1M15.5 14h.1" /></>],
  carro: ['Carro', <path d="M4 16.5v-4.2l2.1-5A1.5 1.5 0 0 1 7.5 6.3h9a1.5 1.5 0 0 1 1.4 1l2.1 5v4.2zM4 12.3h16M6.5 16.5v2M17.5 16.5v2" />],
  pata: ['Bichos', <><path d="M12 12.3c-2.6 0-4.7 2.3-4.7 4.5 0 1.7 1.3 2.7 2.8 2.4 1.3-.3 2.5-.3 3.8 0 1.5.3 2.8-.7 2.8-2.4 0-2.2-2.1-4.5-4.7-4.5z" /><path d="M5.2 11.4v.1M9.2 7.2v.1M14.8 7.2v.1M18.8 11.4v.1" strokeWidth="3.4" /></>],
  bebe: ['Filhos', <><path d="M8.5 9.5h7M9.5 9.5V7.5h5v2M12 7.5V4.5" /><path d="M8.5 9.5a1.5 1.5 0 0 0-.8 1.3v7.7a2 2 0 0 0 2 2h4.6a2 2 0 0 0 2-2v-7.7a1.5 1.5 0 0 0-.8-1.3M7.7 13.5h3M7.7 16.8h3" /></>],
  tesoura: ['Beleza', <><circle cx="6.5" cy="7" r="2.5" /><circle cx="6.5" cy="17" r="2.5" /><path d="M8.7 8.3L20 16.5M8.7 15.7L20 7.5" /></>],
  peso: ['Academia', <path d="M7.5 7v10M16.5 7v10M4.2 9.5v5M19.8 9.5v5M7.5 12h9" />],
  cafe: ['Café', <><path d="M5 10h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" /><path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5c-1 1.4 1 2.4 0 4M12.5 3.5c-1 1.4 1 2.4 0 4" /></>],
  chave: ['Conserto', <path d="M15.3 4.7a4.5 4.5 0 0 0-5.7 5.7L4.3 15.7a2.1 2.1 0 0 0 0 3l1 1a2.1 2.1 0 0 0 3 0l5.3-5.3a4.5 4.5 0 0 0 5.7-5.7l-2.9 2.9-3.2-.8-.8-3.2z" />],
  banco: ['Impostos', <path d="M4 9.5L12 4.5l8 5zM6.5 9.5v7M10.2 9.5v7M13.8 9.5v7M17.5 9.5v7M4 19.8h16" />],
  nota: ['Música', <><path d="M9 17.5V6.2l9.5-2v11.3" /><circle cx="6.8" cy="17.5" r="2.2" /><circle cx="16.3" cy="15.5" r="2.2" /></>],
  tela: ['Eletrônicos', <><rect x="4.5" y="5" width="15" height="10.5" rx="2" /><path d="M2.5 19h19" /></>],
  sofa: ['Móveis', <><path d="M5.5 11V8.5A2.5 2.5 0 0 1 8 6h8a2.5 2.5 0 0 1 2.5 2.5V11" /><path d="M3.5 13a2 2 0 0 1 4 0v1.5h9V13a2 2 0 0 1 4 0v5h-17zM6 18v1.5M18 18v1.5" /></>],
};

export function DesenhoCategoria({ id, tam = 22 }) {
  const [, desenho] = ICONES_CATEGORIA[id] || ICONES_CATEGORIA.etiqueta;
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {desenho}
    </svg>
  );
}

/** O quadrinho com o ícone da categoria c. Sem categoria, n usa um ícone do app (entrada, guardado...). */
export function IconeCategoria({ c, n }) {
  return <span className="bic">{n ? <Icone n={n} tam={22} /> : <DesenhoCategoria id={iconeDe(c)} />}</span>;
}

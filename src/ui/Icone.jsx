// Ícones do Coffree (design system "Coffree", grupo Icones): grade de 24px,
// traço 2px, pontas arredondadas, na cor do texto (currentColor), para
// funcionarem nos temas claro e escuro. Sem emoji na interface.

const CAMINHOS = {
  // Navegação
  inicio: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" />,
  mes: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14.5h2" /></>,
  proximos: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4M8 15.2h7.5M13 12.7l2.5 2.5-2.5 2.5" /></>,
  agenda: <><rect x="6" y="3.5" width="13.5" height="17" rx="2" /><path d="M4 8h4M4 12h4M4 16h4M11.5 9H16M11.5 13h3" /></>,
  ano: <path d="M4 20h16M7.5 16.5v-4M12 16.5V7.5M16.5 16.5v-7" />,
  metas: <><path d="M7 4h10M6 7.5h12V18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" /><ellipse cx="12" cy="14.2" rx="2.2" ry="3.4" transform="rotate(30 12 14.2)" /><path d="M12.9 12.6l-1.8 3.2" /></>,
  dividas: <><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  compras: <><path d="M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z" /><path d="M9 10V6.5a3 3 0 0 1 6 0V10" /></>,
  assinaturas: <><path d="M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9" /><path d="M18 3.5v4h-4M6 20.5v-4h4" /></>,
  ajustes: <><path d="M4 7h9M18 7h2M4 17h4M13 17h7" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="10.5" cy="17" r="2.5" /></>,
  // Ações
  mais: <path d="M12 5v14M5 12h14" />,
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  editar: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>,
  excluir: <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7" />,
  anterior: <path d="M15 5l-7 7 7 7" />,
  proximo: <path d="M9 5l7 7-7 7" />,
  abaixo: <path d="M5 9l7 7 7-7" />,
  buscar: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.4-4.4" /></>,
  trancado: <><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>,
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  estrela: <path d="M12 4l2.4 5 5.5.7-4 3.8 1 5.4L12 16.3l-4.9 2.6 1-5.4-4-3.8 5.5-.7z" />,
  desce: <path d="M4 7l6 6 3.5-3.5L20 16M20 11v5h-5" />,
  presente: <><rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5.5 12.5v8h13v-8M12 8.5v12M12 8.5C10.5 4 7.3 3.8 7.3 6S9.8 8.5 12 8.5zM12 8.5c1.5-4.5 4.7-4.7 4.7-2.5S14.2 8.5 12 8.5z" /></>,
  cartao: <><rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="M3 10h18M7 14.5h3" /></>,
  alerta: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.4v.1" /></>,
  sino: <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5zM10.3 21h3.4" />,
  ir: <path d="M8 16L16 8M9 8h7v7" />,
  desfazer: <path d="M9 14L4.5 9.5 9 5M4.5 9.5H15a5 5 0 0 1 0 10h-3" />,
  pular: <path d="M5 6l7 6-7 6M17.5 6v12" />,
  pausa: <><rect x="4" y="4" width="16" height="16" rx="5" /><path d="M10 9v6M14 9v6" /></>,
  arquivar: <><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></>,
  juntar: <><path d="M6 4v5a5 5 0 0 0 5 5h7M18 20v-5a5 5 0 0 0-5-5" /><path d="M15 11l3 3-3 3" /></>,
  tabela: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10" /></>,
  arquivo: <><path d="M6 3.5h8l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" /><path d="M13.5 3.5V8.5h5M8 13h8M8 16.5h5" /></>,
  imagem: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="8.8" cy="9.6" r="1.6" /><path d="M4 17l4.8-4.3 3.4 2.9 3.6-3.6 4.4 4.2" /></>,
  planilha: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M4 15h16M10 3v18" /></>,
  pasta: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  tela: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  recolher: <><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M9 4v16M16 10l-2 2 2 2" /></>,
  expandir: <><rect x="3.5" y="4" width="17" height="16" rx="3" /><path d="M9 4v16M14 10l2 2-2 2" /></>,
  lua: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  sol: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  // Dinheiro (guardado = o grão-cofre)
  entrada: <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" />,
  saida: <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14" />,
  guardado: <><ellipse cx="12" cy="12" rx="5.5" ry="8.5" transform="rotate(30 12 12)" /><path d="M14 8.6l-4 6.8" /></>,
  // Tutorial
  pessoas: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5c.4-3.4 2.8-5.4 6-5.4s5.6 2 6 5.4M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6c2 .7 3.2 2.4 3.5 4.9" /></>,
  carimbo: <><circle cx="12" cy="12" r="8.5" /><path d="M8.5 12.3l2.5 2.5 4.6-5" /></>,
  cafe: <><path d="M5 10h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" /><path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5c-1 1.4 1 2.4 0 4M12.5 3.5c-1 1.4 1 2.4 0 4" /></>,
};

/** <Icone n="editar" /> — tamanho padrão 20px. Decorativo: o botão em volta deve ter aria-label. */
export default function Icone({ n, tam = 20, className = 'ico', ...props }) {
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      {CAMINHOS[n]}
    </svg>
  );
}

/** O logo: o grão-cofre (grão de café alongado cujo sulco é a fenda de um cofre). */
export function GraoCofre({ tam = 38 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <ellipse cx="65" cy="65" rx="34" ry="46" transform="rotate(30 65 65)" fill="var(--sombra)" />
      <ellipse cx="60" cy="60" rx="34" ry="46" transform="rotate(30 60 60)" fill="#F2A541" stroke="#2A1A12" strokeWidth="5" />
      <rect x="55" y="30" width="10" height="60" rx="5" transform="rotate(30 60 60)" fill="#2A1A12" />
    </svg>
  );
}

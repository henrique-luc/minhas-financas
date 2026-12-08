// Páginas trancadas na versão distribuída. Elas aparecem no menu com um cadeado
// e avisam "em breve" ao clicar. Para liberar uma página, REMOVA o nome dela da
// lista e lance uma versão nova.
//
// Nomes possíveis: "ano" (Ano), "metas" (Metas), "mae" (Dívidas), "lista" (Compras),
// "str" (Assinaturas), "cfg" (Ajustes).
const PAGINAS_BLOQUEADAS_NA_VERSAO = ['ano', 'metas', 'mae', 'lista'];

// Para testar as páginas trancadas sem publicar: rode com VITE_LIBERAR_TUDO=1.
export const PAGINAS_BLOQUEADAS = import.meta.env.VITE_LIBERAR_TUDO ? [] : PAGINAS_BLOQUEADAS_NA_VERSAO;

// [chave da página, ícone (veja src/ui/Icone.jsx), nome]
export const ABAS = [
  ['mes', 'mes', 'Mês'],
  ['ano', 'ano', 'Ano'],
  ['metas', 'metas', 'Metas'],
  ['mae', 'dividas', 'Dívidas'],
  ['lista', 'compras', 'Compras'],
  ['str', 'assinaturas', 'Assinaturas'],
  ['cfg', 'ajustes', 'Ajustes'],
];

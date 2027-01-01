// Páginas trancadas na versão distribuída. Elas aparecem no menu com um cadeado
// e avisam "em breve" ao clicar. Para liberar uma página, REMOVA o nome dela da
// lista e lance uma versão nova.
//
// Nomes possíveis: "agd" (Agenda), "prox" (Próximos meses), "ano" (Ano), "metas" (Metas), "mae" (Dívidas),
// "str" (Assinaturas), "cfg" (Ajustes).
const PAGINAS_BLOQUEADAS_NA_VERSAO = [];

// Para testar as páginas trancadas sem publicar: rode com VITE_LIBERAR_TUDO=1.
export const PAGINAS_BLOQUEADAS = import.meta.env.VITE_LIBERAR_TUDO ? [] : PAGINAS_BLOQUEADAS_NA_VERSAO;

// [chave da página, ícone (veja src/ui/Icone.jsx), nome]
export const ABAS = [
  ['mes', 'mes', 'Mês'],
  ['agd', 'agenda', 'Agenda'],
  ['prox', 'proximos', 'Próximos meses'],
  ['ano', 'ano', 'Ano'],
  ['metas', 'metas', 'Metas'],
  ['mae', 'dividas', 'Dívidas'],
  ['str', 'assinaturas', 'Assinaturas'],
  ['cfg', 'ajustes', 'Ajustes'],
];

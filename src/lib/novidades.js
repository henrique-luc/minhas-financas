/**
 * O que mudou em cada versão, em palavras de quem usa. A mais nova vem primeiro.
 *
 * É o texto da página de baixar no GitHub (.github/pagina/pagina.mjs) e do quadro de novidades do app
 * (src/ui/Novidades.jsx), sempre do jeito que está aqui.
 * Toda versão precisa de um item: sem ele, os testes falham e a versão não sai.
 *
 * p: 1 = principal, entra no quadro que aparece depois de atualizar (até 4). Versão que só conserta
 *    coisas não tem nenhum, e o quadro não aparece.
 * ir = para onde leva o botão "Ver" (DESTINOS, em src/ui/Novidades.jsx). Sem lugar para mostrar, sem botão.
 */
export const NOVIDADES = [
  {
    v: '2.22.0',
    itens: [
      { t: 'Agenda', d: 'um calendário que se preenche sozinho com contas, faturas, salário e o que mais tem dia.', p: 1, ir: 'agenda' },
      { t: 'Dia mais apertado', d: 'veja quanto deve ter no banco em cada dia, e qual é o pior deles.', p: 1, ir: 'agenda' },
      { t: 'Lembretes', d: 'anote dentista ou IPVA num dia, com valor ou sem. Dá para repetir e adiar.', p: 1, ir: 'agenda' },
      { t: 'Avisos', d: 'os lembretes e as faturas aparecem quando você liga o computador (no Windows) e nos avisos do Mês.' },
      { t: 'Gasto que vem', d: 'agora dá para escolher também o dia.' },
      { t: 'Botão do canto', d: 'no alto da página ele aparece sempre com o nome, e só vira + quando você rola.' },
      { t: 'Cartões em Ajustes', d: 'cada um em uma linha só, com o dia em que você paga o que comprar hoje.' },
      { t: 'Cartão padrão', d: 'agora é uma escolha só, embaixo da lista.' },
      { t: 'Quem vai te dever', d: 'em Divididos, a parte das pessoas nos gastos previstos já aparece, também nos meses que vêm. E a busca não esconde mais esse cartão.' },
    ],
  },
  {
    v: '2.21.0',
    itens: [
      { t: 'Prêmio do cartão', d: 'escolha o que você ganha quando juntar os carimbos do ano.', p: 1, ir: 'premio' },
      { t: 'Comanda do ano', d: 'em janeiro, veja em um papel só como o ano fechou.', p: 1 },
      { t: 'Só a minha parte', d: 'a comparação com o ano anterior também conta só a sua parte.' },
      { t: 'Resumo do ano', d: 'os valores não encostam mais na borda dos cartões na janela média.' },
    ],
  },
  {
    v: '2.20.2',
    itens: [
      { t: 'Visual mais certinho', d: 'campos, caixinhas de marcar, dicas e espaços ficaram iguais em todas as janelas.' },
      { t: 'Gastos por categoria', d: 'o texto não quebra mais em várias linhas na coluna estreita.' },
      { t: 'Quem te deve', d: 'um nome comprido não fica mais por cima do valor.' },
    ],
  },
  {
    v: '2.20.1',
    itens: [
      { t: 'Botão do canto', d: 'encolhe para só o + quando você rola a página, e não tampa mais os outros botões.' },
    ],
  },
  {
    v: '2.20.0',
    itens: [
      { t: 'Ajuda em cada página', d: 'clique no ? ao lado do título para ver o que ela faz.', p: 1, ir: 'explicacao' },
      { t: 'Contas que se repetem', d: 'marque aluguel, luz e internet de uma vez só.', p: 1, ir: 'contas' },
      { t: 'Novidades', d: 'depois de atualizar, um quadro no canto mostra o que mudou. Ele também fica em Ajustes.', p: 1, ir: 'ajuda' },
      { t: 'Primeiros passos', d: 'quem começa agora monta o mês em cinco etapas.' },
      { t: 'Saudação', d: 'com o seu nome em Ajustes, o Mês cumprimenta você.' },
    ],
  },
  {
    v: '2.19.0',
    itens: [
      { t: 'Fatura em PDF ou print', d: 'solte o arquivo em Importar, e o Coffree lê as compras para você.', p: 1, ir: 'importar' },
      { t: 'Conferência', d: 'a soma é comparada com o total da fatura, e o que ficou em dúvida aparece destacado.', p: 1 },
      { t: 'Tudo no seu computador', d: 'a leitura funciona sem internet, e a fatura não é enviada para ninguém.' },
      { t: 'OFX e CSV', d: 'agora dá para corrigir a data e o valor antes de importar.', p: 1, ir: 'importar' },
    ],
  },
  {
    v: '2.18.0',
    itens: [
      { t: 'Fatura', d: 'clique nela para ver as compras, a sua parte e conferir com o banco.', p: 1, ir: 'fatura' },
      { t: 'Estorno', d: 'anote o dinheiro que voltou. Se a compra era dividida, a pessoa também paga menos.', p: 1, ir: 'estorno' },
      { t: 'Ano', d: 'veja só a sua parte dos gastos.' },
      { t: 'Assinatura anual', d: 'o Coffree avisa 7 dias antes da cobrança.' },
      { t: 'Segunda cópia', d: 'guarde os dados também no OneDrive ou num pendrive.', p: 1, ir: 'copia' },
      { t: 'Teclado', d: 'N abre um lançamento novo e Enter salva.' },
    ],
  },
];

/** A versão deste programa (os testes conferem que é a mesma do package.json) */
export const VERSAO_ATUAL = NOVIDADES[0].v;

const NO_QUADRO = 4;
const ordem = (v) => String(v).split('.').reduce((s, n) => s * 1000 + (parseInt(n) || 0), 0);

/** "2.20.0" -> "2.20", "2.18.1" -> "2.18.1" */
export const versaoCurta = (v) => String(v).replace(/\.0$/, '');

/**
 * As novidades de quem viu até a versão `visto`: { itens, total, versoes }.
 * itens = as principais, no máximo 4, da versão mais nova para a mais antiga. Quem pulou versões vê
 * a principal de cada uma antes da segunda de qualquer uma. lista: só para os testes.
 */
export function novidadesDesde(visto, lista = NOVIDADES) {
  const novas = lista.filter((n) => ordem(n.v) > ordem(visto));
  const principais = novas.map((n) => n.itens.filter((i) => i.p));
  const escolhidas = new Set();
  const nomes = new Set();
  for (let volta = 0; volta < Math.max(0, ...principais.map((l) => l.length)); volta++) {
    for (const l of principais) {
      const i = l[volta];
      if (!i || nomes.has(i.t) || escolhidas.size === NO_QUADRO) continue;
      nomes.add(i.t);
      escolhidas.add(i);
    }
  }
  return {
    itens: principais.flat().filter((i) => escolhidas.has(i)),
    total: novas.reduce((s, n) => s + n.itens.length, 0),
    versoes: novas.length,
  };
}

/** O que contar para quem atualizou da `anterior` (sem saber qual era: a de antes desta) */
export const pontoDePartida = (anterior, lista = NOVIDADES) => (/^\d+\.\d+\.\d+$/.test(anterior || '') ? anterior : lista[1].v);

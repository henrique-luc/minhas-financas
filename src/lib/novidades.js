/**
 * O que mudou em cada versão, em palavras de quem usa. A mais nova vem primeiro.
 *
 * É o texto da página de baixar no GitHub (.github/pagina/pagina.mjs). O quadro de novidades do app vai usar o mesmo.
 * Toda versão precisa de um item aqui: sem ele, os testes falham e a versão não sai.
 */
export const NOVIDADES = [
  {
    v: '2.19.0',
    itens: [
      { t: 'Fatura em PDF ou print', d: 'solte o arquivo em Importar, e o Coffree lê as compras para você.' },
      { t: 'Conferência', d: 'a soma é comparada com o total da fatura, e o que ficou em dúvida aparece destacado.' },
      { t: 'Tudo no seu computador', d: 'a leitura funciona sem internet, e a fatura não é enviada para ninguém.' },
      { t: 'OFX e CSV', d: 'agora dá para corrigir a data e o valor antes de importar.' },
    ],
  },
  {
    v: '2.18.0',
    itens: [
      { t: 'Fatura', d: 'clique nela para ver as compras, a sua parte e conferir com o banco.' },
      { t: 'Estorno', d: 'anote o dinheiro que voltou. Se a compra era dividida, a pessoa também paga menos.' },
      { t: 'Ano', d: 'veja só a sua parte dos gastos.' },
      { t: 'Assinatura anual', d: 'o Coffree avisa 7 dias antes da cobrança.' },
      { t: 'Segunda cópia', d: 'guarde os dados também no OneDrive ou num pendrive.' },
      { t: 'Teclado', d: 'N abre um lançamento novo e Enter salva.' },
    ],
  },
];

// Dados de mentira para os testes no emulador: um mês com um pouco de cada coisa. Nunca pôr aqui
// nada de verdade (o repositório é público).
const dois = (n) => String(n).padStart(2, '0');

export function dadosDeMentira(d = new Date()) {
  const m = d.getFullYear() + '-' + dois(d.getMonth() + 1);
  const t = (id, k, desc, v, dia, mais) => ({ id, k, d: desc, v, date: m + '-' + dois(dia), c: '', pay: 'Pix', par: '', paid: false, m, ...mais });
  return {
    me: { nome: 'Caio', pix: 'caio@exemplo.com' },
    cards: [{ n: 'Cartão Azul', c: '#257DE0', cl: 3, vc: 10 }],
    defCard: 'Cartão Azul',
    cats: ['Supermercado', 'Transporte', 'Lazer', 'Moradia', 'Saúde'],
    tx: [
      t('a1', 'in', 'Salário', 4000, 1),
      t('a2', 'fixo', 'Aluguel', 1200, 1, { c: 'Moradia' }),
      t('a3', 'var', 'Feira', 85.5, 1, { c: 'Supermercado' }),
      t('a4', 'var', 'Pizza', 90, 1, { c: 'Lazer', os: [{ w: 'Bia', v: 45 }] }),
      t('a5', 'var', 'Ônibus', 12, 1, { c: 'Transporte', pay: 'Cartão Azul' }),
      t('a6', 'inv', 'Viagem', 200, 1, { meta: 'g1' }),
    ],
    goals: [{ id: 'g1', n: 'Viagem', t: 3000, dep: [], cor: '#E17055', cr: m }],
    assin: [{ id: 's1', n: 'Filmes', v: 30, dia: 1, cartao: 'Cartão Azul', desde: m, ini: m, parts: [], modo: 'so', eu: true, eupos: 1, ativo: true, resp: {} }],
    dividas: [],
    coado: '2099-12',
    carimbo: '2099-12',
    gasPerg: 1, // sem a pergunta "Quais destes gastos se repetem?"
    nov: '99.0',
  };
}

/** A sobra que o Mês tem de mostrar com os dados acima */
export const SOBRA = 'R$ 2.382,50';

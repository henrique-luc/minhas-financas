// O que cada página faz, em três pontos. Aparece na primeira visita de quem está começando
// (src/lib/tutorial.js) e sempre que a pessoa clica no "?" ao lado do título.

import Icone from './Icone.jsx';

// chave da página (src/config.js): [ícone, título, texto curto]
export const PONTOS = {
  mes: [
    ['cafe', 'A xícara', 'Mostra quanto do que entrou ainda está com você.'],
    ['ok', 'A jornada', 'Três fases, do vermelho ao azul, no alto do mês.'],
    ['pessoas', 'Dividir e cobrar', 'Abra o lápis do gasto e divida. A cobrança sai pronta.'],
  ],
  agd: [
    ['agenda', 'Se preenche sozinha', 'Contas, faturas e salário caem no dia certo.'],
    ['alerta', 'O dia mais apertado', 'Quanto deve ter no banco no pior dia do mês.'],
    ['sino', 'Lembretes', 'Anote num dia, com valor ou sem, e adie se precisar.'],
  ],
  prox: [
    ['proximos', 'Quanto deve sobrar', 'Mês a mês, com o que já se repete.'],
    ['mais', 'Gasto que vem', 'Anote IPVA ou matrícula antes de chegar.'],
    ['mes', 'Dia a dia', 'Mercado e lazer, pela média de 3 meses.'],
  ],
  ano: [
    ['ano', 'Médias', 'Quanto entra, sai e sobra por mês.'],
    ['proximo', 'Comparação', 'O que subiu ou caiu em relação ao ano anterior.'],
    ['carimbo', 'Cartão fidelidade', 'Cada mês no azul ganha um carimbo. Junte e ganhe o prêmio que você escolher.'],
  ],
  metas: [
    ['metas', 'Um pote para cada meta', 'Os grãos enchem conforme você guarda.'],
    ['guardado', 'O guardado sai da sobra', 'Se precisar, você tira da meta e ele volta.'],
    ['compras', 'Quero comprar', 'Sua lista de desejos, por prioridade.'],
  ],
  mae: [
    ['dividas', 'Só o que você deve', 'Quem te deve aparece no Mês, em Divididos.'],
    ['mes', 'O que pagar agora', 'A parcela do mês aparece também no Mês.'],
    ['pessoas', 'Pagaram por você?', 'Anote aqui e marque quando devolver.'],
  ],
  str: [
    ['assinaturas', 'Entram sozinhas no mês', 'Não precisa anotar de novo em Gastos.'],
    ['mes', 'Próxima cobrança', 'A lista começa pela que cobra antes.'],
    ['pessoas', 'Dividir', 'Em partes ou em rodízio, uma pessoa por mês.'],
  ],
  cfg: [
    ['cartao', 'Cartões, pessoas e categorias', 'Mude nomes, cores, ícones e o dia da fatura.'],
    ['pasta', 'Cópias de segurança', 'O Coffree guarda seus dados sozinho.'],
    ['sol', 'Aparência', 'Tema claro, escuro ou igual ao do computador.'],
  ],
};

/** comeca: no fim dos primeiros passos, quando a jornada volta para o alto do mês */
export function Pontos({ pagina, comeca }) {
  return (
    <ul className="ex-l">
      {PONTOS[pagina].map(([icone, titulo, texto]) => (
        <li key={titulo}>
          <span className="bic"><Icone n={icone} /></span>
          <span><b>{titulo}</b><small className="mu">{comeca && titulo === 'A jornada' ? 'Três fases, do vermelho ao azul. Ela começa agora.' : texto}</small></span>
        </li>
      ))}
    </ul>
  );
}

export function Explicacao({ pagina, fechar }) {
  return (
    <section className="sec ex" id="explicacao" aria-label="O que esta página faz">
      <div className="ex-in">
        <Pontos pagina={pagina} />
        <button type="button" className="btn sm" onClick={fechar}>Entendi</button>
      </div>
    </section>
  );
}

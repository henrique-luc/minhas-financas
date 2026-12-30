// O que o app faz ao abrir e ao voltar para a tela, igual no computador e no celular: as
// perguntas de uma vez só, a comanda na virada do mês e o tema.

import { useEffect, useReducer, useRef } from 'react';
import { S, commit, lancamentosMaeComoInvestimento, save } from '../lib/store.js';
import { R, sum } from '../lib/util.js';
import { nomesPessoas, temaAtivo } from '../lib/ajustes.js';
import { mesParaCoar } from '../lib/coado.js';
import { verCarimbos } from '../lib/fidelidade.js';
import { candidatosARepetir } from '../lib/gastosFixos.js';
import { levarDescontos } from '../lib/recebidos.js';
import { comecar } from '../lib/tutorial.js';
import { Comanda } from './Coado.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import { QuaisRepetem } from './Previstos.jsx';
import { BoasVindas } from './Tutorial.jsx';

export function useComeco() {
  const { dialogo, abrir } = useUI();

  useEffect(() => {
    if (S.migMae) return;
    const c = lancamentosMaeComoInvestimento();
    if (!c.length) {
      S.migMae = 'n/a';
      save();
      return;
    }
    abrir(<MigrarMae />);
  }, [abrir]);

  // Volta para a janela do app: confere de novo se o mês virou (o programa pode ficar aberto por dias).
  const [voltou, conferirMes] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    window.addEventListener('focus', conferirMes);
    return () => window.removeEventListener('focus', conferirMes);
  }, []);

  // Mês novo: o desconto que uma pessoa não usou no mês que passou segue para este.
  useEffect(() => {
    if (levarDescontos()) commit();
  }, [voltou]);

  // Uma janela de cada vez, depois da pergunta acima: as boas-vindas de quem abre o app pela
  // primeira vez, quais dos gastos fixos já anotados se
  // repetem todo mês (uma vez só) e, na virada do mês, a comanda do mês que fechou.
  const perguntou = useRef(false);
  const abrindo = useRef(false);
  useEffect(() => {
    if (dialogo) {
      abrindo.current = false;
      return;
    }
    if (abrindo.current || !S.migMae) return;
    const mostrar = (janela) => {
      abrindo.current = true;
      abrir(janela);
    };
    if (comecar()) {
      commit();
      mostrar(<BoasVindas />);
      return;
    }
    if (!S.gasPerg && !perguntou.current) {
      perguntou.current = true;
      if (candidatosARepetir().length) {
        mostrar(<QuaisRepetem />);
        return;
      }
      S.gasPerg = 1;
      save();
    }
    if (!S.carimbo && verCarimbos()) save(); // os meses que já passaram não caem de novo no cartão
    const antes = S.coado;
    const m = mesParaCoar();
    if (m) mostrar(<Comanda m={m} sozinha />);
    else if (S.coado !== antes) save();
  }, [abrir, dialogo, voltou]);
}

/** Claro ou escuro, também quando o sistema troca. Devolve o tema da tela. */
export function useTema() {
  // Tema "sistema": redesenha quando o Windows/Mac troca entre claro e escuro.
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const q = matchMedia('(prefers-color-scheme: dark)');
    q.addEventListener('change', redesenhar);
    return () => q.removeEventListener('change', redesenhar);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.tema = temaAtivo();
  });
  return temaAtivo();
}

/** Sugestões de nomes de pessoas (usadas ao dividir um gasto) */
export function ListaPessoas() {
  return (
    <datalist id="ppl">
      {nomesPessoas().map((c) => <option key={c} value={c} />)}
    </datalist>
  );
}

/** Versões antigas usavam "Guardar e investir" com o nome "Mãe" para pagar dívida. */
function MigrarMae() {
  const { fechar } = useUI();
  const c = lancamentosMaeComoInvestimento();
  const um = c.length === 1;
  return (
    <Dialogo
      titulo="Pagamento de dívida?"
      botoes={[
        ['Mover para dívidas', () => {
          c.forEach((t) => {
            t.k = 'divpag';
            t.d = 'Pagamento de dívida (Mãe)';
          });
          S.migMae = 'sim';
          commit();
          fechar();
        }],
        ['Manter como investimento', () => {
          S.migMae = 'nao';
          commit();
          fechar();
        }],
      ]}
    >
      <p>
        Encontrei {c.length}{um ? ' lançamento chamado' : ' lançamentos chamados'} &quot;Mãe&quot; em <b>Guardar e investir</b>, somando {R(sum(c))}. Parece pagamento de dívida. Quer movê{um ? '-lo' : '-los'} para <b>Pagamentos de dívidas</b>?
      </p>
      <p className="mu">Eles continuam descontando do seu saldo, mas deixam de contar como investimento.</p>
    </Dialogo>
  );
}

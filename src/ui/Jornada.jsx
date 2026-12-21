// A jornada no topo do Mês (design system Coffree): as três fases, com a atual
// em destaque e uma linha simples dizendo o que significa e o que falta.
// O cálculo fica em jornada() no calc.js.

import { jornada, JORNADA_MESES } from '../lib/calc.js';
import { MN, R, mesAtual } from '../lib/util.js';
import Icone, { GraoCofre } from './Icone.jsx';

const NOMES = ['Apagar o fogo', 'Coar o mês', 'Encher o pote'];

function textos(j) {
  const meses = (n) => (n === 1 ? '1 mês' : n + ' meses');
  const fogo =
    j.fase > 1
      ? 'Saiu do vermelho.'
      : j.proj < -0.004
        ? 'Faltam ' + R(-j.proj) + ' para o mês sair do vermelho.'
        : j.semCombinado < 0.005
          ? 'Falta pagar ' + R(j.atrasada) + ' de dívida atrasada.'
          : j.atrasada < 0.005
            ? 'Falta quitar ou combinar um valor por mês para ' + R(j.semCombinado) + ' de dívidas.'
            : 'Falta resolver ' + R(j.divida) + ' de dívidas atrasadas ou sem valor combinado.';
  const coar =
    j.fase > 2
      ? meses(j.seguidos) + ' seguidos no azul.'
      : j.fase === 2
        ? j.seguidos + ' de ' + JORNADA_MESES + ' meses fechados no azul.'
        : 'Fechar ' + JORNADA_MESES + ' meses seguidos no azul.';
  let pote = 'Guardar 10% do que entra.';
  if (j.fase === 3) {
    if (j.meta < 0.005) pote = 'Guardar 10% do que entra no mês.';
    else if (j.guardado >= j.meta - 0.004) pote = 'Guardou ' + R(j.guardado) + ': meta de 10% batida!';
    else pote = 'Guardou ' + R(j.guardado) + ' de ' + R(j.meta) + ' (10% das entradas).';
  }
  return [fogo, coar, pote];
}

// Em meses futuros a jornada aparece trancada: mostra a fase de hoje, apagada,
// com o grão-cofre ("ainda está sendo torrado") e quando aquele mês abre.
export function Jornada({ ym }) {
  const hoje = mesAtual();
  const futuro = ym > hoje;
  const j = jornada(futuro ? hoje : ym);
  const txt = textos(j);
  const lista = (
    <ol className="jornada" aria-label="Sua jornada">
      {NOMES.map((nome, i) => {
        const n = i + 1;
        const est = n < j.fase ? 'feita' : n === j.fase ? 'atual' : 'proxima';
        return (
          <li key={n} className={'etapa ' + est} aria-current={est === 'atual' ? 'step' : undefined}>
            <b>
              {est === 'feita' && <Icone n="ok" tam={16} />}
              {n} · {nome}
            </b>
            <span>{est === 'atual' ? 'Você está aqui. ' : ''}{txt[i]}</span>
          </li>
        );
      })}
    </ol>
  );
  if (!futuro) return lista;
  const mes = MN[+ym.split('-')[1] - 1].toLowerCase();
  return (
    <div className="jornada-trancada">
      <div aria-hidden="true">{lista}</div>
      <p className="selo-tranca">
        <GraoCofre tam={22} />
        {mes[0].toUpperCase() + mes.slice(1)} ainda está sendo torrado. Abre dia 1º.
      </p>
    </div>
  );
}

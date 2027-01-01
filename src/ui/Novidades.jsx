// O que mudou, para quem já usa. Depois de atualizar, um quadro pequeno aparece uma vez no canto, sem
// travar a tela, com as principais novidades e um "Ver" que leva até cada uma. A lista inteira fica em
// Ajustes e no menu Ajuda. Os textos são os de src/lib/novidades.js, os mesmos da página de baixar.
//
// S.nov = até qual versão a pessoa já viu as novidades ("2.20.0"). Ausente = usava antes disso existir.

import { useEffect, useState } from 'react';
import { S, commit, save, useDados } from '../lib/store.js';
import { NOVIDADES, VERSAO_ATUAL, novidadesDesde, pontoDePartida, versaoCurta } from '../lib/novidades.js';
import { mesAtual } from '../lib/util.js';
import { ContasQueSeRepetem } from '../dialogos/ContasQueSeRepetem.jsx';
import { ImportarExtrato } from '../dialogos/Importar.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import Icone from './Icone.jsx';
import { NovoLancamento } from './NovoLancamento.jsx';
import { Xicara } from './Xicara.jsx';

/** Rola até o lugar e põe um contorno nele por alguns segundos. Se o quadro ficaria em cima, ele vai para a esquerda. */
function destacar(id) {
  // Espera a página nova aparecer
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    const quadro = document.querySelector('.nvd');
    if (quadro) {
      delete quadro.dataset.lado;
      const a = el.getBoundingClientRect();
      const b = quadro.getBoundingClientRect();
      if (a.right > b.left && a.bottom > b.top && a.top < b.bottom) quadro.dataset.lado = 'esq';
    }
    el.dataset.realce = '1';
    setTimeout(() => delete el.dataset.realce, 3500);
  }, 80);
}

// Para onde leva o "Ver" de cada novidade (o `ir` dela)
const DESTINOS = {
  explicacao: ({ irMes, setExplica }) => {
    irMes(mesAtual());
    setExplica('mes');
    destacar('explicacao');
  },
  agenda: ({ irPara, setTab }) => {
    irPara(mesAtual());
    setTab('agd');
  },
  contas: ({ abrir }) => abrir(<ContasQueSeRepetem />),
  importar: ({ abrir }) => abrir(<ImportarExtrato />),
  estorno: ({ abrir }) => abrir(<NovoLancamento tipo="est" />),
  fatura: ({ irMes }) => {
    irMes(mesAtual());
    destacar('sec-fat');
  },
  premio: ({ irPara, setTab }) => {
    irPara(mesAtual());
    setTab('ano');
    destacar('sec-fid');
  },
  ajuda: ({ setTab }) => {
    setTab('cfg');
    destacar('sec-ajuda');
  },
  copia: ({ setTab }) => {
    setTab('cfg');
    destacar('segunda-copia');
  },
};
export const temDestino = (ir) => !!DESTINOS[ir];

const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);

/** O quadro do canto. Some enquanto uma janela está aberta e volta depois, para ver as outras. */
export function QuadroDeNovidades() {
  useDados();
  const ui = useUI();
  const [vistas, setVistas] = useState([]);

  // Atualizou de uma versão que ainda não anotava isso: o programa diz qual era.
  useEffect(() => {
    if (S.nov) return;
    const ponte = window.coffree;
    Promise.resolve(ponte && ponte.infoApp ? ponte.infoApp() : null).catch(() => null).then((info) => {
      if (S.nov) return; // quem está começando
      S.nov = pontoDePartida(info && info.anterior);
      commit();
    });
  }, []);

  const { itens, total, versoes } = S.nov ? novidadesDesde(S.nov) : { itens: [], total: 0, versoes: 0 };
  const nada = !!S.nov && S.nov !== VERSAO_ATUAL && !itens.length;
  useEffect(() => {
    if (!nada) return; // versão que só conserta coisas
    S.nov = VERSAO_ATUAL;
    save();
  }, [nada]);

  if (!itens.length || ui.dialogo) return null;
  const fechar = () => {
    S.nov = VERSAO_ATUAL;
    commit();
  };
  const titulo = versoes > 1 ? 'Novidades desde a ' + versaoCurta(S.nov) : 'Novidades da ' + versaoCurta(VERSAO_ATUAL);
  return (
    <section className="nvd" aria-label={titulo}>
      <div className="nvd-t">
        <Xicara tam={44} />
        <div><h2>{titulo}</h2><small className="mu">{versoes > 1 ? itens.length + (itens.length > 1 ? ' principais' : ' principal') + ', de ' + versoes + ' versões' : 'o Coffree foi atualizado'}</small></div>
        <button type="button" className="x" aria-label="Fechar as novidades" title="Fechar" onClick={fechar}><Icone n="fechar" /></button>
      </div>
      <ul>
        {itens.map((i) => (
          <li key={i.t}>
            <div><b>{i.t}</b><span className="mu">{maiuscula(i.d)}</span></div>
            {vistas.includes(i.t) ? <em><Icone n="ok" tam={16} /> Visto</em> : temDestino(i.ir) && (
              <button
                type="button"
                className="btn sm"
                aria-label={'Ver: ' + i.t}
                onClick={() => {
                  setVistas((l) => l.concat(i.t));
                  DESTINOS[i.ir](ui);
                }}
              >
                Ver
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="nvd-p">
        <button type="button" className="btn sm" onClick={fechar}>Entendi</button>
        <button type="button" className="conta-lk" onClick={() => ui.abrir(<TodasNovidades />)}>Ver todas{total > itens.length ? ' (' + total + ')' : ''}</button>
      </div>
    </section>
  );
}

/** Janela com o que mudou em cada versão */
export function TodasNovidades() {
  return (
    <Dialogo titulo="Novidades" cancelar="Fechar">
      <div className="nvd-l">
        {NOVIDADES.map((n) => (
          <section key={n.v} aria-label={'Versão ' + versaoCurta(n.v)}>
            <h3>{versaoCurta(n.v)}</h3>
            <ul>{n.itens.map((i) => <li key={i.t}><b>{i.t}:</b> {i.d}</li>)}</ul>
          </section>
        ))}
      </div>
    </Dialogo>
  );
}

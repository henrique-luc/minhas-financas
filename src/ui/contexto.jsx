// Estado da tela (não salvo): aba aberta, mês escolhido, ordenação das listas,
// janela (diálogo) aberta e avisos rápidos ("toast").

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PAGINAS_BLOQUEADAS } from '../config.js';
import { commit } from '../lib/store.js';
import { addM, mesAtual } from '../lib/util.js';
import Icone from './Icone.jsx';
import { enterNoBotaoPrincipal, useTecladoDaJanela } from './teclado.js';

const Contexto = createContext(null);

export function useUI() {
  return useContext(Contexto);
}

export function ProvedorUI({ children }) {
  const [tab, setTabBruto] = useState('mes');
  const [ym, setYm] = useState(mesAtual);
  const [sort, setSortBruto] = useState({ k: 'date', d: 1 });
  const [busca, setBusca] = useState('');
  const [explica, setExplica] = useState(''); // página com a explicação aberta pelo "?" ('' = nenhuma)
  const [proxN, setProxN] = useState(6); // quantos meses a página Próximos meses mostra: 6 ou 12
  const [dialogo, setDialogo] = useState(null);
  const voltarPara = useRef(null); // onde estava o foco quando a janela abriu
  const [aviso, setAviso] = useState('');
  const [podeDesfazer, setPodeDesfazer] = useState(false);
  const timer = useRef(null);
  const apagados = useRef([]); // o que dá para trazer de volta enquanto o aviso está na tela: [{ desfazer, nome ou msg }]

  const mostrar = useCallback((m, desfazer) => {
    if (!desfazer) apagados.current = [];
    setAviso(m);
    setPodeDesfazer(desfazer);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      apagados.current = [];
      setAviso('');
    }, desfazer ? 10000 : 4500);
  }, []);
  const toast = useCallback((m) => mostrar(m, false), [mostrar]);
  /** Avisa que apagou ou mudou algo, com o botão Desfazer. Vários seguidos voltam todos juntos. */
  const comVolta = useCallback(
    (x) => {
      const l = apagados.current;
      l.push(x);
      const um = x.nome ? '“' + x.nome + '” apagado.' : x.msg;
      mostrar(l.length === 1 ? um : l.length + (l.every((a) => a.nome) ? ' lançamentos apagados.' : ' mudanças feitas.'), true);
    },
    [mostrar]
  );
  const apagou = useCallback((nome, desfazer) => comVolta({ nome, desfazer }), [comVolta]);
  const mudou = useCallback((msg, desfazer) => comVolta({ msg, desfazer }), [comVolta]);
  const desfazerApagados = useCallback(() => {
    const l = apagados.current;
    const lista = l.every((a) => a.nome);
    const voltou = l.reverse().map((a) => a.desfazer()).filter(Boolean).length;
    commit();
    toast(!voltou ? 'Não deu para desfazer.' : !lista ? 'Voltou como estava.' : voltou > 1 ? 'Voltaram para a lista.' : 'Voltou para a lista.');
  }, [toast]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const setTab = useCallback(
    (t) => {
      if (PAGINAS_BLOQUEADAS.includes(t)) {
        toast('Esta página ainda está sendo preparada e chega numa próxima versão.');
        return;
      }
      setTabBruto(t);
      setExplica('');
    },
    [toast]
  );

  // Fechou a janela: o foco volta para onde estava (o botão ou a linha que a abriu).
  useEffect(() => {
    const el = voltarPara.current;
    if (dialogo || !el) return;
    voltarPara.current = null;
    if (el.isConnected && document.activeElement === document.body) el.focus({ preventScroll: true });
  }, [dialogo]);

  const valor = useMemo(() => {
    const fechar = () => setDialogo(null);
    const abrir = (elemento) => {
      if (!dialogo) voltarPara.current = document.activeElement;
      setDialogo(elemento);
    };
    return {
      tab: PAGINAS_BLOQUEADAS.includes(tab) ? 'mes' : tab,
      setTab,
      ym,
      mv: (d) => setYm((m) => addM(m, d)),
      /** Vai direto para um mês (AAAA-MM), sem trocar de página */
      irPara: (m) => setYm(m),
      /** Abre um mês na página Mês (usado pelas páginas Ano e Próximos meses) */
      irMes: (m) => {
        setYm(m);
        setTabBruto('mes');
        setExplica('');
      },
      busca,
      setBusca,
      explica,
      setExplica,
      proxN,
      setProxN,
      sort,
      setSort: (k) => setSortBruto((s) => (s.k === k ? { k, d: -s.d } : { k, d: 1 })),
      dialogo,
      abrir,
      fechar,
      toast,
      aviso,
      apagou,
      /** O mesmo aviso com Desfazer, para o que não é um lançamento apagado: mudou('Recebimento desfeito.', voltar) */
      mudou,
      desfazer: podeDesfazer ? desfazerApagados : null,
      /** Pergunta "Sim/Cancelar" e roda f() se a pessoa confirmar */
      ask: (mensagem, f) => abrir(<Confirmar mensagem={mensagem} aoConfirmar={f} />),
    };
  }, [tab, setTab, ym, busca, explica, proxN, sort, dialogo, toast, aviso, apagou, mudou, podeDesfazer, desfazerApagados]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Janela (diálogo) padrão do app: título, conteúdo e botões. O primeiro botão é o principal. */
/** extra: [rótulo, ação] de um botão que fica do lado oposto (à direita) de Salvar/Cancelar. cancelar: null tira o botão (o X fecha). */
/** apaga: a janela apaga alguma coisa; o foco começa em Cancelar e o Enter só vale em cima do botão. semEnter: o Enter nos campos não faz o botão principal. */
export function Dialogo({ titulo, botoes = [], extra, cancelar = 'Cancelar', aoCancelar, apaga, semEnter, children }) {
  const { fechar } = useUI();
  const caixa = useRef(null);
  useTecladoDaJanela(caixa, fechar, apaga ? '.bt .cancela' : undefined);
  return (
    <div className="ov">
      <div className="box" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={caixa} onKeyDown={apaga || semEnter ? undefined : (e) => enterNoBotaoPrincipal(e, caixa.current)}>
        <div className="bh">
          <h2>{titulo}</h2>
          <button className="x" aria-label="Fechar" title="Fechar" onClick={fechar}><Icone n="fechar" tam={22} /></button>
        </div>
        <div className="bb">{children}</div>
        <div className="bt">
          {botoes.map(([rotulo, acao], i) => (
            <button key={rotulo} className={'btn' + (i ? '' : ' pri')} onClick={acao}>{rotulo}</button>
          ))}
          {cancelar && <button className={'btn cancela' + (cancelar === 'Fechar' ? ' fecha' : '')} onClick={aoCancelar || fechar}>{cancelar}</button>}
          {extra && <button className="btn" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }} onClick={extra[1]}>{extra[0]}</button>}
        </div>
      </div>
    </div>
  );
}

function Confirmar({ mensagem, aoConfirmar }) {
  const { fechar } = useUI();
  return (
    <Dialogo titulo="Confirmar" apaga botoes={[['Sim', () => { fechar(); aoConfirmar(); }]]}>
      <p>{mensagem}</p>
    </Dialogo>
  );
}

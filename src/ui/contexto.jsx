// Estado da tela (não salvo): aba aberta, mês escolhido, ordenação das listas,
// janela (diálogo) aberta e avisos rápidos ("toast").

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PAGINAS_BLOQUEADAS } from '../config.js';
import { addM, mesAtual } from '../lib/util.js';
import Icone from './Icone.jsx';

const Contexto = createContext(null);

export function useUI() {
  return useContext(Contexto);
}

export function ProvedorUI({ children }) {
  const [tab, setTabBruto] = useState('mes');
  const [ym, setYm] = useState(mesAtual);
  const [sort, setSortBruto] = useState({ k: 'date', d: 1 });
  const [busca, setBusca] = useState('');
  const [dialogo, setDialogo] = useState(null);
  const [aviso, setAviso] = useState('');
  const timer = useRef(null);

  const toast = useCallback((m) => {
    setAviso(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAviso(''), 4500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const setTab = useCallback(
    (t) => {
      if (PAGINAS_BLOQUEADAS.includes(t)) {
        toast('Esta página ainda está sendo preparada e chega numa próxima versão.');
        return;
      }
      setTabBruto(t);
    },
    [toast]
  );

  const valor = useMemo(() => {
    const fechar = () => setDialogo(null);
    return {
      tab: PAGINAS_BLOQUEADAS.includes(tab) ? 'mes' : tab,
      setTab,
      ym,
      mv: (d) => setYm((m) => addM(m, d)),
      /** Vai direto para um mês (AAAA-MM), sem trocar de página */
      irPara: (m) => setYm(m),
      /** Abre um mês na página Mês (usado pela página Ano) */
      irMes: (m) => {
        setYm(m);
        setTabBruto('mes');
      },
      busca,
      setBusca,
      sort,
      setSort: (k) => setSortBruto((s) => (s.k === k ? { k, d: -s.d } : { k, d: 1 })),
      dialogo,
      abrir: (elemento) => setDialogo(elemento),
      fechar,
      toast,
      aviso,
      /** Pergunta "Sim/Cancelar" e roda f() se a pessoa confirmar */
      ask: (mensagem, f) => setDialogo(<Confirmar mensagem={mensagem} aoConfirmar={f} />),
    };
  }, [tab, setTab, ym, busca, sort, dialogo, toast, aviso]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Janela (diálogo) padrão do app: título, conteúdo e botões. O primeiro botão é o principal. */
/** extra: [rótulo, ação] de um botão que fica do lado oposto (à direita) de Salvar/Cancelar */
export function Dialogo({ titulo, botoes = [], extra, cancelar = 'Cancelar', children }) {
  const { fechar } = useUI();
  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') fechar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fechar]);
  return (
    <div className="ov">
      <div className="box" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="bh">
          <h2>{titulo}</h2>
          <button className="x" aria-label="Fechar" title="Fechar" onClick={fechar}><Icone n="fechar" tam={22} /></button>
        </div>
        <div className="bb">{children}</div>
        <div className="bt">
          {botoes.map(([rotulo, acao], i) => (
            <button key={rotulo} className={'btn' + (i ? '' : ' pri')} onClick={acao}>{rotulo}</button>
          ))}
          <button className="btn" onClick={fechar}>{cancelar}</button>
          {extra && <button className="btn" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }} onClick={extra[1]}>{extra[0]}</button>}
        </div>
      </div>
    </div>
  );
}

function Confirmar({ mensagem, aoConfirmar }) {
  const { fechar } = useUI();
  return (
    <Dialogo titulo="Confirmar" botoes={[['Sim', () => { fechar(); aoConfirmar(); }]]}>
      <p>{mensagem}</p>
    </Dialogo>
  );
}

// O Coffree no celular (Android e iPhone). As contas, os dados e as janelas são os do computador
// (../src); aqui ficam a tela com a barra embaixo, as páginas no formato do celular e o que só o
// celular tem: o botão de voltar, sair e voltar para o app, a barra do relógio.

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App as Aparelho } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { S, commit, quandoSalvar, recuperacao, save, useDados } from '../../src/lib/store.js';
import { comecar, jaExplicou, seExplica, semNada } from '../../src/lib/tutorial.js';
import { hoje, mesAtual } from '../../src/lib/util.js';
import Abertura from '../../src/ui/Abertura.jsx';
import AvisoSalvar from '../../src/ui/AvisoSalvar.jsx';
import { ListaPessoas, useComeco, useTema } from '../../src/ui/comeco.jsx';
import { ProvedorUI, useUI } from '../../src/ui/contexto.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { NovoLancamento, trocarFormulario } from '../../src/ui/NovoLancamento.jsx';
import Recuperar from '../../src/ui/Recuperar.jsx';
import { anotarGravacao, gravarAgora } from './guardar.js';
import { Barra } from './pecas.jsx';
import { voltar } from './voltar.js';
import { Comecar } from './Comecar.jsx';
import { Chegou } from './Trazer.jsx';
import Novo from './Novo.jsx';
import Mes from './Mes.jsx';
import Proximos from './Proximos.jsx';
import Metas from './Metas.jsx';
import Ano from './Ano.jsx';
import Dividas from './Dividas.jsx';
import Assinaturas from './Assinaturas.jsx';
import Mais, { Ajustes } from './Mais.jsx';
import Copia from './Copia.jsx';

const PAGINAS = { mes: Mes, prox: Proximos, metas: Metas, mais: Mais };
/** Abrem por cima, com a seta de voltar no alto */
const DE_DENTRO = { ano: Ano, mae: Dividas, str: Assinaturas, cfg: Ajustes, copia: Copia };

let voltarNaTela = null; // o que o voltar do Android faz com o app aberto (a Tela diz)

export function iniciar(raiz) {
  quandoSalvar(anotarGravacao);
  trocarFormulario(Novo);
  if (!recuperacao) save(); // os arquivos do app ficam em dia já na abertura
  Aparelho.addListener('backButton', () => (voltarNaTela ? voltarNaTela() : voltar() || Aparelho.minimizeApp()));
  createRoot(raiz).render(<App />);
}

/** A animação de abertura só vem na primeira vez de cada dia: quem abre para anotar um gasto não espera */
function primeiraDoDia() {
  try {
    if (localStorage.getItem('coffree_abriu') === hoje()) return false;
    localStorage.setItem('coffree_abriu', hoje());
  } catch {
    return false;
  }
  return true;
}
const comAbertura = primeiraDoDia();

function App() {
  useDados();
  const [chegou, setChegou] = useState(null); // os dados que acabaram de vir do computador, até a pessoa conferir
  const tema = useTema();
  useEffect(() => {
    if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: tema === 'escuro' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }, [tema]);
  // Saiu da tela: o que estava esperando para gravar vai agora, porque o celular pode fechar o app.
  useEffect(() => {
    const saiu = () => document.hidden && gravarAgora();
    document.addEventListener('visibilitychange', saiu);
    const l = [Aparelho.addListener('pause', gravarAgora), Aparelho.addListener('resume', () => window.dispatchEvent(new Event('focus')))];
    return () => {
      document.removeEventListener('visibilitychange', saiu);
      l.forEach((x) => x.then((y) => y.remove()));
    };
  }, []);

  if (recuperacao) return <Recuperar />;
  if (chegou) return <Chegou copia={chegou} trocar={setChegou} pronto={() => setChegou(null)} />;
  return (
    <ProvedorUI>
      {!S.tut && !S.nov && semNada() ? <Comecar trouxe={setChegou} zero={() => { comecar(); commit(); }} /> : <Tela trouxe={setChegou} />}
      {comAbertura && <Abertura />}
    </ProvedorUI>
  );
}

function Tela({ trouxe }) {
  useDados();
  const { tab, setTab, ym, irPara, abrir, dialogo, aviso, desfazer } = useUI();
  useComeco();
  const Pagina = PAGINAS[tab] || DE_DENTRO[tab];

  // De onde a pessoa veio: é para lá que a seta volta
  const origem = useRef('mais');
  const anterior = useRef(tab);
  useEffect(() => {
    const p = anterior.current;
    anterior.current = tab;
    if (p === tab) return;
    if (PAGINAS[p] && DE_DENTRO[tab]) origem.current = p;
    if (seExplica(p)) {
      jaExplicou(p); // saiu da página: ela já se explicou
      save();
    }
  }, [tab]);
  const sair = () => setTab(origem.current);

  // O voltar do Android: fecha a janela, depois a página, depois vai para o Mês; no Mês, sai do app.
  const aoVoltar = () => {
    if (dialogo) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // cada janela sabe como fecha
    else if (voltar()) return;
    else if (DE_DENTRO[tab]) sair();
    else if (tab !== 'mes') setTab('mes');
    else Aparelho.minimizeApp();
  };
  useEffect(() => {
    voltarNaTela = aoVoltar;
    return () => {
      voltarNaTela = null;
    };
  });

  // Com o teclado aberto, a barra de baixo some (celular.css)
  useEffect(() => {
    if (!Capacitor.isPluginAvailable('Keyboard')) return undefined;
    const l = [
      Keyboard.addListener('keyboardWillShow', () => (document.documentElement.dataset.teclado = '1')),
      Keyboard.addListener('keyboardWillHide', () => delete document.documentElement.dataset.teclado),
    ];
    return () => l.forEach((x) => x.then((y) => y.remove()));
  }, []);

  // O app ficou aberto e o mês virou: quem estava no mês atual passa para o novo.
  const mes = useRef(mesAtual());
  const visto = useRef(ym);
  visto.current = ym;
  useEffect(() => {
    const conferir = () => {
      const m = mesAtual();
      if (m !== mes.current && visto.current === mes.current) irPara(m);
      mes.current = m;
    };
    window.addEventListener('focus', conferir);
    return () => window.removeEventListener('focus', conferir);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="c-app">
      <Pagina key={tab} sair={sair} trouxe={trouxe} />
      <Barra anotar={() => abrir(<NovoLancamento />)} />
      <div id="dlg">{dialogo}</div>
      <div id="toast" hidden={!aviso} role="status">
        {aviso}
        {aviso && desfazer && <button type="button" className="btn sm" onClick={desfazer}><Icone n="desfazer" tam={16} /> Desfazer</button>}
      </div>
      <ListaPessoas />
      <div className="cantinho"><AvisoSalvar /></div>
    </div>
  );
}

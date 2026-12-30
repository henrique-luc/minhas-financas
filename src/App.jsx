// Estrutura da tela: título, abas, navegação de mês e a página aberta.

import { useEffect, useRef, useState } from 'react';
import { S, commit, recuperacao, save, useDados } from './lib/store.js';
import { MN, mesAtual } from './lib/util.js';
import { temaAtivo } from './lib/ajustes.js';
import { avisos } from './lib/avisos.js';
import { jaExplicou, reverPassos, saudacao, seExplica } from './lib/tutorial.js';
import { ABAS, PAGINAS_BLOQUEADAS } from './config.js';
import { ProvedorUI, useUI } from './ui/contexto.jsx';
import { ListaPessoas, useComeco, useTema } from './ui/comeco.jsx';
import Icone, { GraoCofre } from './ui/Icone.jsx';
import Abertura from './ui/Abertura.jsx';
import Atualizacao from './ui/Atualizacao.jsx';
import AvisoCopia from './ui/AvisoCopia.jsx';
import AvisoSalvar from './ui/AvisoSalvar.jsx';
import { Explicacao } from './ui/Explicacao.jsx';
import { QuadroDeNovidades, TodasNovidades } from './ui/Novidades.jsx';
import Recuperar from './ui/Recuperar.jsx';
import { useSegundaCopia } from './lib/segundaCopia.js';
import Mes from './paginas/Mes.jsx';
import Proximos from './paginas/Proximos.jsx';
import Ano from './paginas/Ano.jsx';
import Metas from './paginas/Metas.jsx';
import Dividas from './paginas/Dividas.jsx';
import Assinaturas from './paginas/Assinaturas.jsx';
import Ajustes from './paginas/Ajustes.jsx';

const PAGINAS = { mes: Mes, prox: Proximos, ano: Ano, metas: Metas, mae: Dividas, str: Assinaturas, cfg: Ajustes };

export default function App() {
  useDados();
  if (recuperacao) return <Recuperar />; // os dados não abriram: nada é gravado até escolher
  return (
    <ProvedorUI>
      <Tela />
    </ProvedorUI>
  );
}

function Tela() {
  useDados(); // redesenha quando os dados mudam
  const { tab, dialogo, aviso, desfazer, abrir, explica, setExplica, irMes, toast } = useUI();
  const Pagina = PAGINAS[tab];

  useComeco();
  useTema();

  // Cada página se explica na primeira visita: saiu dela, já foi.
  const explicando = explica === tab || seExplica(tab);
  const anterior = useRef(tab);
  useEffect(() => {
    const p = anterior.current;
    anterior.current = tab;
    if (p === tab || !seExplica(p)) return;
    jaExplicou(p);
    save();
  }, [tab]);
  const fecharExplicacao = () => {
    setExplica('');
    if (!seExplica(tab)) return;
    jaExplicou(tab);
    commit();
  };

  // Menu Ajuda do programa: "Primeiros passos" e "Novidades"
  const pedirAjuda = useRef(null);
  pedirAjuda.current = (qual) => {
    if (dialogo) {
      toast('Feche esta janela antes de abrir a ajuda.');
      return;
    }
    if (qual === 'novidades') {
      abrir(<TodasNovidades />);
      return;
    }
    reverPassos();
    commit();
    irMes(mesAtual());
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const ponte = window.coffree;
    return ponte && ponte.aoPedirAjuda ? ponte.aoPedirAjuda((qual) => pedirAjuda.current(qual)) : undefined;
  }, []);

  return (
    <div className={'app' + (S.menuMin ? ' mini' : '')}>
      <Lateral />
      <main className={'pg-' + tab}>
        <Cabecalho explicando={explicando} aoExplicar={() => (explicando ? fecharExplicacao() : setExplica(tab))} />
        {explicando && <Explicacao pagina={tab} fechar={fecharExplicacao} />}
        <div id="app"><Pagina /></div>
      </main>
      <div id="dlg">{dialogo}</div>
      <div id="toast" hidden={!aviso} role="status">
        {aviso}
        {aviso && desfazer && <button className="btn sm" onClick={desfazer}><Icone n="desfazer" tam={16} /> Desfazer</button>}
      </div>
      <ListaPessoas />
      <div className="cantinho">
        <AvisoSalvar />
        <AvisoCopia />
        <QuadroDeNovidades />
        <Atualizacao />
      </div>
      <Abertura />
    </div>
  );
}

/** Barra lateral: logo, páginas e a troca de tema. */
function Lateral() {
  const { tab, setTab } = useUI();
  const temas = { claro: 'Tema: claro', escuro: 'Tema: escuro' };
  const tema = temaAtivo();
  useSegundaCopia();
  const nAvisos = avisos().length;
  const trocarTema = () => {
    S.tema = tema === 'escuro' ? 'claro' : 'escuro';
    commit();
  };
  return (
    <nav className="lado" aria-label="Páginas">
      <div className="marca"><GraoCofre /><span>coffree</span></div>
      {ABAS.map(([k, icone, nome]) => {
        const trancada = PAGINAS_BLOQUEADAS.includes(k);
        return (
          <a
            key={k}
            href="#"
            className={(tab === k ? 'on' : '') + (trancada ? ' lk' : '')}
            aria-current={tab === k ? 'page' : undefined}
            title={nome + (trancada ? ' (em breve)' : '')}
            onClick={(e) => {
              e.preventDefault();
              setTab(k);
            }}
          >
            <Icone n={trancada ? 'trancado' : icone} />
            <span>{nome}</span>
            {trancada && <small>em breve</small>}
            {k === 'mes' && nAvisos > 0 && <em className="av-n" title={nAvisos + (nAvisos === 1 ? ' aviso' : ' avisos')}>{nAvisos}<i className="so-leitor">{nAvisos === 1 ? ' aviso' : ' avisos'}</i></em>}
          </a>
        );
      })}
      <div className="pe">
        <button className="pe-btn" onClick={trocarTema} title={S.tema === 'sistema' ? 'Tema: igual ao sistema' : temas[tema]} aria-label={S.tema === 'sistema' ? 'Tema: igual ao sistema' : temas[tema]}>
          <Icone n={tema === 'escuro' ? 'lua' : 'sol'} /><span>{S.tema === 'sistema' ? 'Tema: sistema' : temas[tema]}</span>
        </button>
        <button
          className="pe-btn recolher"
          onClick={() => {
            S.menuMin = !S.menuMin;
            commit();
          }}
          title={S.menuMin ? 'Abrir o menu' : 'Recolher o menu'}
          aria-label={S.menuMin ? 'Abrir o menu' : 'Recolher o menu'}
          aria-expanded={!S.menuMin}
        >
          <Icone n={S.menuMin ? 'expandir' : 'recolher'} /><span>Recolher menu</span>
        </button>
      </div>
    </nav>
  );
}

const TITULOS = { mes: 'Seu mês', prox: 'Próximos meses', ano: 'Seu ano', str: 'Assinaturas', cfg: 'Ajustes', metas: 'Metas', mae: 'Dívidas' };

/** Título da página, com o "?" que explica o que ela faz, e, quando faz sentido, a troca de mês/ano. */
function Cabecalho({ explicando, aoExplicar }) {
  const { tab, mv, proxN, setProxN } = useUI();
  const ano = tab === 'ano';
  const frase = tab === 'mes' ? saudacao() : tab === 'prox' ? 'O que já dá para saber daqui para a frente.' : '';
  return (
    <div className="cab">
      <div>
        <div className="cab-t">
          <h1>{TITULOS[tab]}</h1>
          <button type="button" className="cab-aj" aria-label="O que esta página faz" title="O que esta página faz" aria-expanded={explicando} onClick={aoExplicar}>?</button>
        </div>
        {frase && <p>{frase}</p>}
      </div>
      {tab === 'prox' && (
        <div className="segc px-seg" role="group" aria-label="Período">
          {[6, 12].map((n) => <button key={n} type="button" className={proxN === n ? 'on' : ''} aria-pressed={proxN === n} onClick={() => setProxN(n)}>{n} meses</button>)}
        </div>
      )}
      {['mes', 'ano', 'str', 'mae'].includes(tab) && (
        <div className="mn">
          <button className="btn" aria-label={ano ? 'Ano anterior' : 'Mês anterior'} onClick={() => mv(ano ? -12 : -1)}><Icone n="anterior" /></button>
          <EscolherMes ano={ano} />
          <button className="btn" aria-label={ano ? 'Próximo ano' : 'Próximo mês'} onClick={() => mv(ano ? 12 : 1)}><Icone n="proximo" /></button>
        </div>
      )}
    </div>
  );
}

/** Nome do mês (ou ano) que abre uma grade para escolher direto, sem as setas */
function EscolherMes({ ano }) {
  const { ym, irPara } = useUI();
  const [aberto, setAberto] = useState(false);
  const [y, setY] = useState(+ym.slice(0, 4));
  const caixa = useRef(null);
  const hoje = mesAtual();
  const [ya, ma] = ym.split('-');
  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    const tecla = (e) => { if (e.key === 'Escape') { setAberto(false); caixa.current?.querySelector('.rot')?.focus(); } };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto]);
  const abrir = () => { setY(+ya); setAberto(!aberto); };
  const ir = (m) => { irPara(m); setAberto(false); };
  // No Ano a grade mostra 12 anos; no resto, os 12 meses do ano escolhido
  const inicio = ano ? y - 6 : y;
  return (
    <div className="mn-esc" ref={caixa}>
      <button type="button" className="rot" aria-haspopup="dialog" aria-expanded={aberto} aria-label={(!ano ? MN[+ma - 1] + ' ' : '') + ya + (ano ? ', escolher o ano' : ', escolher o mês')} title={ano ? 'Escolher o ano' : 'Escolher o mês'} onClick={abrir}>
        {!ano ? MN[+ma - 1] + ' ' : ''}{ya}
      </button>
      {aberto && (
        <div className="mn-pop" role="dialog" aria-label={ano ? 'Escolher o ano' : 'Escolher o mês'}>
          <div className="mn-pop-top">
            <button type="button" className="x" aria-label={ano ? 'Anos anteriores' : 'Ano anterior'} onClick={() => setY(y - (ano ? 12 : 1))}><Icone n="anterior" /></button>
            <b>{ano ? inicio + ' a ' + (inicio + 11) : y}</b>
            <button type="button" className="x" aria-label={ano ? 'Próximos anos' : 'Próximo ano'} onClick={() => setY(y + (ano ? 12 : 1))}><Icone n="proximo" /></button>
          </div>
          <div className="mn-grade">
            {Array.from({ length: 12 }, (_, i) => {
              const alvo = ano ? inicio + i + '-' + ma : y + '-' + String(i + 1).padStart(2, '0');
              const atual = ano ? inicio + i === +ya : alvo === ym;
              const eHoje = ano ? inicio + i === +hoje.slice(0, 4) : alvo === hoje;
              return (
                <button key={i} type="button" className={(atual ? 'on' : '') + (eHoje ? ' hoje' : '')} aria-current={atual ? 'true' : undefined} onClick={() => ir(alvo)}>
                  {ano ? inicio + i : MN[i].slice(0, 3)}
                </button>
              );
            })}
          </div>
          {ym !== hoje && (
            <button type="button" className="lnk mn-hoje" onClick={() => ir(hoje)}>{ano ? 'Voltar para este ano' : 'Voltar para este mês'}</button>
          )}
        </div>
      )}
    </div>
  );
}

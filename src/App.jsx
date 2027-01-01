// Estrutura da tela: título, abas, navegação de mês e a página aberta.

import { useEffect, useReducer, useRef, useState } from 'react';
import { S, commit, recuperacao, save, useDados, lancamentosMaeComoInvestimento } from './lib/store.js';
import { MN, R, mesAtual, sum } from './lib/util.js';
import { nomesPessoas, temaAtivo } from './lib/ajustes.js';
import { avisos } from './lib/avisos.js';
import { mesParaCoar } from './lib/coado.js';
import { verCarimbos } from './lib/fidelidade.js';
import { candidatosARepetir } from './lib/gastosFixos.js';
import { levarDescontos } from './lib/recebidos.js';
import { comecar, jaExplicou, reverPassos, saudacao, seExplica } from './lib/tutorial.js';
import { ABAS, PAGINAS_BLOQUEADAS } from './config.js';
import { Dialogo, ProvedorUI, useUI } from './ui/contexto.jsx';
import Icone, { GraoCofre } from './ui/Icone.jsx';
import Abertura from './ui/Abertura.jsx';
import Atualizacao from './ui/Atualizacao.jsx';
import AvisoCopia from './ui/AvisoCopia.jsx';
import AvisoSalvar from './ui/AvisoSalvar.jsx';
import { Explicacao } from './ui/Explicacao.jsx';
import { QuadroDeNovidades, TodasNovidades } from './ui/Novidades.jsx';
import { QuaisRepetem } from './ui/Previstos.jsx';
import Recuperar from './ui/Recuperar.jsx';
import { BoasVindas } from './ui/Tutorial.jsx';
import { useSegundaCopia } from './lib/segundaCopia.js';
import { Comanda } from './ui/Coado.jsx';
import { avisosDoComputador } from './lib/agenda.js';
import Mes from './paginas/Mes.jsx';
import Agenda from './paginas/Agenda.jsx';
import Proximos from './paginas/Proximos.jsx';
import Ano from './paginas/Ano.jsx';
import Metas from './paginas/Metas.jsx';
import Dividas from './paginas/Dividas.jsx';
import Assinaturas from './paginas/Assinaturas.jsx';
import Ajustes from './paginas/Ajustes.jsx';

const PAGINAS = { mes: Mes, agd: Agenda, prox: Proximos, ano: Ano, metas: Metas, mae: Dividas, str: Assinaturas, cfg: Ajustes };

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

  // O Windows avisa da Agenda ao ligar o computador: o programa guarda a lista do que vem por aí.
  const guardada = useRef('');
  useEffect(() => {
    const ponte = window.coffree;
    if (!ponte || !ponte.guardarAgenda) return undefined;
    const t = setTimeout(() => {
      const l = avisosDoComputador();
      const texto = JSON.stringify(l);
      if (texto === guardada.current) return;
      guardada.current = texto;
      ponte.guardarAgenda(l);
    }, 1500);
    return () => clearTimeout(t);
  });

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

const TITULOS = { mes: 'Seu mês', agd: 'Agenda', prox: 'Próximos meses', ano: 'Seu ano', str: 'Assinaturas', cfg: 'Ajustes', metas: 'Metas', mae: 'Dívidas' };

/** Título da página, com o "?" que explica o que ela faz, e, quando faz sentido, a troca de mês/ano. */
function Cabecalho({ explicando, aoExplicar }) {
  const { tab, mv, proxN, setProxN } = useUI();
  const ano = tab === 'ano';
  const frase = tab === 'mes' ? saudacao() : tab === 'agd' ? 'O que vem pela frente, dia por dia.' : tab === 'prox' ? 'O que já dá para saber daqui para a frente.' : '';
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
      {['mes', 'agd', 'ano', 'str', 'mae'].includes(tab) && (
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

/** Sugestões de nomes de pessoas (usadas ao dividir um gasto) */
function ListaPessoas() {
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

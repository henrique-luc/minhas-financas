// Estrutura da tela: título, abas, navegação de mês e a página aberta.

import { useEffect, useReducer } from 'react';
import { S, commit, save, useDados, lancamentosMaeComoInvestimento } from './lib/store.js';
import { MN, R, sum } from './lib/util.js';
import { nomesPessoas, temaAtivo } from './lib/ajustes.js';
import { ABAS, PAGINAS_BLOQUEADAS } from './config.js';
import { Dialogo, ProvedorUI, useUI } from './ui/contexto.jsx';
import Icone, { GraoCofre } from './ui/Icone.jsx';
import Abertura from './ui/Abertura.jsx';
import Atualizacao from './ui/Atualizacao.jsx';
import AvisoCopia from './ui/AvisoCopia.jsx';
import Mes from './paginas/Mes.jsx';
import Ano from './paginas/Ano.jsx';
import Metas from './paginas/Metas.jsx';
import Dividas from './paginas/Dividas.jsx';
import Compras from './paginas/Compras.jsx';
import Assinaturas from './paginas/Assinaturas.jsx';
import Ajustes from './paginas/Ajustes.jsx';

const PAGINAS = { mes: Mes, ano: Ano, metas: Metas, mae: Dividas, lista: Compras, str: Assinaturas, cfg: Ajustes };

export default function App() {
  return (
    <ProvedorUI>
      <Tela />
    </ProvedorUI>
  );
}

function Tela() {
  useDados(); // redesenha quando os dados mudam
  const { tab, dialogo, aviso, abrir } = useUI();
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
        <Cabecalho />
        <div id="app"><Pagina /></div>
      </main>
      <div id="dlg">{dialogo}</div>
      <div id="toast" hidden={!aviso} role="status">{aviso}</div>
      <ListaPessoas />
      <div className="cantinho">
        <AvisoCopia />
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

const TITULOS = { mes: 'Seu mês', ano: 'Seu ano', str: 'Assinaturas', cfg: 'Ajustes', metas: 'Metas', mae: 'Dívidas', lista: 'Compras' };

/** Título da página e, quando faz sentido, a troca de mês/ano. */
function Cabecalho() {
  const { tab, ym, mv } = useUI();
  const p = ym.split('-');
  const ano = tab === 'ano';
  return (
    <div className="cab">
      <h1>{TITULOS[tab]}</h1>
      {['mes', 'ano', 'str', 'mae'].includes(tab) && (
        <div className="mn">
          <button className="btn" aria-label={ano ? 'Ano anterior' : 'Mês anterior'} onClick={() => mv(ano ? -12 : -1)}><Icone n="anterior" /></button>
          <span className="rot">{!ano ? MN[+p[1] - 1] + ' ' : ''}{p[0]}</span>
          <button className="btn" aria-label={ano ? 'Próximo ano' : 'Próximo mês'} onClick={() => mv(ano ? 12 : 1)}><Icone n="proximo" /></button>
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

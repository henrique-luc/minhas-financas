// Estrutura da tela: título, abas, navegação de mês e a página aberta.

import { useEffect } from 'react';
import { S, commit, save, useDados, lancamentosMaeComoInvestimento } from './lib/store.js';
import { ofs } from './lib/calc.js';
import { MN, R, sum } from './lib/util.js';
import { ABAS, PAGINAS_BLOQUEADAS } from './config.js';
import { Dialogo, ProvedorUI, useUI } from './ui/contexto.jsx';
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

  return (
    <main>
      <div className="top">
        <h1><span className="mas">🐷</span> Minhas finanças</h1>
        <div />
      </div>
      <Abas />
      <div id="app"><Pagina /></div>
      <div id="dlg">{dialogo}</div>
      <div id="toast" hidden={!aviso} role="status">{aviso}</div>
      <ListaPessoas />
    </main>
  );
}

function Abas() {
  const { tab, setTab, ym, mv } = useUI();
  const p = ym.split('-');
  return (
    <div className="tabs" id="tabs">
      {ABAS.map(([k, icone, nome]) => {
        const trancada = PAGINAS_BLOQUEADAS.includes(k);
        return (
          <button key={k} className={(tab === k ? 'on' : '') + (trancada ? ' lk' : '')} onClick={() => setTab(k)}>
            {trancada ? '🔒 ' + nome : icone + ' ' + nome}
          </button>
        );
      })}
      {['mes', 'ano', 'str'].includes(tab) && (
        <span className="mn" style={{ marginLeft: 'auto' }}>
          <button className="btn" aria-label={tab === 'ano' ? 'Ano anterior' : 'Mês anterior'} onClick={() => mv(tab === 'ano' ? -12 : -1)}>‹</button>
          {tab !== 'ano' ? MN[+p[1] - 1] + ' ' : ''}
          {p[0]}
          <button className="btn" aria-label={tab === 'ano' ? 'Próximo ano' : 'Próximo mês'} onClick={() => mv(tab === 'ano' ? 12 : 1)}>›</button>
        </span>
      )}
    </div>
  );
}

/** Sugestões de nomes de pessoas (usadas ao dividir um gasto) */
function ListaPessoas() {
  const pp = {};
  S.tx.forEach((t) => ofs(t).forEach((o) => (pp[o.w] = 1)));
  (S.assin || []).forEach((a) => (a.parts || []).forEach((q) => (pp[q] = 1)));
  return (
    <datalist id="ppl">
      {Object.keys(pp).map((c) => <option key={c} value={c} />)}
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

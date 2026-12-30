// Anotar no celular: ocupa a tela inteira, com o valor primeiro e botões no lugar das listas.
// O que ele faz é o do computador (useNovoLancamento, em src/ui/NovoLancamento.jsx).

import { useRef, useState } from 'react';
import { S } from '../../src/lib/store.js';
import { pc } from '../../src/lib/calc.js';
import { iconeDe } from '../../src/lib/categorias.js';
import { acharMeta } from '../../src/lib/metas.js';
import { R, az, ev, hoje, mesAtual, resolverConta } from '../../src/lib/util.js';
import { useUI } from '../../src/ui/contexto.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { DesenhoCategoria } from '../../src/ui/IconeCategoria.jsx';
import { MesDestino } from '../../src/ui/MesDestino.jsx';
import { EscolherMeta } from '../../src/ui/MetaPecas.jsx';
import { EscolherDivida, TIPOS, useNovoLancamento } from '../../src/ui/NovoLancamento.jsx';
import { useTecladoDaJanela } from '../../src/ui/teclado.js';
import { CamposEstorno } from '../../src/dialogos/Estorno.jsx';
import { ContasQueSeRepetem } from '../../src/dialogos/ContasQueSeRepetem.jsx';
import { DicaVale } from '../../src/dialogos/Vale.jsx';
import { BotaoIcone, Traco } from './pecas.jsx';

const RECENTES = 150; // lançamentos que dizem o que a pessoa mais usa
const NA_GRADE = 8;
const NAS_FICHAS = 5;

/** Do mais usado ao menos usado ultimamente; o que nunca foi usado fica no fim, na ordem em que veio */
function maisUsados(todos, campo) {
  const n = {};
  S.tx.filter((t) => t[campo] && !t.est && (t.k === 'var' || t.k === 'fixo')).slice(-RECENTES).forEach((t) => (n[t[campo]] = (n[t[campo]] || 0) + 1));
  return todos.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0));
}

/** Os primeiros da lista, sempre com o escolhido entre eles */
const primeiros = (l, n, escolhido) => (!escolhido || l.slice(0, n).includes(escolhido) || !l.includes(escolhido) ? l.slice(0, n) : l.slice(0, n - 1).concat(escolhido));

const PERGUNTA = { in: ['O que entrou?', 'Ex.: salário'], inv: ['Onde guardou?', 'Ex.: poupança'], fixo: ['Que conta é?', 'Ex.: aluguel'], var: ['O que foi?', 'Ex.: mercado'] };

export default function Novo(props) {
  const { abrir } = useUI();
  const { f, setF, mudar, mudarTipo, adicionar, dividir, aoSair, semDetalhes, vale, data, sugerido, destino, jaPagou, pays, irParaDividas } = useNovoLancamento(props);
  const [cats] = useState(() => maisUsados(S.cats.slice().sort(az), 'c'));
  const [formas] = useState(() => maisUsados(pays, 'pay'));
  const [todasCats, setTodasCats] = useState(false);
  const [todasFormas, setTodasFormas] = useState(false);
  const caixa = useRef(null);
  const nome = useRef(null);
  useTecladoDaJanela(caixa, aoSair);

  const gasto = !semDetalhes;
  const cartao = gasto && S.cards.some((c) => c.n === f.pay);
  const n = parseInt(f.parcelas) || 1;
  const v = ev(f.v) || 0;
  const [pergunta, exemplo] = PERGUNTA[f.k] || PERGUNTA.var;
  const mudaDeMes = data && destino !== data.slice(0, 7);
  const diaDito = !f.dt ? 'Escolher o dia' : (f.dt === hoje() ? 'Hoje, ' : '') + f.dt.slice(8) + '/' + f.dt.slice(5, 7) + (f.dt.slice(0, 4) === hoje().slice(0, 4) ? '' : '/' + f.dt.slice(0, 4));
  const noFim = (e, f2) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (f2) f2();
    else e.target.blur();
  };

  return (
    <div className="ov">
      <div className="box c-tela" role="dialog" aria-modal="true" aria-label="Novo lançamento" tabIndex={-1} ref={caixa}>
        <header className="c-cab">
          <h1>Novo lançamento</h1>
          <BotaoIcone n="fechar" rotulo="Fechar" onClick={aoSair} />
        </header>
        <main className="c-rl novo">
          <div className="tipos" role="group" aria-label="Tipo">
            {TIPOS.map(([k, rotulo]) => <button key={k} type="button" className={'seg' + (f.k === k ? ' on' : '')} aria-pressed={f.k === k} onClick={() => mudarTipo(k)}>{rotulo}</button>)}
          </div>

          {f.k === 'est' ? (
            <div className="c-junto"><CamposEstorno f={f} mudar={(x) => setF((y) => ({ ...y, ...x }))} /></div>
          ) : (
            <>
              <label className="c-valor">
                {f.k === 'divpag' ? 'Quanto pagou?' : f.k === 'in' ? 'Quanto entrou?' : f.k === 'inv' ? 'Quanto guardou?' : n > 1 ? 'Quanto é cada parcela?' : 'Quanto foi?'}
                <input inputMode="decimal" enterKeyHint="next" autoComplete="off" autoFocus={!f.v} placeholder="0,00" value={f.v} onChange={(e) => mudar('v', e.target.value)} onBlur={(e) => mudar('v', resolverConta(e.target.value))} onKeyDown={(e) => noFim(e, () => (nome.current && !f.d ? nome.current.focus() : e.target.blur()))} />
                {n > 1 && v > 0 && <>{n} parcelas de {R(v)}: {R(n * v)} no total</>}
              </label>
              {f.k === 'divpag' ? (
                <EscolherDivida f={f} setF={setF} irParaDividas={irParaDividas} />
              ) : (
                <label className="fl">
                  {pergunta}
                  <input ref={nome} enterKeyHint="done" autoComplete="off" placeholder={f.k === 'inv' && acharMeta(f.meta) ? 'Se não disser, vai o nome da meta' : exemplo} value={f.d} onChange={(e) => mudar('d', e.target.value)} onKeyDown={(e) => noFim(e)} />
                </label>
              )}
            </>
          )}

          {f.k === 'inv' && <EscolherMeta valor={f.meta || ''} onChange={(id) => mudar('meta', id)} soma={destino <= mesAtual() ? v : 0} />}

          {gasto && (
            <>
              <div>
                <p className="c-rot">Categoria</p>
                <div className="c-cat" role="group" aria-label="Categoria">
                  {(todasCats ? cats.slice().sort(az) : primeiros(cats, NA_GRADE, f.c)).map((c) => (
                    <button key={c} type="button" aria-pressed={f.c === c} onClick={() => { mudar('c', f.c === c ? '' : c); setTodasCats(false); }}><DesenhoCategoria id={iconeDe(c)} tam={24} />{c}</button>
                  ))}
                  {cats.length > NA_GRADE && <button type="button" aria-expanded={todasCats} onClick={() => setTodasCats(!todasCats)}><Traco n={todasCats ? 'recolher' : 'mais'} />{todasCats ? 'Menos' : 'Todas'}</button>}
                </div>
              </div>
              <div>
                <p className="c-rot">Pagou com</p>
                <div className="c-chs" role="group" aria-label="Pagou com">
                  {(todasFormas ? formas : primeiros(formas, NAS_FICHAS, f.pay)).map((x) => (
                    <button key={x} type="button" aria-pressed={f.pay === x} onClick={() => mudar('pay', x)}>{temCor(x) && <i className="c-cor" style={{ '--c': pc(x) }} />}{x}</button>
                  ))}
                  {!todasFormas && formas.length > NAS_FICHAS && <button type="button" onClick={() => setTodasFormas(true)}>Outro</button>}
                </div>
              </div>
            </>
          )}

          {f.k !== 'est' && (
            <div className="c-dois">
              <label className="c-dt">
                <span className="btn c-liso" aria-hidden="true"><Icone n="mes" /><span>{diaDito}</span></span>
                <input type="date" aria-label="Data" value={f.dt} onChange={(e) => e.target.value && setF((x) => ({ ...x, dt: e.target.value, mes: '' }))} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* o toque já abre */ } }} />
              </label>
              {gasto && (
                <button type="button" className="btn c-liso" onClick={dividir}><Icone n="pessoas" /><span>{f.divisao.length ? 'Com ' + f.divisao.map((q) => q.w).join(', ') : 'Dividir'}</span></button>
              )}
              {(cartao || n > 1) && !vale && (
                <select aria-label="Parcelas" value={n} onChange={(e) => mudar('parcelas', e.target.value === '1' ? '' : e.target.value)}>
                  <option value={1}>À vista</option>
                  {Array.from({ length: 59 }, (_, i) => i + 2).map((x) => <option key={x} value={x}>Parcelado em {x} vezes</option>)}
                </select>
              )}
            </div>
          )}
          {gasto && f.divisao.length > 0 && <p className="c-nota">{f.divisao.map((q) => q.w + ' ' + R(q.v) + (jaPagou.includes(q.w) ? ' (já pagou)' : '')).join(', ')}</p>}
          {vale && <DicaVale pay={f.pay} data={data} valor={v} desconta={f.desconta} onDesconta={(x) => mudar('desconta', x)} />}
          {f.k !== 'divpag' && f.k !== 'est' && !vale && data && (cartao || mudaDeMes || !!f.mes) && (
            <MesDestino gasto={gasto} pay={f.pay} sugerido={sugerido} valor={destino} onChange={(m) => mudar('mes', m)} />
          )}
          {(f.k === 'in' || (f.k === 'fixo' && n === 1)) && (
            <label className="ck" style={{ margin: 0 }}>
              <input type="checkbox" checked={f.fixa} onChange={(e) => mudar('fixa', e.target.checked)} />
              <span>Repete todo mês. Aparece como {f.k === 'in' ? 'prevista até chegar' : 'previsto até você anotar'}.</span>
            </label>
          )}
          {f.k === 'fixo' && !f.d && !f.v && <button type="button" className="btn" onClick={() => abrir(<ContasQueSeRepetem />)}>Marcar várias contas de uma vez</button>}
        </main>
        <footer className="c-pe"><button type="button" className="btn pri c-g" onClick={adicionar}>Salvar</button></footer>
      </div>
    </div>
  );
}

const temCor = (n) => S.cards.some((c) => c.n === n) || (S.vales || []).some((x) => x.n === n);

// Página "Metas": dinheiro sendo juntado para alguma coisa. O que entra nas metas
// vem de "Guardar e investir" no Mês. Embaixo, "Quero comprar": a lista de
// compras, em que qualquer item pode virar meta.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { corMeta, desfazerCompra, listaCompras, metaDoItem, metasAbertas, painelMetas, situacao } from '../lib/metas.js';
import { R, addM, ev, lbl, mIdx, mesAtual, resolverConta, uid } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { Vazio } from '../ui/comuns.jsx';
import { BarrasMeses, TagMeta, mesMin, r0, rs } from '../ui/MetaPecas.jsx';
import { ChipMeta, ComprouItem, DetalheMeta, EditarItem, ExcluirMeta, FormMeta, TirarDinheiro } from '../dialogos/Metas.jsx';
import Icone from '../ui/Icone.jsx';

export default function Metas() {
  const { abrir } = useUI();
  const p = painelMetas();
  const nova = () => abrir(<FormMeta />);
  if (!S.goals.length) {
    return (
      <>
        <section className="sec mt-vazio" aria-label="Minhas metas">
          <Icone n="cafe" tam={36} className="vz-ico" />
          <h2>Nada por aqui. Bora passar um café?</h2>
          <p className="mu">Crie uma meta para juntar dinheiro: uma viagem, uma reserva, um notebook. O Coffree mostra quanto falta e quando você chega lá.</p>
          <button type="button" className="btn pri" onClick={nova}><Icone n="mais" /> Criar a primeira meta</button>
        </section>
        <QueroComprar />
      </>
    );
  }
  return (
    <>
      {p.abertas.length > 0 && <Resumo p={p} />}
      <div className="mt-grade">
        <div className="mt-col">
          <section className="sec" aria-label="Minhas metas">
            <div className="sec-top">
              <h2>Minhas metas</h2>
              {p.abertas.length > 0 && <span className="mu mt-leg">ritmo = média do que você guardou nos últimos 3 meses</span>}
            </div>
            {p.abertas.length ? (
              <>
                <div className="dv-l mt-l th">
                  <span>Meta</span>
                  <span>Quanto já guardou</span>
                  <span className="v">Falta</span>
                  <span />
                </div>
                {p.abertas.map((s) => <LinhaMeta key={s.g.id} s={s} />)}
                <p className="mu mt-pe">Clique numa meta para ver o histórico, guardar mais ou mudar o valor e o prazo. Ordem: a que chega primeiro em cima.</p>
              </>
            ) : (
              <Vazio titulo="Todas as metas chegaram. Bora passar um café?">Crie outra em "Nova meta" quando quiser juntar para mais alguma coisa.</Vazio>
            )}
          </section>
          <Concluidas l={p.concluidas} />
        </div>
        <div className="mt-col">
          <GuardadoNoMes p={p} />
          <section className="sec" aria-label="Guardado nas metas, mês a mês">
            <div className="sec-top">
              <h2>Guardado nas metas, mês a mês</h2>
              {p.media > 0.004 && <span className="mu mt-leg">média {r0(p.media)}</span>}
            </div>
            <BarrasMeses dados={p.grafico} rotulo="Guardado nas metas" numeros />
          </section>
        </div>
      </div>
      <QueroComprar />
      <button type="button" className="btn pri fab" onClick={nova}>
        <Icone n="mais" tam={22} />
        Nova meta
      </button>
    </>
  );
}

function Resumo({ p }) {
  const pct = p.total > 0 ? Math.min(100, Math.round((p.guardado / p.total) * 100)) : 0;
  const n = p.abertas.length;
  const extra = [p.semMeta > 0.004 && 'mais ' + R(p.semMeta) + ' sem meta', p.tirou > 0.004 && 'tirou ' + R(p.tirou)].filter(Boolean).join(' · ');
  return (
    <section className="hero heroi" aria-label="Resumo das metas">
      <div>
        <small>Guardado para as suas metas</small>
        <div className="big">{R(p.guardado)}</div>
        <div className="dv-hero-barra">
          <span className="dv-barra"><i style={{ width: pct + '%' }} /></span>
          <span>de <b>{R(p.total)}</b> {n === 1 ? 'na meta' : 'nas ' + n + ' metas'} ({pct}%)</span>
        </div>
      </div>
      <div className="h-lado">
        <div className="g3">
          <div className="caixa">
            <b>{R(p.comMeta)}</b>
            <span>Foi para metas em {mesMin(mesAtual())}</span>
            <small>{extra || (p.comMeta > 0.004 ? 'tudo com meta' : 'nada guardado ainda')}</small>
          </div>
          <div className="caixa">
            <b>{p.proxima ? lbl(p.proxima.chega) : '—'}</b>
            <span>Próxima a chegar{p.proxima ? ': ' + p.proxima.g.n : ''}</span>
            <small>{p.proxima ? 'faltam ' + R(p.proxima.falta) : 'aparece depois de um mês guardando'}</small>
          </div>
        </div>
      </div>
    </section>
  );
}

const parar = (f) => (e) => {
  e.stopPropagation();
  f();
};

function LinhaMeta({ s }) {
  const { abrir } = useUI();
  const { g } = s;
  const detalhe = () => abrir(<DetalheMeta id={g.id} />);
  const editar = () => abrir(<FormMeta id={g.id} />);
  const sub = [
    g.pz && (s.estado === 'passou' ? 'era até ' : 'até ') + lbl(g.pz),
    s.precisa > 0.004 && 'precisa de ' + r0(s.precisa) + '/mês',
    s.ritmo > 0.004 && 'você guarda ' + r0(s.ritmo) + '/mês',
    s.estado === 'parada' && (s.nuncaGuardou ? 'nada guardado no Mês ainda' : 'nada guardado nos últimos 3 meses'),
  ].filter(Boolean).join(' · ');
  return (
    <div
      className="dv-l mt-l clica"
      style={{ '--c': corMeta(g) }}
      role="button"
      tabIndex={0}
      aria-label={'Ver ' + g.n}
      onClick={detalhe}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          detalhe();
        }
      }}
    >
      <span className="n">
        <b>{g.n}<ChipMeta s={s} /></b>
        <small>
          {sub}
          {s.estado === 'passou' && <> · <button type="button" className="lnk" onClick={parar(editar)}>Mudar prazo</button></>}
        </small>
      </span>
      <span className="dv-prog">
        <span className="dv-barra"><i style={{ width: s.pct + '%' }} /></span>
        <span>{rs(s.guardado)} de {rs(g.t)} ({s.pct}%)</span>
      </span>
      <span className="v dv-falta">
        {R(s.falta)}
        <small>{s.chega ? (s.estado === 'ok' ? 'chega em ' : 'nesse ritmo, ') + lbl(s.chega) : s.estado === 'nova' ? 'previsão em ' + mesMin(addM(mesAtual(), 1)) : 'sem previsão'}</small>
      </span>
      <span className="ac">
        <button className="x ed" aria-label={'Editar ' + g.n} title="Editar" onClick={parar(editar)}><Icone n="editar" /></button>
        <button className="x del" aria-label={'Excluir ' + g.n} title="Excluir" onClick={parar(() => abrir(<ExcluirMeta id={g.id} />))}><Icone n="excluir" /></button>
      </span>
    </div>
  );
}

function Concluidas({ l }) {
  const { abrir } = useUI();
  if (!l.length) return null;
  const ano = mesAtual().slice(0, 4);
  const noAno = l.filter((s) => (s.chegouEm || s.g.fim || '').slice(0, 4) === ano).length;
  return (
    <section className="sec" aria-label="Concluídas">
      <div className="sec-top">
        <h2>Concluídas</h2>
        {noAno > 0 && <span className="mu mt-leg">{noAno} em {ano}</span>}
      </div>
      {l.map((s) => {
        const { g } = s;
        const antes = g.pz && s.chegouEm ? mIdx(g.pz) - mIdx(s.chegouEm) : 0;
        const txt = [
          s.chegouEm ? 'chegou em ' + lbl(s.chegouEm) + (antes > 0 ? ', ' + antes + (antes === 1 ? ' mês' : ' meses') + ' antes do prazo' : '') : g.fim ? 'encerrada em ' + lbl(g.fim.slice(0, 7)) : '',
          s.estado === 'usada' ? (s.usou ? 'já usado' : '') : 'dinheiro ainda guardado',
        ].filter(Boolean).join(' · ');
        return (
          <div key={g.id} className="mt-quit">
            <button type="button" className="dv-quit" onClick={() => abrir(<DetalheMeta id={g.id} />)}>
              <span className="dv-selo"><Icone n="ok" tam={14} /></span>
              <span className="cob-n"><b>{g.n}</b><small>{txt}</small></span>
              <span className="v">{R(g.t)}</span>
            </button>
            {s.estado === 'chegou' && <button type="button" className="btn sm" onClick={() => abrir(<TirarDinheiro id={g.id} tudo />)}>Usar o dinheiro</button>}
          </div>
        );
      })}
    </section>
  );
}

/** O que foi guardado neste mês e para qual meta; o que ficou sem meta dá para ligar aqui */
function GuardadoNoMes({ p }) {
  const { toast } = useUI();
  const cur = mesAtual();
  const mes3 = lbl(cur).slice(0, 3);
  const abertas = metasAbertas();
  const ligar = (t, id) => {
    t.meta = id;
    commit();
    toast('Agora soma em ' + S.goals.find((g) => g.id === id).n + '.');
  };
  return (
    <section className="sec" aria-label={'Guardado em ' + mesMin(cur)}>
      <div className="sec-top">
        <h2>Guardado em {mesMin(cur)}</h2>
        {p.depositos.length > 0 && <span className="tot">{R(p.comMeta + p.semMeta)}</span>}
      </div>
      {p.depositos.map((t) => {
        const ligada = t.meta && S.goals.some((g) => g.id === t.meta);
        return (
          <div key={t.id} className="cob">
            <span className="cob-d">{t.date.slice(8)}<small>{t.date.slice(0, 7) === cur ? mes3 : lbl(t.date.slice(0, 7)).slice(0, 3)}</small></span>
            <span className="cob-n">
              <b>{t.d}</b>
              {ligada ? (
                <TagMeta id={t.meta} />
              ) : (
                <>
                  <small>sem meta</small>
                  {abertas.length > 0 && (
                    <select className="mt-esc" aria-label={'Escolher a meta de ' + t.d} value="" onChange={(e) => ligar(t, e.target.value)}>
                      <option value="" disabled>Escolher meta…</option>
                      {abertas.map((g) => <option key={g.id} value={g.id}>{g.n}</option>)}
                    </select>
                  )}
                </>
              )}
            </span>
            <span className="v">{R(t.v)}</span>
          </div>
        );
      })}
      {!p.depositos.length && <div className="empty">Nada guardado em {mesMin(cur)} ainda. Clique numa meta e em "Guardar agora".</div>}
      <p className="mu mt-pe">Vem de "Guardar e investir" no Mês. Ao lançar lá, você escolhe a meta: não precisa anotar duas vezes.</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Quero comprar
// ---------------------------------------------------------------------------

const NOVO = { n: '', q: '', c: '', p: 'Média' };
const CLASSE_PRIO = { Alta: 'alta', 'Média': 'media', Baixa: 'baixa' };
const MESES_LISTA = 24;

function QueroComprar() {
  const { toast } = useUI();
  const [f, setF] = useState(NOVO);
  const [ver, setVer] = useState(false);
  const { pend, feitos, total } = listaCompras();
  const temMeta = pend.some((x) => metaDoItem(x));
  const mudar = (campo) => (e) => setF((x) => ({ ...x, [campo]: e.target.value }));
  const adicionar = (e) => {
    e.preventDefault();
    if (!f.n.trim()) {
      toast('Escreva o que quer comprar.');
      return;
    }
    const c = f.c.trim() ? ev(f.c) : 0;
    if (!(c >= 0)) {
      toast('Confira o valor.');
      return;
    }
    S.lista.push({ id: uid(), n: f.n.trim(), p: f.p, c, dt: f.q ? f.q + '-01' : '', ok: false });
    setF(NOVO);
    commit();
    e.target.querySelector('input').focus();
  };
  const cur = mesAtual();
  return (
    <section className="sec mt-compras" aria-label="Quero comprar">
      <div className="sec-top">
        <h2>Quero comprar {total > 0.004 && <span className="tot">{R(total)}</span>}</h2>
        {temMeta && <span className="mu mt-leg">sem contar o que virou meta</span>}
      </div>
      <form className="mt-qc novo-item" aria-label="Adicionar item à lista" onSubmit={adicionar}>
        <span className="mt-mais"><Icone n="mais" tam={14} /></span>
        <input aria-label="O que quer comprar" placeholder="O que quer comprar?" value={f.n} onChange={mudar('n')} />
        <select aria-label="Quando (opcional)" className={f.q ? '' : 'vz'} value={f.q} onChange={mudar('q')}>
          <option value="">Quando?</option>
          {Array.from({ length: MESES_LISTA }, (_, i) => addM(cur, i)).map((m) => <option key={m} value={m}>{lbl(m)}</option>)}
        </select>
        <input aria-label="Quanto custa" className="v" inputMode="text" placeholder="R$ 0,00" value={f.c} onChange={mudar('c')} onBlur={(e) => { const r = resolverConta(e.target.value); setF((x) => ({ ...x, c: r })); }} />
        <select aria-label="Prioridade" value={f.p} onChange={mudar('p')}>
          <option value="Média">Prioridade média</option>
          <option value="Alta">Prioridade alta</option>
          <option value="Baixa">Prioridade baixa</option>
        </select>
        <button className="btn pri sm">Adicionar</button>
      </form>
      {pend.length > 0 && (
        <div className="mt-qc th">
          <span /><span>Item</span><span>Quando</span><span className="v">Quanto</span><span /><span />
        </div>
      )}
      {pend.map((x) => <Item key={x.id} x={x} />)}
      <p className="mu mt-pe">
        {pend.length
          ? 'Ao marcar como comprado, o Coffree oferece lançar o gasto no Mês. Se o item era meta, pergunta se o dinheiro saiu dela. "Virar meta" cria uma meta com o nome e o valor do item, para ir guardando até comprar.'
          : feitos.length
            ? 'Tudo comprado! Anote a próxima coisa que você quer comprar.'
            : 'Anote o que você quer comprar. O que for caro pode virar uma meta.'}{' '}
        {feitos.length > 0 && <button type="button" className="lnk" aria-expanded={ver} onClick={() => setVer((v) => !v)}>{ver ? 'Esconder comprados' : 'Ver comprados (' + feitos.length + ')'}</button>}
      </p>
      {ver && feitos.slice().sort((a, b) => ((a.cdt || '') > (b.cdt || '') ? -1 : 1)).map((x) => <Item key={x.id} x={x} />)}
    </section>
  );
}

function Item({ x }) {
  const { abrir, ask, toast } = useUI();
  const g = metaDoItem(x);
  const marcar = () => {
    if (!x.ok) {
      abrir(<ComprouItem id={x.id} />);
      return;
    }
    const voltar = () => {
      desfazerCompra(x);
      commit();
      toast(x.n + ' voltou para a lista.');
    };
    if (x.lan) ask('Desfazer a compra de "' + x.n + '"? O gasto lançado sai do Mês' + (g ? ' e o dinheiro volta para a meta' : '') + '.', voltar);
    else voltar();
  };
  const excluir = () =>
    ask('Tirar "' + x.n + '" da lista?' + (g && !x.ok ? ' A meta continua.' : x.lan ? ' O gasto continua no Mês.' : ''), () => {
      S.lista = S.lista.filter((i) => i !== x);
      commit();
    });
  return (
    <div className={'mt-qc' + (x.ok ? ' feito' : '')}>
      <input className="chk" type="checkbox" aria-label={'Comprei: ' + x.n} checked={!!x.ok} onChange={marcar} />
      <span className="mt-qn"><b>{x.n}</b>{!x.ok && <span className={'mt-prio-tag ' + (CLASSE_PRIO[x.p] || 'media')}>{String(x.p || 'Média').toLowerCase()}</span>}</span>
      <span className="mt-qd">{x.ok ? (x.cdt ? 'comprado em ' + lbl(x.cdt.slice(0, 7)) : 'comprado') : x.dt ? lbl(x.dt.slice(0, 7)) : 'sem data'}</span>
      <span className="v">{x.c ? R(x.c) : ''}</span>
      <span className="mt-qm">
        {x.ok ? null : g ? (
          <button type="button" className="mt-tag clica" style={{ '--c': corMeta(g) }} title="Ver a meta" onClick={() => abrir(<DetalheMeta id={g.id} />)}><i />virou meta ({g.fim ? 'já usada' : situacao(g).pct + '%'})</button>
        ) : (
          <button type="button" className="btn sm" onClick={() => abrir(<FormMeta item={x} />)}>Virar meta</button>
        )}
      </span>
      <span className="ac">
        {!x.ok && <button className="x ed" aria-label={'Editar ' + x.n} title="Editar" onClick={() => abrir(<EditarItem id={x.id} />)}><Icone n="editar" /></button>}
        <button className="x del" aria-label={'Excluir ' + x.n} title="Excluir" onClick={excluir}><Icone n="excluir" /></button>
      </span>
    </div>
  );
}

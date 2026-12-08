// Página "Compras": lista de coisas para comprar, com prioridade e custo.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { R, ev, sum, uid } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { Hero } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const NOVO = { n: '', p: 'Média', c: '', dt: '' };

export default function Compras() {
  const { toast } = useUI();
  const [novo, setNovo] = useState(NOVO);
  const [mostrarComprados, setMostrarComprados] = useState(false);
  const pend = S.lista.filter((x) => !x.ok).sort((a, b) => ((a.dt || '9') < (b.dt || '9') ? -1 : 1));
  const feitos = S.lista.filter((x) => x.ok);

  const adicionar = () => {
    if (!novo.n.trim()) {
      toast('Digite o nome do item.');
      return;
    }
    S.lista.push({ id: uid(), n: novo.n.trim(), p: novo.p, c: ev(novo.c) || 0, dt: novo.dt, ok: false });
    setNovo(NOVO);
    commit();
  };
  const mudar = (campo) => (e) => setNovo((x) => ({ ...x, [campo]: e.target.value }));

  const linha = (x) => (
    <div key={x.id} className="row">
      <input
        className="chk"
        type="checkbox"
        aria-label="Comprado"
        checked={!!x.ok}
        onChange={() => {
          x.ok = !x.ok;
          commit();
        }}
      />
      <div className="d">
        <b>{x.n}</b>
        <div className="m">
          <span>prioridade {String(x.p).toLowerCase()}</span>
          {x.dt && <span>até {x.dt.split('-').reverse().join('/')}</span>}
        </div>
      </div>
      <span className="v">{x.c ? R(x.c) : ''}</span>
      <button
        className="x"
        aria-label="Excluir"
        onClick={() => {
          S.lista = S.lista.filter((t) => t.id !== x.id);
          commit();
        }}
      >
        <Icone n="excluir" />
      </button>
    </div>
  );

  return (
    <>
      <Hero
        titulo="Lista de compras, falta comprar"
        valor={R(sum(pend.map((x) => ({ v: x.c }))))}
        itens={[['Itens pendentes', pend.length], ['Comprados', feitos.length], ['Alta prioridade', pend.filter((x) => x.p === 'Alta').length]]}
      />
      <div className="sec">
        <h2>Novo item</h2>
        <div className="form">
          <input className="w3" aria-label="Item" placeholder="Item" value={novo.n} onChange={mudar('n')} />
          <select aria-label="Prioridade" value={novo.p} onChange={mudar('p')}>
            <option>Alta</option>
            <option>Média</option>
            <option>Baixa</option>
          </select>
          <input inputMode="decimal" aria-label="Custo" placeholder="Custo (R$)" value={novo.c} onChange={mudar('c')} />
          <input type="date" aria-label="Data estimada" value={novo.dt} onChange={mudar('dt')} />
          <button className="btn pri" onClick={adicionar}>Adicionar</button>
        </div>
      </div>
      <div className="sec">
        <h2>Para comprar</h2>
        {pend.length ? pend.map(linha) : <div className="empty">Tudo comprado!</div>}
      </div>
      <div className="sec">
        <h2>
          Comprados <button className="btn sm" onClick={() => setMostrarComprados((m) => !m)}>{mostrarComprados ? 'Esconder' : 'Mostrar'}</button>
        </h2>
        {mostrarComprados ? feitos.map(linha) : <div className="empty">{feitos.length} itens comprados.</div>}
      </div>
    </>
  );
}

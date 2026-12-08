// Página "Metas": objetivos com valor total e quanto já foi guardado.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { R, br, ev, hoje, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, Vazio } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

export default function Metas() {
  const { abrir } = useUI();
  return (
    <>
      <div className="top">
        <h2 style={{ margin: 0 }}>Minhas metas</h2>
        <button className="btn pri" onClick={() => abrir(<NovaMeta />)}>Nova meta</button>
      </div>
      {S.goals.length ? (
        S.goals.map((g) => <Meta key={g.id} g={g} />)
      ) : (
        <Vazio cartao titulo="Nada por aqui. Bora passar um café?">Crie uma meta com nome e valor total, depois registre quanto já guardou.</Vazio>
      )}
    </>
  );
}

function Meta({ g }) {
  const { ask } = useUI();
  const [valor, setValor] = useState('');
  const s = sum(g.dep);
  const pct = Math.min(100, (s / g.t) * 100);
  const guardar = () => {
    const v = ev(valor);
    if (!(v > 0)) return;
    g.dep.push({ id: uid(), d: hoje(), v });
    setValor('');
    commit();
  };
  return (
    <div className="sec">
      <div className="top" style={{ marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>{g.n}</h2>
        <button
          className="x"
          aria-label="Excluir meta"
          onClick={() =>
            ask('Excluir esta meta?', () => {
              S.goals = S.goals.filter((x) => x.id !== g.id);
              commit();
            })
          }
        >
          <Icone n="excluir" />
        </button>
      </div>
      <div className="bar"><i style={{ width: pct + '%' }} /></div>
      <p className="mu" style={{ margin: '8px 0' }}>
        {R(s)} de {R(g.t)} ({Math.round(pct)}%). Faltam {R(Math.max(0, g.t - s))}.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <input inputMode="decimal" aria-label="Valor guardado" placeholder="Valor guardado (R$)" value={valor} onChange={(e) => setValor(e.target.value)} />
        <button className="btn pri" onClick={guardar}>Guardar</button>
      </div>
      {g.dep.slice().reverse().map((d) => (
        <div key={d.id} className="row">
          <div className="d"><b>{br(d.d)}</b></div>
          <span className="v">{R(d.v)}</span>
          <button
            className="x"
            aria-label="Excluir"
            onClick={() => {
              g.dep = g.dep.filter((x) => x.id !== d.id);
              commit();
            }}
          >
            <Icone n="excluir" />
          </button>
        </div>
      ))}
    </div>
  );
}

function NovaMeta() {
  const { fechar, toast } = useUI();
  const [n, setN] = useState('');
  const [t, setT] = useState('');
  const criar = () => {
    const v = ev(t) || 0;
    if (!n.trim() || !(v > 0)) {
      toast('Informe o nome e o valor total.');
      return;
    }
    S.goals.push({ id: uid(), n: n.trim(), t: v, dep: [] });
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Nova meta" botoes={[['Criar', criar]]}>
      <Campo rotulo="Nome da meta (ex.: Viagem)" value={n} onChange={(e) => setN(e.target.value)} autoFocus />
      <Campo rotulo="Valor total (R$)" inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} />
    </Dialogo>
  );
}

// Página "Dívidas": empréstimos (o que foi comprado com o dinheiro e o que já foi devolvido).

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { dividaSaldo } from '../lib/calc.js';
import { R, br, ev, hoje, uid } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, Vazio } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

export default function Dividas() {
  const { abrir } = useUI();
  return (
    <>
      <div className="top">
        <h2 style={{ margin: 0 }}>Dívidas</h2>
        <button className="btn pri" onClick={() => abrir(<NovaDivida />)}>Nova dívida</button>
      </div>
      {S.dividas.length ? (
        <>
          <p className="mu" style={{ margin: '-4px 0 12px' }}>
            Cada dívida soma o que você já comprou com o dinheiro emprestado (itens) menos o que você já devolveu (pagamentos).
          </p>
          {S.dividas.map((dv) => <Divida key={dv.id} dv={dv} />)}
        </>
      ) : (
        <Vazio cartao titulo="Nada por aqui. Bora passar um café?">Cadastre com quem você está devendo (ex.: um empréstimo da sua mãe) para acompanhar o saldo.</Vazio>
      )}
    </>
  );
}

function Divida({ dv }) {
  const { abrir, ask } = useUI();
  return (
    <div className="sec">
      <div className="top" style={{ marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>
          {dv.pessoa} <span className="mu">— saldo de {R(dividaSaldo(dv))} para pagar</span>
        </h2>
        <button
          className="x"
          aria-label="Excluir dívida"
          onClick={() =>
            ask('Excluir esta dívida e todo o histórico dela?', () => {
              S.dividas = S.dividas.filter((d) => d.id !== dv.id);
              commit();
            })
          }
        >
          <Icone n="excluir" />
        </button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <button className="btn sm" onClick={() => abrir(<NovoItem dv={dv} />)}>+ Item comprado</button>
        <button className="btn sm pri" onClick={() => abrir(<NovoPagamento dv={dv} />)}>+ Registrar pagamento</button>
      </div>
      <h2 style={{ fontSize: 15 }}>Itens comprados com o empréstimo</h2>
      {dv.itens.length ? (
        dv.itens.map((x) => (
          <div key={x.id} className="row">
            <div className="d"><b>{x.d}</b><div className="m"><span>{br(x.dt)}</span></div></div>
            <span className="v">{R(x.v)}</span>
            <button
              className="x"
              aria-label="Excluir"
              onClick={() => {
                dv.itens = dv.itens.filter((i) => i.id !== x.id);
                commit();
              }}
            >
              <Icone n="excluir" />
            </button>
          </div>
        ))
      ) : (
        <div className="empty">Nenhum item ainda.</div>
      )}
      <h2 style={{ fontSize: 15, marginTop: 10 }}>Pagamentos feitos</h2>
      {dv.pagamentos.length ? (
        dv.pagamentos.map((x) => (
          <div key={x.id} className="row">
            <div className="d"><b>{br(x.dt)}</b></div>
            <span className="v">{R(x.v)}</span>
            <button
              className="x"
              aria-label="Excluir"
              onClick={() => {
                dv.pagamentos = dv.pagamentos.filter((p) => p.id !== x.id);
                commit();
              }}
            >
              <Icone n="excluir" />
            </button>
          </div>
        ))
      ) : (
        <div className="empty">Nenhum pagamento ainda.</div>
      )}
    </div>
  );
}

function NovaDivida() {
  const { fechar, toast } = useUI();
  const [p, setP] = useState('');
  const criar = () => {
    if (!p.trim()) {
      toast('Informe o nome.');
      return;
    }
    S.dividas.push({ id: uid(), pessoa: p.trim(), itens: [], pagamentos: [] });
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Nova dívida" botoes={[['Criar', criar]]}>
      <Campo rotulo="Com quem (nome)" value={p} onChange={(e) => setP(e.target.value)} autoFocus />
    </Dialogo>
  );
}

function NovoItem({ dv }) {
  const { fechar, toast } = useUI();
  const [d, setD] = useState('');
  const [v, setV] = useState('');
  const adicionar = () => {
    const valor = ev(v);
    if (!d.trim() || !(valor > 0)) {
      toast('Preencha a descrição e um valor maior que zero.');
      return;
    }
    dv.itens.push({ id: uid(), d: d.trim(), v: valor, dt: hoje() });
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Item comprado com o empréstimo" botoes={[['Adicionar', adicionar]]}>
      <Campo rotulo="Descrição" value={d} onChange={(e) => setD(e.target.value)} autoFocus />
      <Campo rotulo="Valor (R$)" inputMode="text" value={v} onChange={(e) => setV(e.target.value)} />
    </Dialogo>
  );
}

function NovoPagamento({ dv }) {
  const { ym, fechar, toast } = useUI();
  const [v, setV] = useState('');
  const [dt, setDt] = useState(hoje());
  const registrar = () => {
    const valor = ev(v);
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    dv.pagamentos.push({ id: uid(), v: valor, dt: dt || hoje(), m: ym });
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Registrar pagamento" botoes={[['Registrar', registrar]]}>
      <Campo rotulo="Valor pago (R$)" inputMode="text" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <Campo rotulo="Data" type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
    </Dialogo>
  );
}

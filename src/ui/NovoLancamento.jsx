// Formulário "Novo lançamento" da página Mês.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { R, addM, ev, hoje, lbl, resolverConta, sum, uid } from '../lib/util.js';
import { useUI } from './contexto.jsx';
import { SelectCategoria } from './comuns.jsx';
import { DividirComPessoas } from '../dialogos/Lancamentos.jsx';
import { definirRepeticao } from '../lib/entradasFixas.js';

function formInicial(ym) {
  const pays = formasPagamento();
  const h = hoje();
  return {
    k: 'var',
    dt: h.slice(0, 7) === ym ? h : ym + '-01',
    v: '',
    d: '',
    c: '',
    pay: pays.includes(S.defCard) ? S.defCard : pays[0] || '',
    parcelas: '',
    divisao: [],
    fixa: false,
  };
}

export function NovoLancamento() {
  const { ym, setTab, toast, abrir } = useUI();
  const [f, setF] = useState(() => formInicial(ym));
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const mudar = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));

  // Entrada, investimento e dívida não têm categoria, pagamento, parcelas nem divisão.
  const semDetalhes = f.k === 'in' || f.k === 'inv' || f.k === 'divpag';

  const mudarTipo = (k) => {
    setF((x) => {
      const n = { ...x, k };
      if (k === 'in' || k === 'inv' || k === 'divpag') {
        n.parcelas = '';
        n.divisao = [];
      }
      if (k === 'divpag') n.d = '';
      return n;
    });
  };

  const dividir = () => {
    const v = ev(f.v);
    if (!(v > 0)) {
      toast('Informe o valor do gasto antes de dividir.');
      return;
    }
    abrir(<DividirComPessoas titulo="Dividir gasto" total={v} lista={f.divisao} aoSalvar={(l) => mudar('divisao', l)} aoRemover={null} />);
  };

  const adicionar = () => {
    const v = ev(f.v);
    const dt = f.dt || ym + '-01';
    const k = f.k;
    if (k === 'divpag') {
      if (!(v > 0)) {
        toast('Informe um valor maior que zero.');
        return;
      }
      S.tx.push({ id: uid(), k: 'divpag', date: dt, m: ym, d: 'Pagamento de dívida', c: '', pay: '', par: '', v, paid: false });
      commit();
      setF(formInicial(ym));
      toast('Anotado!');
      return;
    }
    if (!f.d.trim() || !(v > 0)) {
      toast('Preencha a descrição e um valor maior que zero.');
      return;
    }
    let n = Math.max(1, Math.min(60, parseInt(f.parcelas) || 1));
    let dvs = f.divisao.slice();
    if (k === 'in' || k === 'inv') {
      n = 1;
      dvs = [];
    }
    if (sum(dvs) > v + 0.004) {
      toast('A divisão passa do valor do gasto. Refaça em "Dividir com pessoas".');
      return;
    }
    const grp = n > 1 ? uid() : undefined; // liga as parcelas da mesma compra
    if (k === 'in') {
      const t = { id: uid(), k, date: dt, m: ym, d: f.d.trim(), c: '', pay: '', par: '', v, paid: false };
      if (f.fixa) definirRepeticao(t, true);
      S.tx.push(t);
      commit();
      setF(formInicial(ym));
      toast(f.fixa ? 'Anotado! ' + t.d + ' vai aparecer como prevista nos próximos meses.' : 'Anotado!');
      return;
    }
    for (let i = 0; i < n; i++) {
      S.tx.push({
        id: uid(), k, date: dt, m: addM(ym, i), d: f.d.trim(),
        c: k === 'in' || k === 'inv' ? '' : f.c,
        pay: k === 'in' || k === 'inv' ? '' : f.pay,
        par: n > 1 ? i + 1 + '/' + n : '', v, paid: false,
        os: dvs.length ? dvs.map((q) => ({ w: q.w, v: q.v })) : undefined,
        grp,
      });
    }
    commit();
    setF(formInicial(ym));
    toast(n === 1 ? 'Anotado!' : 'Anotado! ' + n + ' parcelas de ' + R(v) + ' lançadas, de ' + lbl(ym) + ' até ' + lbl(addM(ym, n - 1)) + '.');
  };

  const pays = formasPagamento();

  return (
    <div className="sec">
      <div className="top" style={{ marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Novo lançamento <span className="mu">anote um gasto ou uma entrada</span></h2>
        <button className="btn sm" onClick={() => setTab('cfg')}>Gerenciar cartões e categorias</button>
      </div>
      <div className="form">
        <select aria-label="Tipo" value={f.k} onChange={(e) => mudarTipo(e.target.value)}>
          <option value="var">Gasto do dia a dia</option>
          <option value="fixo">Gasto fixo</option>
          <option value="in">Entrada</option>
          <option value="inv">Guardar / investir</option>
          <option value="divpag">Dívida</option>
        </select>
        <input type="date" aria-label="Data" value={f.dt} onChange={(e) => mudar('dt', e.target.value)} />
        <input
          inputMode="text"
          aria-label="Valor"
          placeholder="Valor (aceita 16+16)"
          value={f.v}
          onChange={(e) => mudar('v', e.target.value)}
          onBlur={(e) => mudar('v', resolverConta(e.target.value))}
        />
        <input className="w3" aria-label="Descrição" placeholder="Descrição" value={f.d} disabled={f.k === 'divpag'} onChange={(e) => mudar('d', e.target.value)} />
        <SelectCategoria className="w3" aria-label="Categoria / local" vazio="Categoria / local" value={f.c} onChange={(v) => mudar('c', v)} disabled={semDetalhes} />
        <select className="w3" aria-label="Pagamento" value={f.pay} disabled={semDetalhes} onChange={(e) => mudar('pay', e.target.value)}>
          {pays.map((x) => <option key={x}>{x}</option>)}
        </select>
        <button className="btn w3" type="button" onClick={() => setMaisOpcoes((m) => !m)}>Mais opções (parcelas e divisão)</button>
        {maisOpcoes && (
          <div className="form w6">
            <input className="w3" inputMode="numeric" aria-label="Parcelas" placeholder="Parcelas (1 = à vista)" value={f.parcelas} disabled={semDetalhes} onChange={(e) => mudar('parcelas', e.target.value)} />
            <button className="btn w3" type="button" disabled={semDetalhes} onClick={dividir}>Dividir com pessoas…</button>
            <span className="mu w3" style={{ alignSelf: 'center' }}>
              {f.divisao.length ? 'com ' + f.divisao.map((q) => q.w + ' ' + R(q.v)).join(', ') : 'Não dividido'}
            </span>
            <p className="mu w6" style={{ margin: 0 }}>
              Parcelado: informe o valor de cada parcela e quantas são; as próximas entram sozinhas nos meses seguintes. Para dividir um gasto com uma ou mais pessoas, use &quot;Dividir com pessoas&quot; (ou o botão ÷ na lista).
            </p>
          </div>
        )}
        {f.k === 'in' && (
          <label className="w6" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={f.fixa} onChange={(e) => mudar('fixa', e.target.checked)} /> Entrada fixa (repete todo mês, aparece como prevista até você confirmar)
          </label>
        )}
        <button className="btn pri w6" onClick={adicionar}>Adicionar</button>
      </div>
    </div>
  );
}

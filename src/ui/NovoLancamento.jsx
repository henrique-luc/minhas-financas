// "Novo lançamento" da página Mês: um botão flutuante (sempre visível, mesmo
// rolando a página) que abre um diálogo com o formulário.
//
// O diálogo do app é um só: ao abrir "Dividir com pessoas", o formulário some.
// Por isso o que foi digitado fica guardado em `rascunho` e volta quando o
// formulário reabre. O rascunho só vale para o mês em que foi começado.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { R, addM, ev, hoje, lbl, resolverConta, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from './contexto.jsx';
import Icone from './Icone.jsx';
import { SelectCategoria } from './comuns.jsx';
import { DividirComPessoas } from '../dialogos/Lancamentos.jsx';
import { definirRepeticao } from '../lib/entradasFixas.js';
import { ImportarExtrato } from '../dialogos/Importar.jsx';

let rascunho = null; // { ym, f }

const TIPOS = [
  ['var', 'Dia a dia'],
  ['fixo', 'Fixo'],
  ['in', 'Entrada'],
  ['inv', 'Guardar'],
  ['divpag', 'Dívida'],
];

/** Botão flutuante que abre o diálogo */
export function BotaoNovoLancamento() {
  const { abrir } = useUI();
  return (
    <button type="button" className="btn pri fab" onClick={() => abrir(<NovoLancamento />)}>
      <Icone n="mais" tam={22} />
      Novo lançamento
    </button>
  );
}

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

export function NovoLancamento({ tipo } = {}) {
  const { ym, setTab, toast, abrir, fechar } = useUI();
  const [f, setFBruto] = useState(() => (rascunho && rascunho.ym === ym && !tipo ? rascunho.f : { ...formInicial(ym), ...(tipo ? { k: tipo } : {}) }));
  const [maisOpcoes, setMaisOpcoes] = useState(() => !!(f.parcelas || f.divisao.length));
  const setF = (atualizar) =>
    setFBruto((x) => {
      const n = typeof atualizar === 'function' ? atualizar(x) : atualizar;
      rascunho = { ym, f: n };
      return n;
    });
  const mudar = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));
  const concluir = (msg) => {
    rascunho = null;
    fechar();
    toast(msg);
  };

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
    abrir(<DividirComPessoas titulo="Dividir gasto" total={v} lista={f.divisao} aoSalvar={(l) => {
          rascunho = { ym, f: { ...f, divisao: l } };
          setTimeout(() => abrir(<NovoLancamento />), 0);
        }} aoRemover={null} />);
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
      concluir('Anotado!');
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
      concluir(f.fixa ? 'Anotado! ' + t.d + ' vai aparecer como prevista nos próximos meses.' : 'Anotado!');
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
    concluir(n === 1 ? 'Anotado!' : 'Anotado! ' + n + ' parcelas de ' + R(v) + ' lançadas, de ' + lbl(ym) + ' até ' + lbl(addM(ym, n - 1)) + '.');
  };

  const pays = formasPagamento();
  const enviar = (e) => {
    e.preventDefault();
    adicionar();
  };

  return (
    <Dialogo titulo="Novo lançamento" botoes={[['Anotar', adicionar]]} extra={['Importar arquivo', () => abrir(<ImportarExtrato />)]}>
      <form className="novo" onSubmit={enviar}>
        <div className="tipos" role="group" aria-label="Tipo">
          {TIPOS.map(([k, rotulo]) => (
            <button key={k} type="button" className={'seg' + (f.k === k ? ' on' : '')} aria-pressed={f.k === k} onClick={() => mudarTipo(k)}>{rotulo}</button>
          ))}
        </div>
        {f.k !== 'divpag' && (
          <label className="fl">
            Descrição
            <input autoFocus placeholder={f.k === 'in' ? 'Ex.: salário' : f.k === 'inv' ? 'Ex.: reserva de emergência' : 'O que foi? Ex.: mercado'} value={f.d} onChange={(e) => mudar('d', e.target.value)} />
          </label>
        )}
        <div className="dupla">
          <label className="fl">
            Valor
            <input
              inputMode="text"
              autoFocus={f.k === 'divpag'}
              placeholder="R$ 0,00"
              value={f.v}
              onChange={(e) => mudar('v', e.target.value)}
              onBlur={(e) => mudar('v', resolverConta(e.target.value))}
            />
            <small className="mu">Aceita conta: 16+16</small>
          </label>
          <label className="fl">
            Data
            <input type="date" value={f.dt} onChange={(e) => mudar('dt', e.target.value)} />
          </label>
          {!semDetalhes && (
            <>
              <label className="fl">
                Categoria
                <SelectCategoria vazio="Escolha" value={f.c} onChange={(v) => mudar('c', v)} />
              </label>
              <label className="fl">
                Pagamento
                <select value={f.pay} onChange={(e) => mudar('pay', e.target.value)}>
                  {pays.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
        {f.k === 'in' && (
          <label className="fl" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={f.fixa} onChange={(e) => mudar('fixa', e.target.checked)} /> Entrada fixa (repete todo mês, aparece como prevista até você confirmar)
          </label>
        )}
        {!semDetalhes && (
          <div className="mais">
            <button type="button" className="lnk-forte" aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes((m) => !m)}>
              <Icone n="abaixo" tam={16} className={'ico' + (maisOpcoes ? ' gira-180' : '')} />
              Parcelar ou dividir com alguém
            </button>
            {maisOpcoes && (
              <div className="dupla" style={{ marginTop: 10 }}>
                <label className="fl">
                  Parcelas
                  <input inputMode="numeric" placeholder="1 = à vista" value={f.parcelas} onChange={(e) => mudar('parcelas', e.target.value)} />
                  <small className="mu">Valor de cada parcela; as próximas entram nos meses seguintes.</small>
                </label>
                <div className="fl">
                  Divisão
                  <button type="button" className="btn" onClick={dividir}>Dividir com pessoas…</button>
                  <small className="mu">{f.divisao.length ? 'com ' + f.divisao.map((q) => q.w + ' ' + R(q.v)).join(', ') : 'Não dividido'}</small>
                </div>
              </div>
            )}
          </div>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        <p className="mu" style={{ margin: '4px 0 0' }}>
          Faltando um cartão ou categoria? <button type="button" className="lnk" onClick={() => { fechar(); setTab('cfg'); }}>Gerenciar em Ajustes</button>
        </p>
      </form>
    </Dialogo>
  );
}

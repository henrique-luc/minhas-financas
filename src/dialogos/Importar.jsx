// Importar o extrato ou a fatura que o banco exporta (OFX ou CSV).
// Etapa 1: de onde é o arquivo e qual fatura. Etapa 2: revisar linha a linha e confirmar.
// Nada sai do computador: o arquivo é lido aqui mesmo.

import { useRef, useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { CASH, R, addM, br, lbl, uid } from '../lib/util.js';
import { classificar, lerArquivo } from '../lib/importar.js';
import { ehVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { SelectCategoria } from '../ui/comuns.jsx';

const TIPOS_IMP = [
  ['var', 'Dia a dia'],
  ['fixo', 'Fixo'],
  ['in', 'Entrada'],
];

export function ImportarExtrato() {
  const { ym, toast, fechar } = useUI();
  const pays = formasPagamento().filter((n) => !ehVale(n)); // o arquivo é do banco, onde o vale não aparece
  const cartoes = pays.filter((p) => !CASH.includes(p));
  const [pay, setPay] = useState(cartoes.includes(S.defCard) ? S.defCard : cartoes[0] || pays[0] || 'Pix');
  const [mesFatura, setMesFatura] = useState(ym);
  const [itens, setItens] = useState(null); // null = ainda escolhendo o arquivo
  const [arquivo, setArquivo] = useState('');
  const entrada = useRef(null);
  const cartao = !CASH.includes(pay);

  const escolher = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { linhas, formato } = lerArquivo(bytes, +ym.slice(0, 4));
      if (!linhas.length) {
        toast('Não encontrei lançamentos nesse arquivo. Ele precisa ser OFX ou CSV exportado pelo banco.');
        return;
      }
      setArquivo(f.name + ' · ' + formato);
      setItens(classificar(linhas, { pay, cartao, mesFatura }));
    } catch {
      toast('Não consegui ler esse arquivo. Ele precisa ser OFX ou CSV exportado pelo banco. Ih, derramou. Tenta de novo?');
    }
  };

  const mudar = (n, campo, valor) =>
    setItens((l) =>
      l.map((p) => {
        if (p.n !== n) return p;
        const q = { ...p, [campo]: valor };
        if (campo === 'k') {
          q.pay = valor === 'in' ? '' : pay;
          if (valor === 'in') q.c = '';
        }
        return q;
      })
    );

  const importar = () => {
    const sel = itens.filter((p) => p.marcado);
    if (!sel.length) {
      toast('Marque pelo menos um lançamento.');
      return;
    }
    for (const p of sel) {
      const d = p.d.trim() || 'Sem descrição';
      S.tx.push({ id: uid(), k: p.k, date: p.date, m: p.m, d, c: p.k === 'in' ? '' : p.c, pay: p.k === 'in' ? '' : p.pay, par: p.k === 'in' ? '' : p.par, v: p.v, paid: false });
    }
    commit();
    const meses = [...new Set(sel.map((p) => p.m))].sort();
    fechar();
    toast(sel.length + (sel.length === 1 ? ' lançamento importado' : ' lançamentos importados') + (meses.length === 1 ? ' em ' + lbl(meses[0]) + '.' : ', de ' + lbl(meses[0]) + ' a ' + lbl(meses[meses.length - 1]) + '.'));
  };

  if (!itens)
    return (
      <Dialogo titulo="Importar do banco">
        <div className="importar">
          <p style={{ marginTop: 0 }}>
            No app ou no site do banco, procure a opção de <b>exportar</b> o extrato ou a fatura em <b>OFX</b> ou <b>CSV</b>. Depois escolha o arquivo aqui. Ele é lido só no seu computador.
          </p>
          <div className="dupla">
            <label className="fl">
              De onde é o arquivo?
              <select value={pay} onChange={(e) => setPay(e.target.value)}>
                {cartoes.length > 0 && (
                  <optgroup label="Fatura de cartão">
                    {cartoes.map((x) => <option key={x}>{x}</option>)}
                  </optgroup>
                )}
                <optgroup label="Extrato da conta">
                  {CASH.map((x) => <option key={x}>{x}</option>)}
                </optgroup>
              </select>
            </label>
            {cartao ? (
              <label className="fl">
                Fatura de qual mês?
                <select value={mesFatura} onChange={(e) => setMesFatura(e.target.value)}>
                  {[-2, -1, 0, 1, 2].map((i) => {
                    const m = addM(ym, i);
                    return <option key={m} value={m}>{lbl(m)}</option>;
                  })}
                </select>
              </label>
            ) : (
              <p className="mu" style={{ margin: '22px 0 0' }}>Cada lançamento entra no mês da sua data.</p>
            )}
          </div>
          {cartao && <p className="mu">Todas as compras do arquivo entram na fatura de {lbl(mesFatura)}, pagas com {pay}.</p>}
          <input ref={entrada} type="file" accept=".ofx,.csv,.txt" hidden onChange={escolher} />
          <button type="button" className="btn pri" onClick={() => entrada.current.click()}>Escolher arquivo…</button>
        </div>
      </Dialogo>
    );

  const marcados = itens.filter((p) => p.marcado);
  const gastos = marcados.filter((p) => p.k !== 'in');
  const entradas = marcados.filter((p) => p.k === 'in');
  const todos = marcados.length === itens.length;
  return (
    <Dialogo titulo="Revisar importação" botoes={[['Importar ' + marcados.length, importar]]} extra={['Trocar arquivo', () => setItens(null)]}>
      <div className="importar">
        <p className="mu" style={{ marginTop: 0 }}>
          {arquivo} · {cartao ? 'fatura ' + pay + ' de ' + lbl(mesFatura) : 'extrato (' + pay + ')'}
        </p>
        <p style={{ margin: '0 0 10px' }}>
          Vão entrar <b>{gastos.length}</b> {gastos.length === 1 ? 'gasto' : 'gastos'} ({R(gastos.reduce((a, p) => a + p.v, 0))})
          {entradas.length > 0 && <> e <b>{entradas.length}</b> {entradas.length === 1 ? 'entrada' : 'entradas'} ({R(entradas.reduce((a, p) => a + p.v, 0))})</>}. Confira a categoria; da próxima vez o Coffree lembra.
        </p>
        <div className="imp-lista" role="table" aria-label="Lançamentos do arquivo">
          <div className="imp-row imp-cab" role="row">
            <label className="ck" style={{ margin: 0 }} title={todos ? 'Desmarcar todos' : 'Marcar todos'}>
              <input type="checkbox" checked={todos} onChange={(e) => setItens((l) => l.map((p) => ({ ...p, marcado: e.target.checked })))} aria-label="Marcar todos" />
            </label>
            <span>Data</span>
            <span>Descrição</span>
            <span>Tipo</span>
            <span>Categoria</span>
            <span className="v">Valor</span>
          </div>
          {itens.map((p) => (
            <div key={p.n} className={'imp-row' + (p.marcado ? '' : ' fora')} role="row">
              <input type="checkbox" checked={p.marcado} onChange={(e) => mudar(p.n, 'marcado', e.target.checked)} aria-label={'Importar ' + p.d} />
              <span className="mu">{br(p.date)}</span>
              <div className="imp-d">
                <input value={p.d} onChange={(e) => mudar(p.n, 'd', e.target.value)} aria-label="Descrição" />
                {(p.aviso || p.par) && (
                  <small className={p.aviso ? 'imp-aviso' : 'mu'}>
                    {p.par && 'parcela ' + p.par}
                    {p.par && p.aviso && ' · '}
                    {p.aviso}
                  </small>
                )}
              </div>
              <select value={p.k} onChange={(e) => mudar(p.n, 'k', e.target.value)} aria-label="Tipo">
                {TIPOS_IMP.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
              {p.k === 'in' ? <span className="mu">—</span> : <SelectCategoria vazio="Escolha" value={p.c} onChange={(v) => mudar(p.n, 'c', v)} aria-label="Categoria" />}
              <b className="v" style={{ color: p.k === 'in' ? 'var(--entrada)' : undefined }}>{R(p.v)}</b>
            </div>
          ))}
        </div>
      </div>
    </Dialogo>
  );
}

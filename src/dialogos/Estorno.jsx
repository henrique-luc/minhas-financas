// Estorno: o dinheiro de uma compra que voltou. Os campos aparecem em Novo lançamento e na
// janela própria, que abre pelo lápis da compra ou do estorno. As contas ficam em src/lib/estornos.js.

import { useState } from 'react';
import { DICA_CONTA, TECLADO_VALOR } from '../config.js';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { OUTRA, anotarEstorno, comprasParaEstorno, formDoEstorno, lerEstorno, previaEstorno } from '../lib/estornos.js';
import { ehVale } from '../lib/vales.js';
import { R, addM, br, hoje, lbl, mesTexto, nomeMes, resolverConta } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { SelectCategoria } from '../ui/comuns.jsx';

const MIN = 0.004;
const campo = (v) => v.toFixed(2).replace('.', ',');
const lista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);

/** "Tênis, 26/11, Nubank (R$ 240,00)" */
const nomeDaCompra = (x) =>
  (x.d || 'Sem nome') + ', ' + br(x.date) + (x.pay ? ', ' + x.pay : '') + (x.n ? ', em ' + x.n + 'x' : '') + ' (' + R(x.total) + (x.voltou > MIN ? ', já voltaram ' + R(x.voltou) : '') + ')';

/** Aonde o dinheiro volta e em que mês conta, com "Mudar". Em "Outra compra" o pagamento já está nos campos. */
function ParaOnde({ r, mudar }) {
  const [mudando, setMudando] = useState(false);
  const cartao = S.cards.find((c) => c.n === r.pay);
  const vale = ehVale(r.pay);
  if (mudando) {
    const meses = [...new Set([-2, -1, 0, 1, 2].map((i) => addM(r.sugerido, i)).concat(r.destino))].sort();
    return (
      <div className="dupla">
        {!r.outra && (
          <label className="fl">
            Voltou para
            <select autoFocus value={r.pay} onChange={(e) => mudar({ para: e.target.value, mes: '' })}>
              {formasPagamento(r.pay).map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        )}
        {!vale && (
          <label className="fl">
            {cartao ? 'Em qual fatura?' : 'Em qual mês?'}
            <select value={r.destino} onChange={(e) => mudar({ mes: e.target.value })}>
              {meses.map((m) => <option key={m} value={m}>{lbl(m)}{m === r.sugerido ? ' (sugerido)' : ''}</option>)}
            </select>
          </label>
        )}
      </div>
    );
  }
  return (
    <p className="mu mes-dest">
      {cartao ? <>Entra na fatura {r.pay} de <b>{lbl(r.destino)}</b>{cartao.vc ? ', que vence dia ' + cartao.vc : ''}.</>
        : vale ? <>Volta para o <b>{r.pay}</b>.</>
        : <>Voltou por <b>{r.pay}</b>, em <b>{lbl(r.destino)}</b>.</>}{' '}
      {!(vale && r.outra) && <button type="button" className="lnk" onClick={() => setMudando(true)}>Mudar</button>}
    </p>
  );
}

/** O que o estorno muda na fatura e na categoria, e a parte de quem dividiu a compra */
function OQueMuda({ f, mudar, r, id }) {
  const cat = r.x ? r.x.c : f.c;
  const p = previaEstorno({ v: r.v, m: r.destino, dt: r.data, pay: r.pay, c: cat, id });
  const onde = p.fatura
    ? p.fatura.depois < -MIN ? <>A fatura fica com <b>{R(-p.fatura.depois)}</b> de crédito.</> : <>A fatura cai de {R(p.fatura.antes)} para <b>{R(p.fatura.depois)}</b>.</>
    : p.vale ? (p.vale.muda ? <>O vale fica com <b>{R(p.vale.fica)}</b>.</> : <>O saldo que você informou em {br(p.vale.desde)} já contava com ele.</>)
    : <>Volta para o seu saldo de {mesTexto(r.destino)}.</>;
  const c = p.cat && p.cat.depois;
  const naCategoria = c !== null && (
    <> Em {cat}, {c < -MIN ? <>{nomeMes(r.destino).toLowerCase()} fica com <b>− {R(-c)}</b>.</> : c > MIN ? <>o gasto cai para <b>{R(c)}</b>.</> : <>o gasto volta a <b>{R(0)}</b>.</>}</>
  );
  const l = r.partes;
  const pagaram = l.filter((q) => q.pagou).map((q) => q.w);
  return (
    <div className="vale-dica">
      {l.length > 0 && (
        <label className="vale-desc">
          <input type="checkbox" className="chk" checked={f.descontar !== false} onChange={(e) => mudar({ descontar: e.target.checked })} />
          <span>
            <b>{l.length === 1 ? 'Descontar ' + R(l[0].v) + ' do que ' + l[0].w + ' te deve' : 'Descontar do que ' + lista(l.map((q) => q.w)) + ' te devem'}</b>
            <small>
              {l.length === 1 ? 'Era a parte de ' + l[0].w : 'As partes: ' + lista(l.map((q) => q.w + ' ' + R(q.v)))} em {r.x.d} ({R(r.x.total)}).{' '}
              {pagaram.length > 0 ? lista(pagaram) + ' já ' + (pagaram.length > 1 ? 'pagaram, então ficam' : 'pagou, então fica') + ' como pago a mais, para você descontar em outro mês.' : 'Se voltar só um pedaço, o desconto também é só um pedaço.'}
            </small>
          </span>
        </label>
      )}
      <p role="status">{onde}{naCategoria}</p>
    </div>
  );
}

/** f = o formulário (formDoEstorno, em estornos.js); mudar({ campo: valor }); id = o estorno que está sendo corrigido */
export function CamposEstorno({ f, mudar, id, focar }) {
  const r = lerEstorno(f, id);
  const [compras] = useState(() => comprasParaEstorno(r.x && r.x.id, id));
  const meses = [...new Set(compras.map((x) => x.date.slice(0, 7)))];
  const escolher = (compra) => {
    const era = r.x ? campo(r.x.resta) : '';
    const x = compras.find((y) => y.id === compra);
    mudar({
      compra, para: '', mes: '', descontar: true,
      ...(!f.v || f.v === era ? { v: x ? campo(x.resta) : '' } : {}),
      ...(x && r.data < x.date ? { dt: hoje() } : {}), // a data que estava na tela é de antes da compra
    });
  };
  return (
    <>
      <label className="fl">
        Qual compra voltou?
        <select autoFocus={focar} value={f.compra || ''} onChange={(e) => escolher(e.target.value)}>
          <option value="" disabled>Escolha a compra</option>
          <option value={OUTRA}>Outra compra, que não está aqui</option>
          {meses.map((m) => (
            <optgroup key={m} label={nomeMes(m) + ' de ' + m.slice(0, 4)}>
              {compras.filter((x) => x.date.slice(0, 7) === m).map((x) => <option key={x.id} value={x.id}>{nomeDaCompra(x)}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {r.outra && (
        <label className="fl">
          Descrição
          <input placeholder="Ex.: cashback" value={f.d} onChange={(e) => mudar({ d: e.target.value })} />
        </label>
      )}
      <div className="dupla">
        <label className="fl">
          Quanto voltou
          <input inputMode={TECLADO_VALOR} placeholder="R$ 0,00" value={f.v} onChange={(e) => mudar({ v: e.target.value })} onBlur={(e) => mudar({ v: resolverConta(e.target.value) })} />
          <small className="mu">{r.outra ? DICA_CONTA : 'Só uma parte? Mude o valor.'}</small>
        </label>
        <label className="fl">
          Quando voltou
          <input type="date" value={f.dt} onChange={(e) => mudar({ dt: e.target.value, mes: '' })} />
        </label>
        {r.outra && (
          <>
            <label className="fl">
              Categoria
              <SelectCategoria vazio="Escolha" value={f.c} onChange={(c) => mudar({ c })} />
            </label>
            <label className="fl">
              Voltou para
              <select value={r.pay} onChange={(e) => mudar({ para: e.target.value, mes: '' })}>
                {formasPagamento(r.pay).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          </>
        )}
      </div>
      {(r.x || r.outra) && r.data && <ParaOnde r={r} mudar={mudar} />}
      {(r.x || r.outra) && r.data && r.v > 0 && (!r.x || r.v <= r.x.resta + MIN) && <OQueMuda f={f} mudar={mudar} r={r} id={id} />}
    </>
  );
}

/** "Estorno anotado em jan/2027. Ana te deve R$ 60,00 a menos." ym = o mês que está na tela */
export function avisoEstorno(f, r, ym) {
  const l = f.descontar === false ? [] : r.partes.filter((q) => !q.pagou);
  return 'Estorno anotado' + (r.destino === ym ? '.' : ' em ' + lbl(r.destino) + '.') + (l.length ? ' ' + lista(l.map((q) => q.w + ' te deve ' + R(q.v) + ' a menos')) + '.' : '');
}

/** Janela própria: compra = id da compra que voltou (pelo lápis dela), ou id = um estorno já anotado. voltar: para onde ir depois. */
export function Estorno({ compra, id, voltar }) {
  const { fechar, toast, ym } = useUI();
  const [f, setF] = useState(() => {
    const e = id && S.tx.find((t) => t.id === id);
    if (e) return formDoEstorno(e);
    const x = comprasParaEstorno(compra).find((y) => y.id === compra);
    return { compra: x ? x.id : '', para: '', v: x ? campo(x.resta) : '', dt: hoje(), mes: '', d: '', c: '', descontar: true };
  });
  const salvar = () => {
    const r = lerEstorno(f, id);
    if (r.erro) return toast(r.erro);
    anotarEstorno(f, r, id);
    commit();
    (voltar || fechar)();
    toast(id ? 'Anotado!' : avisoEstorno(f, r, ym));
  };
  return (
    <Dialogo titulo={id ? 'Editar estorno' : 'Lançar estorno'} botoes={[[id ? 'Salvar' : 'Anotar', salvar]]} aoCancelar={voltar}>
      <div className="novo">
        <CamposEstorno f={f} mudar={(x) => setF((y) => ({ ...y, ...x }))} id={id} />
      </div>
    </Dialogo>
  );
}

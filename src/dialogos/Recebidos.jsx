// O que uma pessoa já pagou: a janela do lápis ("O que Ana pagou?") e o aviso que aparece ao
// dividir um gasto com quem já pagou o mês. As contas ficam em src/lib/recebidos.js.

import { useState } from 'react';
import { commit } from '../lib/store.js';
import { corrigirPagamento, faltaCom, grupoDe, itensDoPagamento, seDividir, valorDosItens } from '../lib/recebidos.js';
import { R, arrumarData, br, ev, mesTexto, sum } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const MIN = 0.004;
const r2 = (v) => Math.round(v * 100) / 100;
const campo = (v) => (v > MIN ? v.toFixed(2).replace('.', ',') : '');

/**
 * O lápis de um pagamento: a pessoa pagou outro valor, em outro dia, ou não pagou algum dos gastos.
 * Marcar e desmarcar um gasto muda o valor; digitar o valor marca os gastos que ele cobre.
 * id '' = repasse de assinatura sem detalhes.
 */
export function QuantoPagou({ chave, id }) {
  const { fechar, toast } = useUI();
  const [g] = useState(() => grupoDe(chave));
  const p = g && g.pgs.find((x) => x.id === id);
  const [v, setV] = useState(p ? campo(p.v) : '');
  const [dia, setDia] = useState(p ? p.dt : '');
  const [marcados, setMarcados] = useState(() => (p ? p.itens.map((q) => q.x.id) : []));
  const [clicou, setClicou] = useState(false); // o valor veio dos gastos marcados, e não digitado
  const [mudouItens, setMudouItens] = useState(false);
  if (!p) return null;
  const valor = r2(ev(v));
  const itens = g.as ? [] : itensDoPagamento(g, id, valor, marcados);
  const pagou = (q) => (clicou ? marcados.includes(q.x.id) : q.pago > MIN);
  const alternar = (q) => {
    const l = itens.filter((o) => pagou(o) !== (o === q));
    setMarcados(l.map((o) => o.x.id));
    setClicou(true);
    setMudouItens(true);
    setV(campo(valorDosItens(g, id, l)));
  };
  const outros = r2(g.pago - p.v);
  const usado = r2(sum(g.descontos.map((d) => d.a))); // o que já foi descontado em outro mês
  const falta = faltaCom(g, id, valor);

  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!(valor > 0)) return toast((itens.length > 1 ? 'Marque o que ' : 'Digite quanto ') + g.w + ' pagou. Se não pagou nada, feche e desmarque o recebido.');
    const dt = dia ? arrumarData(dia) : '';
    if (dia && !dt) return toast('Confira o ano da data.');
    if (!dia && p.dt) return toast('Escolha o dia.');
    corrigirPagamento(g, id, { v: valor, dt, marcados: mudouItens || Math.abs(valor - p.v) > MIN ? marcados : undefined });
    commit();
    fechar();
    toast('Corrigido!');
  };

  return (
    <Dialogo titulo={(itens.length > 1 ? 'O que ' : 'Quanto ') + g.w + ' pagou?'} botoes={[['Salvar', salvar]]}>
      <form className="qt-pagou" onSubmit={salvar}>
        <p>
          {g.as ? 'O repasse de ' + g.nomes[0] + ' em ' + mesTexto(g.m) + ' é de ' : 'A conta de ' + mesTexto(g.m) + ' está em '}<b>{R(g.v)}</b>
          {g.abat > MIN && ', já sem ' + R(g.abat) + ' de abatimento'}.
          {outros > MIN && <> Fora este pagamento, já {outros < 2 ? 'entrou' : 'entraram'} <b>{R(outros)}</b>.</>}
        </p>
        <div className="two">
          <CampoValor
            rotulo="Valor recebido"
            valor={v}
            onChange={(x) => {
              if (x === v) return; // só passou pelo campo
              setV(x);
              setClicou(false);
            }}
            autoFocus
            onFocus={(e) => e.target.select()}
          />
          <Campo rotulo="Dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
        <p role="status">
          {!(valor > 0) ? (itens.length < 2 ? 'Digite um valor, como 216,00.' : itens.some(pagou) ? 'O abatimento já cobre o que está marcado.' : 'Marque pelo menos um gasto.')
            : falta > MIN ? <>Ficam <b>{R(falta)}</b> em aberto.</>
            : falta >= -MIN ? 'Fica tudo pago.'
            : <>São <b>{R(-falta)}</b> a mais que a conta. {usado > MIN && -falta >= usado - MIN ? R(usado) + ' já foram descontados em outro mês.' : 'Depois dá para descontar em outro mês.'}</>}
        </p>
        {valor > 0 && usado > MIN && -falta < usado - MIN && (
          <p className="mu">O desconto de {R(usado)} que você fez em outro mês é desfeito.</p>
        )}
        {itens.length > 1 && (
          <fieldset className="pg-itens">
            <legend>Desmarque o que não foi pago</legend>
            {itens.map((q, i) => (
              <label key={i}>
                <input type="checkbox" className="chk" checked={pagou(q)} onChange={() => alternar(q)} />
                <span>{q.x.d} <small>{br(q.x.date)}</small></span>
                <span className="v">{!clicou && q.pago > MIN && q.pago < q.cheio - MIN ? R(q.pago) + ' de ' + R(q.cheio) : R(q.cheio)}</span>
              </label>
            ))}
          </fieldset>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

/**
 * Dentro da janela de dividir: quem já pagou o mês m não paga a parte nova junto, a não ser que a pessoa diga que sim.
 * partes = [{ w, v }], id = o gasto (vazio = novo), ja = nomes marcados em "Já me pagou esta parte também".
 */
export function AvisoJaPagou({ m, id, partes, ja, onJa }) {
  return partes.map(({ w, v }) => {
    const x = seDividir(w, m, id, v);
    if (!x || x.fica <= MIN) return null;
    const sim = ja.includes(w);
    const quando = x.dt ? (x.n > 1 ? ', o último em ' : ' em ') + br(x.dt) : '';
    const estes = x.fica < v - MIN ? 'Destes ' + R(v) + ', ' + R(x.fica) : 'Estes ' + R(v);
    return (
      <div key={w} className="ja-pagou">
        <Icone n="alerta" />
        <div>
          <p><b>{w} já pagou {x.tudo ? '' : 'uma parte de '}{mesTexto(m)}</b>: {R(x.pago)}{quando}.</p>
          <p role="status">{sim ? 'Com ' + (x.fica < v - MIN ? 'mais ' : 'estes ') + R(x.fica) + ', são ' + R(x.pago + x.fica) + ' recebidos.' : estes + ' ficam em aberto.'}</p>
          <label>
            <input type="checkbox" className="chk" checked={sim} onChange={(e) => onJa(e.target.checked ? ja.concat(w) : ja.filter((n) => n !== w))} />
            Já me pagou esta parte também
          </label>
        </div>
      </div>
    );
  });
}

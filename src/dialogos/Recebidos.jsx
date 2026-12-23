// O que uma pessoa já pagou: a janela do lápis ("Quanto Ana pagou?") e o aviso que aparece ao
// dividir um gasto com quem já pagou o mês. As contas ficam em src/lib/recebidos.js.

import { useState } from 'react';
import { commit } from '../lib/store.js';
import { corrigirPagamento, faltaCom, grupoDe, seDividir } from '../lib/recebidos.js';
import { R, arrumarData, br, ev, mesTexto, sum } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const MIN = 0.004;
const r2 = (v) => Math.round(v * 100) / 100;

/** O lápis de um pagamento: a pessoa pagou outro valor, ou em outro dia. id '' = repasse de assinatura sem detalhes */
export function QuantoPagou({ chave, id }) {
  const { fechar, toast } = useUI();
  const [g] = useState(() => grupoDe(chave));
  const p = g && g.pgs.find((x) => x.id === id);
  const [v, setV] = useState(p ? p.v.toFixed(2).replace('.', ',') : '');
  const [dia, setDia] = useState(p ? p.dt : '');
  if (!p) return null;
  const valor = r2(ev(v));
  const outros = r2(g.pago - p.v);
  const usado = r2(sum(g.descontos.map((d) => d.a))); // o que já foi descontado em outro mês
  const falta = faltaCom(g, id, valor);

  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!(valor > 0)) return toast('Digite quanto ' + g.w + ' pagou. Se não pagou nada, desmarque o recebido.');
    const dt = dia ? arrumarData(dia) : '';
    if (dia && !dt) return toast('Confira o ano da data.');
    if (!dia && p.dt) return toast('Escolha o dia.');
    corrigirPagamento(g, id, { v: valor, dt });
    commit();
    fechar();
    toast('Corrigido!');
  };

  return (
    <Dialogo titulo={'Quanto ' + g.w + ' pagou?'} botoes={[['Salvar', salvar]]}>
      <form className="qt-pagou" onSubmit={salvar}>
        <p>
          {g.as ? 'O repasse de ' + g.nomes[0] + ' em ' + mesTexto(g.m) + ' é de ' : 'A conta de ' + mesTexto(g.m) + ' está em '}<b>{R(g.v)}</b>
          {g.abat > MIN && ', já sem ' + R(g.abat) + ' de abatimento'}.
          {outros > MIN && <> Fora este pagamento, já {outros < 2 ? 'entrou' : 'entraram'} <b>{R(outros)}</b>.</>}
        </p>
        <div className="two">
          <CampoValor rotulo="Valor recebido" valor={v} onChange={setV} autoFocus onFocus={(e) => e.target.select()} />
          <Campo rotulo="Dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
        <p role="status">
          {!(valor > 0) ? 'Digite um valor, como 216,00.'
            : falta > MIN ? <>Ficam <b>{R(falta)}</b> em aberto.</>
            : falta >= -MIN ? 'Fica tudo pago.'
            : <>São <b>{R(-falta)}</b> a mais que a conta. {usado > MIN && -falta >= usado - MIN ? R(usado) + ' já foram descontados em outro mês.' : 'Depois dá para descontar em outro mês.'}</>}
        </p>
        {valor > 0 && usado > MIN && -falta < usado - MIN && (
          <p className="mu">O desconto de {R(usado)} que você fez em outro mês é desfeito.</p>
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

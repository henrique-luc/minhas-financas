// "Gasto que vem": um gasto de uma vez só num mês à frente (IPVA, matrícula, presente).
// Fica como previsto naquele mês até a pessoa anotar que pagou (src/lib/gastosFixos.js).

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { apagarGastoQueVem, gastoFixo, gastoQueVem } from '../lib/gastosFixos.js';
import { addM, ev, mesAtual, nomeMes, resolverConta, valorCampo } from '../lib/util.js';
import { ehVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { SelectCategoria } from '../ui/comuns.jsx';

const nomeAno = (m) => nomeMes(m) + ' de ' + m.slice(0, 4);

/** id: muda um que já existe. mes: o mês que já vem escolhido. */
export function GastoQueVem({ id, mes }) {
  const { fechar, toast } = useUI();
  const e = id && gastoFixo(id);
  const pays = formasPagamento(e ? e.pay : undefined);
  if (e && e.pay && !pays.includes(e.pay)) pays.push(e.pay);
  const [d, setD] = useState(e ? e.d : '');
  const [v, setV] = useState(e ? valorCampo(e.v) : '');
  const [m, setM] = useState(e ? e.ini : mes || addM(mesAtual(), 1));
  const [pay, setPay] = useState(e ? e.pay : pays.includes(S.defCard) ? S.defCard : pays[0] || '');
  const [c, setC] = useState(e ? e.c || '' : '');
  const [dia, setDia] = useState(e && e.dd ? e.dia : '');
  // No cartão e no vale o dinheiro não sai da conta no dia: a data não faz diferença.
  const comDia = !S.cards.some((x) => x.n === pay) && !ehVale(pay);
  const [ano, mes0] = m.split('-').map(Number);
  const dias = new Date(ano, mes0, 0).getDate();
  const meses = Array.from({ length: 13 }, (_, i) => addM(mesAtual(), i));
  if (!meses.includes(m)) meses.unshift(m);

  const salvar = (ev0) => {
    if (ev0 && ev0.preventDefault) ev0.preventDefault();
    const valor = ev(v);
    if (!d.trim() || !(valor > 0)) return toast('Preencha o que é e um valor maior que zero.');
    gastoQueVem({ id, d: d.trim(), v: valor, m, pay, c, dia: comDia && Math.min(+dia, dias) });
    commit();
    fechar();
    toast('Anotado! ' + d.trim() + ' fica como previsto em ' + nomeMes(m).toLowerCase() + (comDia && dia ? ', no dia ' + dia : '') + '.');
  };
  const apagar = () => {
    apagarGastoQueVem(id);
    commit();
    fechar();
    toast(e.d + ' saiu da previsão.');
  };
  return (
    <Dialogo titulo={e ? 'Mudar gasto que vem' : 'Gasto que vem'} botoes={[[e ? 'Salvar' : 'Anotar', salvar]]} extra={e ? ['Apagar', apagar] : undefined}>
      <form className="novo" onSubmit={salvar}>
        <div className="dupla">
          <label className="fl">
            O que é
            <input autoFocus placeholder="Ex.: IPVA, matrícula" value={d} onChange={(x) => setD(x.target.value)} />
          </label>
          <label className="fl">
            Quanto
            <input inputMode="text" placeholder="R$ 0,00" value={v} onChange={(x) => setV(x.target.value)} onBlur={(x) => setV(resolverConta(x.target.value))} />
          </label>
          <label className="fl">
            Quando
            <select value={m} onChange={(x) => setM(x.target.value)}>
              {meses.map((x) => <option key={x} value={x}>{nomeAno(x)}</option>)}
            </select>
          </label>
          <label className="fl">
            Pagamento
            <select value={pay} onChange={(x) => setPay(x.target.value)}>
              {pays.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        <div className="dupla">
          {comDia && (
            <label className="fl">
              Dia (opcional)
              <select value={Math.min(+dia || 0, dias) || ''} onChange={(x) => setDia(x.target.value)}>
                <option value="">Ainda não sei</option>
                {Array.from({ length: dias }, (_, i) => <option key={i} value={i + 1}>Dia {i + 1}</option>)}
              </select>
            </label>
          )}
          <label className="fl">
            Categoria
            <SelectCategoria value={c} onChange={setC} />
          </label>
        </div>
        <p className="mu">
          Fica como <b>previsto</b> em {nomeMes(m).toLowerCase()}, {ehVale(pay) ? 'no Mês. Pago com o vale, não muda a sobra nem entra em Próximos meses.' : 'em Próximos meses e no Mês. Só entra no saldo quando você anotar que pagou.'}
          {S.cards.some((x) => x.n === pay) && ' No cartão, escolha o mês em que a fatura vence.'}
        </p>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

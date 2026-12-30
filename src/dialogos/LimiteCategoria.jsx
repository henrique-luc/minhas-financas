// Janela do limite de gasto de uma categoria (contas em src/lib/limites.js).

import { useState } from 'react';
import { TECLADO_VALOR } from '../config.js';
import { commit } from '../lib/store.js';
import { definirLimite, limiteDe, mediaCategoria } from '../lib/limites.js';
import { R, R0, ev, mesAtual, resolverConta, valorCampo } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';

export function LimiteCategoria({ c }) {
  const { fechar, toast } = useUI();
  const atual = limiteDe(c, mesAtual());
  const [v, setV] = useState(valorCampo(atual));
  const [media] = useState(() => mediaCategoria(c));
  const guardar = (valor) => {
    definirLimite(c, valor);
    commit();
    fechar();
    toast(valor ? 'Limite de ' + c + ': ' + R(valor) + ' por mês.' : c + ' ficou sem limite.');
  };
  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!v.trim()) return atual ? guardar(0) : fechar();
    const valor = ev(v);
    if (!(valor > 0)) return toast('Informe um valor maior que zero.');
    guardar(valor);
  };
  return (
    <Dialogo titulo={'Limite de ' + c} botoes={[['Salvar', salvar]]} extra={atual ? ['Tirar limite', () => guardar(0)] : undefined}>
      <form onSubmit={salvar}>
        <label className="fl">
          Quanto por mês
          <input autoFocus inputMode={TECLADO_VALOR} placeholder="R$ 0,00" value={v} onChange={(e) => setV(e.target.value)} onBlur={(e) => setV(resolverConta(e.target.value))} />
        </label>
        <p className="mu">
          {media && media.v < 0.5 && <>Você não gastou nada nela {media.n > 1 ? 'nos últimos ' + media.n + ' meses' : 'no último mês'}. </>}
          {media && media.v >= 0.5 && <>{media.n > 1 ? 'Nos últimos ' + media.n + ' meses' : 'No último mês'} você gastou <b>{R0(media.v)}</b>{media.n > 1 ? ' por mês, em média' : ''}. </>}
          Conta só a sua parte dos gastos divididos. O app avisa quando chegar em 80% e quando passar.
        </p>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

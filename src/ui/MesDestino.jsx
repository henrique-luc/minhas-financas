// Linha "Entra na fatura de jan/2027 · Mudar", no Novo lançamento e no Editar.

import { useState } from 'react';
import { S } from '../lib/store.js';
import { addM, lbl } from '../lib/util.js';

export function MesDestino({ gasto, pay, sugerido, valor, antes, onChange }) {
  const [mudando, setMudando] = useState(false);
  const cartao = gasto && S.cards.find((c) => c.n === pay);
  const oQue = cartao ? 'Entra na fatura ' + pay + ' de ' : 'Entra em ';
  if (mudando) {
    const meses = [...new Set([-2, -1, 0, 1, 2].map((i) => addM(sugerido, i)).concat(valor, antes || []))].sort();
    return (
      <label className="fl">
        {cartao ? 'Fatura ' + pay + ' de qual mês?' : 'Entra em qual mês?'}
        <select autoFocus value={valor} onChange={(e) => onChange(e.target.value)}>
          {meses.map((m) => <option key={m} value={m}>{lbl(m)}{m === sugerido ? ' (sugerido)' : ''}</option>)}
        </select>
      </label>
    );
  }
  return (
    <p className="mu mes-dest">
      {oQue}<b>{lbl(valor)}</b>
      {antes && antes !== valor ? ' (estava em ' + lbl(antes) + ')' : ''}
      {cartao && cartao.vc ? ', que vence dia ' + cartao.vc : ''}.{' '}
      <button type="button" className="lnk" onClick={() => setMudando(true)}>Mudar</button>
    </p>
  );
}

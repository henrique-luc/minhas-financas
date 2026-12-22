// Cobrar uma pessoa: tudo o que ela deve (gastos divididos e assinaturas) num total só.
// A mesma janela abre no Mês, em Assinaturas e em Ajustes. Copiar não marca nada como recebido.

import { useState } from 'react';
import { S } from '../lib/store.js';
import { aReceber, mensagemCobrar } from '../lib/calc.js';
import { R, lbl, mesAtual, sum } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { copiarTexto } from '../ui/comuns.jsx';

export function CobrarPessoa({ w }) {
  const { toast } = useUI();
  const [l] = useState(() => aReceber()[w]?.it || []);
  const [fora, setFora] = useState(() => new Set());
  const [texto, setTexto] = useState(() => mensagemCobrar(w, l));
  const escolhidos = l.filter((x) => !fora.has(x.id));
  const cur = mesAtual();
  const alternar = (id) => {
    const n = new Set(fora);
    if (!n.delete(id)) n.add(id);
    setFora(n);
    setTexto(mensagemCobrar(w, l.filter((x) => !n.has(x.id))));
  };
  const copiar = async () => {
    if (!escolhidos.length) return toast('Marque pelo menos um item.');
    toast((await copiarTexto(texto)) ? 'Mensagem copiada.' : 'Selecione o texto e copie.');
  };
  return (
    <Dialogo titulo={'Cobrar ' + w} botoes={[['Copiar mensagem', copiar]]} cancelar="Fechar">
      <div className="qr-lista">
        {l.map((x) => (
          <label key={x.id} className="qr-l">
            <input type="checkbox" className="chk" checked={!fora.has(x.id)} onChange={() => alternar(x.id)} />
            <span>
              <b>{x.n}</b>
              <small className="mu">
                {lbl(x.m)}{x.par ? ' · parcela ' + x.par : ''}{x.as ? ' · assinatura' : ''}
                {x.m < cur && <> · <span className="atraso">atrasado</span></>}
                {x.abat > 0.004 && ' · já sem ' + R(x.abat) + ' de abatimento'}
              </small>
            </span>
            <span className="v">{R(x.v)}</span>
          </label>
        ))}
      </div>
      <p className="cob-tot"><b>Total</b><b className="v">{R(sum(escolhidos))}</b></p>
      <label className="fl">
        Mensagem (dá para editar)
        <textarea rows={Math.min(10, texto.split('\n').length + 1)} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {!(S.me && S.me.pix) && <p className="mu">Cadastre sua chave Pix em Ajustes para ela entrar na mensagem.</p>}
    </Dialogo>
  );
}

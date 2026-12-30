// Cobrar uma pessoa: tudo o que ela deve (gastos divididos e assinaturas) num total só.
// A mesma janela abre no Mês, em Assinaturas e em Ajustes. Sai como imagem (a comanda, em
// src/lib/comandaCobranca.js) ou como mensagem. Copiar não marca nada como recebido.

import { useEffect, useRef, useState } from 'react';
import { CELULAR } from '../config.js';
import { S } from '../lib/store.js';
import { baixarArquivo } from '../lib/ajustes.js';
import { aReceber, mensagemCobrar } from '../lib/calc.js';
import { dadosDaComanda, desenharComanda, emPng, letrasProntas, nomeDoArquivo } from '../lib/comandaCobranca.js';
import { R, lbl, mesAtual, sum } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { copiarTexto } from '../ui/comuns.jsx';

// Lembra a última escolha enquanto o programa está aberto, para cobrar várias pessoas seguidas.
const ultimo = { modo: 'imagem', recado: 'Valeu!' };

async function copiarImagem(canvas) {
  const png = await emPng(canvas);
  if (window.coffree && window.coffree.copiarImagem) return window.coffree.copiarImagem(new Uint8Array(await png.arrayBuffer()));
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  return true;
}

async function salvarImagem(canvas, nome) {
  const png = await emPng(canvas);
  if (window.coffree && window.coffree.salvarImagem) return window.coffree.salvarImagem(nome, new Uint8Array(await png.arrayBuffer()));
  baixarArquivo(nome, png, 'image/png');
  return true;
}

export function CobrarPessoa({ w }) {
  const { toast } = useUI();
  const [l] = useState(() => aReceber()[w]?.it || []);
  const [fora, setFora] = useState(() => new Set());
  const [texto, setTexto] = useState(() => mensagemCobrar(w, l));
  const [modo, setModo] = useState(ultimo.modo);
  const [recado, setRecado] = useState(ultimo.recado);
  const papel = useRef(null);
  const escolhidos = l.filter((x) => !fora.has(x.id));
  const cur = mesAtual();
  const pix = (S.me && S.me.pix) || '';
  const imagem = modo === 'imagem';
  const alternar = (id) => {
    const n = new Set(fora);
    if (!n.delete(id)) n.add(id);
    setFora(n);
    setTexto(mensagemCobrar(w, l.filter((x) => !n.has(x.id))));
  };
  const mudarModo = (m) => {
    ultimo.modo = m;
    setModo(m);
  };
  const mudarRecado = (t) => {
    ultimo.recado = t;
    setRecado(t);
  };

  useEffect(() => {
    if (!imagem) return undefined;
    let vivo = true;
    letrasProntas().then(() => vivo && papel.current && desenharComanda(papel.current, dadosDaComanda(w, l.filter((x) => !fora.has(x.id)), recado)));
    return () => {
      vivo = false;
    };
  }, [imagem, w, l, fora, recado]);

  const comItens = (f) => () => (escolhidos.length ? f() : toast('Marque pelo menos um item.'));
  const copiarMensagem = comItens(async () => toast((await copiarTexto(texto)) ? 'Mensagem copiada.' : 'Selecione o texto e copie.'));
  const copiar = comItens(async () => {
    const ok = await copiarImagem(papel.current).catch(() => false);
    toast(ok ? 'Imagem copiada. Cole na conversa com Ctrl+V.' : 'Não consegui copiar. Use Salvar imagem.');
  });
  const salvar = comItens(async () => {
    try {
      if (await salvarImagem(papel.current, nomeDoArquivo(w))) toast('Imagem salva.');
    } catch {
      toast('Não consegui salvar a imagem.');
    }
  });
  // No celular a cobrança vai direto para a conversa, pela janela de compartilhar
  const mandar = comItens(async () => {
    const deu = imagem ? await window.coffree.mandarImagem(nomeDoArquivo(w), new Uint8Array(await (await emPng(papel.current)).arrayBuffer()), 'Cobrar ' + w) : await window.coffree.mandarTexto(texto, 'Cobrar ' + w);
    if (!deu) toast('Não consegui abrir as opções para mandar.');
  });
  const copiarPix = async () => toast((await copiarTexto(pix)) ? 'Chave Pix copiada. Mande logo depois da imagem.' : 'Sua chave: ' + pix);

  const doPix = pix ? [['Copiar chave Pix', copiarPix]] : [];
  const botoes = CELULAR ? [[imagem ? 'Mandar imagem' : 'Mandar mensagem', mandar], ...(imagem ? doPix : [['Copiar mensagem', copiarMensagem]])] : imagem ? [['Copiar imagem', copiar], ['Salvar imagem', salvar], ...doPix] : [['Copiar mensagem', copiarMensagem]];
  return (
    <Dialogo titulo={'Cobrar ' + w} semEnter botoes={botoes} cancelar="Fechar">
      <div className="cobrar">
        <div>
          <div className="qr-lista">
            {l.map((x) => (
              <label key={x.id} className="qr-l">
                <input type="checkbox" className="chk" checked={!fora.has(x.id)} onChange={() => alternar(x.id)} />
                <span>
                  <b>{x.n}</b>
                  <small className="mu">
                    {lbl(x.m)}{x.par ? ' · parcela ' + x.par : ''}{x.as ? ' · assinatura' : ''}
                    {x.m < cur && <> · <span className="atraso">atrasado</span></>}
                    {x.pago > 0.004 && ' · já pagou ' + R(x.pago)}
                    {x.abat > 0.004 && ' · já sem ' + R(x.abat) + ' de abatimento'}
                  </small>
                </span>
                <span className="v">{R(x.v)}</span>
              </label>
            ))}
          </div>
          <p className="cob-tot"><b>Total</b><b className="v">{R(sum(escolhidos))}</b></p>
          {imagem && (
            <label className="fl">
              Recado no fim (opcional)
              <input maxLength={80} value={recado} onChange={(e) => mudarRecado(e.target.value)} />
            </label>
          )}
          {!pix && <p className="mu">Cadastre sua chave Pix em Ajustes{CELULAR ? ', no computador,' : ''} para ela entrar na {imagem ? 'imagem' : 'mensagem'}.</p>}
        </div>
        <div>
          <div className="segc q2" role="group" aria-label="Como cobrar">
            {[['imagem', 'Imagem'], ['mensagem', 'Mensagem']].map(([k, rotulo]) => (
              <button key={k} type="button" className={modo === k ? 'on' : ''} aria-pressed={modo === k} onClick={() => mudarModo(k)}>{rotulo}</button>
            ))}
          </div>
          {imagem ? (
            <canvas ref={papel} className="cobrar-im" role="img" aria-label={'Comanda de ' + w + ', total ' + R(sum(escolhidos))} />
          ) : (
            <label className="fl">
              Mensagem (dá para editar)
              <textarea rows={Math.max(6, Math.min(14, texto.split('\n').length + 2))} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </label>
          )}
        </div>
      </div>
    </Dialogo>
  );
}

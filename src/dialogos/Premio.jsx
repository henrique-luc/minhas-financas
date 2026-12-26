// Janelas do prêmio do cartão fidelidade: escolher (ou trocar) e usar. Contas em src/lib/premio.js.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { mesDaCompra } from '../lib/faturas.js';
import { cartaoDoAno } from '../lib/fidelidade.js';
import { noMeio, opcoesDeCarimbos, premioDe, salvarPremio, tirarPremio, usarPremio } from '../lib/premio.js';
import { arrumarData, ev, hoje, mesAtual, mesTexto, valorCampo } from '../lib/util.js';
import { ehVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor, SelectCategoria } from '../ui/comuns.jsx';

/** y: o ano do cartão. voltar: reabre a comanda do ano de onde a janela saiu */
export function EscolherPremio({ y, voltar }) {
  const { fechar, toast } = useUI();
  const p = premioDe(y);
  const [n, setN] = useState(p ? p.n : '');
  const [v, setV] = useState(p && p.v ? valorCampo(p.v) : '');
  const [o] = useState(() => opcoesDeCarimbos(y, p && p.q));
  const [q, setQ] = useState(o.sugerido);
  const [antes] = useState(() => cartaoDoAno(String(+y - 1)).carimbos);
  const sair = voltar || fechar;
  const salvar = () => {
    if (!n.trim()) return toast('Escreva o que você ganha.');
    const valor = v.trim() ? ev(v) : 0;
    if (v.trim() && !(valor > 0)) return toast('Confira quanto pode custar.');
    salvarPremio(y, { n: n.trim(), q, v: valor });
    commit();
    sair();
    toast('Combinado! ' + q + (q === 1 ? ' carimbo' : ' carimbos') + ' em ' + y + ' valem ' + noMeio(n.trim()) + '.');
  };
  const tirar = () => {
    tirarPremio(y);
    commit();
    sair();
    toast('O cartão de ' + y + ' ficou sem prêmio.');
  };
  return (
    <Dialogo titulo={'Prêmio do cartão de ' + y} botoes={[['Salvar', salvar]]} aoCancelar={sair} extra={p ? ['Tirar o prêmio', tirar] : undefined}>
      <Campo rotulo="O que você ganha" autoFocus placeholder="Ex.: Um jantar no japonês" maxLength={60} value={n} onChange={(e) => setN(e.target.value)} />
      <div className="fl">
        Com quantos carimbos
        <div className={'segc q' + o.opcoes.length} role="group" aria-label="Com quantos carimbos">
          {o.opcoes.map((k) => <button key={k} type="button" className={q === k ? 'on' : ''} aria-pressed={q === k} onClick={() => setQ(k)}>{k}</button>)}
        </div>
        <small className="mu">Cada mês no azul vale um.{o.max < 12 ? ' Em ' + y + ' ainda dá para chegar a ' + o.max + '.' : antes ? ' Em ' + (+y - 1) + ' você fez ' + antes + '.' : ''}</small>
      </div>
      <CampoValor rotulo="Quanto pode custar (opcional)" valor={v} onChange={setV} ajuda="Só um lembrete. Não sai do saldo até você usar." />
    </Dialogo>
  );
}

export function UsarPremio({ y }) {
  const { fechar, toast } = useUI();
  const p = premioDe(y);
  const pays = formasPagamento().filter((x) => !ehVale(x)); // o vale tem as contas dele: esse gasto se anota no Mês
  const [dt, setDt] = useState(hoje);
  const [v, setV] = useState(p && p.v ? valorCampo(p.v) : '');
  const [anotar, setAnotar] = useState(true);
  const [c, setC] = useState(S.cats.includes('Lazer') ? 'Lazer' : '');
  const [pay, setPay] = useState(pays.includes(S.defCard) ? S.defCard : pays[0] || '');
  const [mudando, setMudando] = useState(!S.cats.includes('Lazer'));
  if (!p) return null;
  const data = arrumarData(dt);
  const cartao = S.cards.some((k) => k.n === pay);
  const m = data ? mesDaCompra(pay, data) : mesAtual();
  const usar = () => {
    const valor = v.trim() ? ev(v) : 0;
    if (!data) return toast('Confira a data.');
    if (anotar && !(valor > 0)) return toast('Informe quanto custou, ou desmarque “Anotar o gasto”.');
    if (v.trim() && !(valor > 0)) return toast('Confira quanto custou.');
    const foi = usarPremio(y, { dt: data, v: valor, gasto: anotar ? { c, pay } : null });
    commit();
    fechar();
    toast('Aproveite! ' + (foi ? 'O gasto entrou em ' + mesTexto(foi) + '.' : 'O prêmio está marcado como usado.'));
  };
  return (
    <Dialogo titulo="Usar o prêmio" botoes={[['Usar', usar]]}>
      <div className="novo">
        <p><b>{p.n}.</b> Aproveite: você fechou {p.q === 1 ? '1 mês' : p.q + ' meses'} no azul.</p>
        <div className="dupla">
          <Campo rotulo="Quando" type="date" max={hoje()} value={dt} onChange={(e) => setDt(e.target.value)} />
          <CampoValor rotulo={anotar ? 'Quanto custou' : 'Quanto custou (opcional)'} valor={v} onChange={setV} autoFocus />
        </div>
        <label className="vale-desc prm-anota">
          <input type="checkbox" className="chk" checked={anotar} onChange={(e) => setAnotar(e.target.checked)} />
          <span>
            <b>Anotar o gasto no Mês</b>
            {anotar && !mudando && <small className="mu">Entra em {c}, {cartao ? 'na fatura ' + pay + ' de ' + mesTexto(m) : 'por ' + pay}. <button type="button" className="lnk" onClick={() => setMudando(true)}>Mudar</button></small>}
            {!anotar && <small className="mu">Só marca o prêmio como usado.</small>}
          </span>
        </label>
        {anotar && mudando && (
          <div className="dupla">
            <label className="fl">
              Categoria
              <SelectCategoria value={c} onChange={setC} />
            </label>
            <label className="fl">
              Pagamento
              <select value={pay} onChange={(e) => setPay(e.target.value)}>{pays.map((x) => <option key={x}>{x}</option>)}</select>
              {cartao && <small className="mu">Na fatura de {mesTexto(m)}.</small>}
            </label>
          </div>
        )}
      </div>
    </Dialogo>
  );
}

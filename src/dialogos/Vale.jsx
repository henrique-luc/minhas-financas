// Janelas do vale usadas em mais de um lugar: a dica embaixo da forma de pagamento, a compra
// que passa do saldo e "Corrigir saldo". As contas ficam em src/lib/vales.js.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { mesDaCompra } from '../lib/faturas.js';
import { R, br, ev, lbl, valorCampo } from '../lib/util.js';
import { acertarSaldo, acharVale, anotarEsquecida, categoriaDoVale, compraNoVale, ehVale, saldoDoVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { CampoValor, Chip, Opcoes } from '../ui/comuns.jsx';

const r2 = (v) => Math.round(v * 100) / 100;
const MIN = 0.004;

/** Quanto a compra passa do que o vale cobre no dia dela (0 = cabe, ou não mexe no saldo) */
export function faltaNoVale(pay, data, valor, desconta) {
  const vale = acharVale(pay);
  const x = vale && compraNoVale(vale, data, { desconta });
  return x && x.muda ? Math.max(0, r2(valor - x.cabe)) : 0;
}

/** "Anotado! R$ 412,00 no Vale alimentação e R$ 68,00 no Nubank, na fatura de jan/2027." */
export function avisoPartes(partes, data) {
  const u = partes[partes.length - 1];
  const fatura = S.cards.some((c) => c.n === u.pay) && mesDaCompra(u.pay, data);
  return 'Anotado! ' + partes.map((p) => R(p.v) + ' no ' + p.pay).join(' e ') + (fatura ? ', na fatura de ' + lbl(fatura) : '') + '.';
}

/**
 * Embaixo do pagamento: quanto o vale tem e com quanto fica. t = o lançamento que está sendo editado.
 * Compra de antes do saldo informado: a pessoa diz se ela desconta dele (desconta, onDesconta).
 */
export function DicaVale({ pay, data, valor, t, desconta, onDesconta }) {
  const vale = acharVale(pay);
  if (!vale || !data) return null;
  const x = compraNoVale(vale, data, { t, desconta });
  const v = valor > 0 ? valor : 0;
  const passa = r2(v - x.cabe);
  let texto;
  if (x.zerou) texto = <>Esta compra é de antes de <b>{br(x.desde)}</b>, quando o saldo zerou. Ele não muda.</>;
  else if (!x.muda) texto = <>O saldo que você informou em <b>{br(x.desde)}</b> já contava com esta compra. Ele não muda.</>;
  else if (t) texto = passa > MIN ? <>Esta compra passa <b>{R(passa)}</b> do que o vale tem.</> : <>Com esta compra, {x.quando === 'depois' ? 'em ' + br(data) + ' ' : ''}o vale fica com <b>{R(x.tem - v)}</b>.</>;
  else {
    const curto = passa > MIN && x.cabe < x.tem - MIN; // compra de um dia em que havia menos que hoje
    texto = (
      <>
        {curto ? <>Em {br(data)} o vale só tinha <b>{R(x.cabe)}</b>.</> : x.quando === 'depois' ? <>Em {br(data)} o vale deve ter <b>{R(x.tem)}</b>.</> : x.tem > MIN ? <>Tem <b>{R(x.tem)}</b> no vale.</> : <>O vale está sem saldo.</>}
        {passa > MIN ? <> Faltam <b>{R(passa)}</b> para esta compra.</> : v > 0 && (x.tem - v > MIN ? <> Depois desta compra, ficam <b>{R(x.tem - v)}</b>.</> : ' Esta compra usa tudo.')}
      </>
    );
  }
  if (!x.antes) return <p className="vale-dica" role="status">{texto}</p>;
  return (
    <div className="vale-dica">
      <label className="vale-desc">
        <input type="checkbox" className="chk" checked={x.muda} onChange={(e) => onDesconta(e.target.checked)} />
        <span><b>Descontar do vale</b><small>É de antes de {br(x.desde)}, quando você informou o saldo.</small></span>
      </label>
      <p role="status">{texto}</p>
    </div>
  );
}

/**
 * A compra passa do que o vale tem: uma parte sai dele e o resto, de outra forma de pagamento.
 * t = o lançamento inteiro (pay = o vale). anotar(partes) grava e fecha; voltar() reabre a janela de antes.
 */
export function ValeNaoCobre({ t, anotar, voltar }) {
  const { abrir } = useUI();
  const vale = acharVale(t.pay);
  const pays = formasPagamento().filter((n) => !ehVale(n));
  const [outra, setOutra] = useState('Pix');
  const { tem, cabe, quando, antes, desde } = compraNoVale(vale, t.date, { desconta: t.vd === undefined ? undefined : !!t.vd });
  const resto = r2(t.v - cabe);
  const tudo = cabe <= MIN;
  // Um gasto que se repete e foi pago inteiro no cartão fica no mês em que estava previsto
  const fatura = S.cards.some((c) => c.n === outra) && !(tudo && t.ef) ? mesDaCompra(outra, t.date) : '';
  const quanto = <b>{R(cabe)}</b>;
  return (
    <Dialogo
      titulo={tudo ? 'O vale está sem saldo' : 'O vale não cobre tudo'}
      botoes={[['Anotar assim', () => anotar([{ pay: vale.n, v: cabe }, { pay: outra, v: resto }].filter((p) => p.v > MIN))]]}
      cancelar="Voltar"
      aoCancelar={voltar}
    >
      <p className="vale-p">
        A compra deu <b>{R(t.v)}</b>, e {quando === 'depois' ? <>em {br(t.date)} o vale deve ter {quanto}</> : cabe < tem - MIN ? <>em {br(antes ? desde : t.date)} o vale só tinha {quanto}</> : tudo ? 'o vale não tem saldo' : <>o vale tem {quanto}</>}.
      </p>
      {!tudo && <div className="vale-parte"><Chip n={vale.n} /><b>{R(cabe)}</b></div>}
      <div className="vale-parte">
        <label className="fl">
          {tudo ? 'A compra foi paga com' : 'O resto foi pago com'}
          <select value={outra} onChange={(e) => setOutra(e.target.value)}>
            {pays.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <b>{R(resto)}</b>
      </div>
      <p className="mu">
        {tudo ? <>Os {R(resto)} saem do seu dinheiro.</> : <>Ficam dois lançamentos no Mês, com o mesmo nome e a mesma data. Só os {R(resto)} saem do seu dinheiro.</>}
        {fatura && ' No cartão, entram na fatura de ' + lbl(fatura) + '.'}
      </p>
      <p className="mu">
        O saldo do vale está errado? <button type="button" className="lnk" onClick={() => abrir(<CorrigirVale id={vale.id} voltar={voltar} />)}>Corrigir saldo</button>
      </p>
    </Dialogo>
  );
}

/** O valor do Coffree não bate com o do vale. soAcertar: sem oferecer "Anotar como gasto" (vale que estava arquivado). */
export function CorrigirVale({ id, voltar, soAcertar }) {
  const { fechar, toast } = useUI();
  const vale = S.vales.find((x) => x.id === id);
  const [app] = useState(() => saldoDoVale(vale));
  const [v, setV] = useState(valorCampo(Math.max(0, app)) || '0');
  const [como, setComo] = useState('gasto');
  const valor = ev(v);
  const ok = valor >= 0;
  const dif = ok ? r2(valor - app) : 0;
  const pergunta = dif < 0 && !soAcertar;
  const cat = categoriaDoVale(vale);
  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!ok) return toast('Digite o valor que aparece no aplicativo do vale.');
    const gasto = pergunta && como === 'gasto';
    if (gasto) anotarEsquecida(vale, -dif);
    else if (dif || soAcertar) acertarSaldo(vale, valor);
    commit();
    (voltar || fechar)();
    if (dif || soAcertar) toast((gasto ? 'Anotado nos Gastos como “Compra não anotada”. ' : 'Pronto! ') + 'O vale tem ' + R(valor) + '.');
  };
  return (
    <Dialogo titulo="Corrigir saldo" botoes={[['Corrigir', salvar]]} aoCancelar={voltar}>
      <form className="novo" onSubmit={salvar}>
        <CampoValor rotulo="Quanto aparece no aplicativo do vale?" valor={v} onChange={setV} autoFocus onFocus={(e) => e.target.select()} />
        <p className="vale-p" role="status">
          {!ok ? 'Digite um valor, como 398,00.' : !dif ? <>É o mesmo valor do Coffree: <b>{R(app)}</b>.</> : <>No Coffree tem {R(app)}. A diferença é de <b>{R(Math.abs(dif))}</b>.</>}
        </p>
        {pergunta && (
          <Opcoes
            rotulo="O que fazer com a diferença?"
            nome="dif"
            valor={como}
            onChange={setComo}
            itens={[
              ['gasto', 'Anotar como gasto', 'Esqueci de anotar uma compra. Entra ' + (cat ? 'em ' + cat : 'sem categoria') + '.'],
              ['acertar', 'Só acertar o saldo', 'Não mexe nos gastos do mês.'],
            ]}
          />
        )}
        {dif > 0 && !soAcertar && <p className="mu">O vale tem mais do que o Coffree calculou. O saldo é acertado, e os gastos do mês não mudam.</p>}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

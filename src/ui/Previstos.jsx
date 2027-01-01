// O que se repete e ainda não foi confirmado no mês: entradas fixas ("prevista",
// nas Entradas) e gastos fixos ("previsto", nos Gastos). Nada disso entra no saldo.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento, ovs, pc } from '../lib/calc.js';
import { R, addM, arrumarData, br, ev, hoje, lbl, mesAtual, resolverConta, valorCampo } from '../lib/util.js';
import { confirmarPrevista, entradaFixa } from '../lib/entradasFixas.js';
import { candidatosARepetir, divisaoPara, gastoFixo, mesDoPrevisto, pagarPrevisto, previstoPago, repetirEscolhidos } from '../lib/gastosFixos.js';
import { ehVale, vdDaCompra } from '../lib/vales.js';
import { GastoQueVem } from '../dialogos/GastoQueVem.jsx';
import { FormLembrete } from '../dialogos/Lembrete.jsx';
import { DicaVale, ValeNaoCobre, avisoPartes, faltaNoVale } from '../dialogos/Vale.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import { Chip, SelectCategoria } from './comuns.jsx';
import Icone from './Icone.jsx';
import { IconeCategoria } from './IconeCategoria.jsx';

/** Entrada fixa ainda não confirmada neste mês. icone: na busca, onde as outras linhas têm um */
export function LinhaPrevista({ p, icone }) {
  const { abrir, toast } = useUI();
  const confirmar = () => {
    confirmarPrevista(p);
    commit();
    toast(p.d + ' confirmado nas Entradas. Se o valor veio diferente, ajuste no lápis.');
  };
  return (
    <div className={'row t2 prev' + (icone ? ' ci' : '')}>
      {icone && <IconeCategoria n="entrada" />}
      <span className="n">
        <b>{p.d}<span className="tag">prevista</span></b>
        <small>todo dia {p.dia} · não entra no saldo até chegar</small>
      </span>
      <div className="mt"><span className="dt">{br(p.date)}</span></div>
      <span className="v mu">{R(p.v)}</span>
      <span className="ac" />
      <span className="prev-acoes rod">
        <button type="button" className="btn sm" onClick={confirmar}><Icone n="ok" tam={16} /> Chegou</button>
        <button type="button" className="btn sm" onClick={() => abrir(<Pular p={p} m={p.date.slice(0, 7)} fixo={entradaFixa(p.id)} />)}><Icone n="pular" tam={16} /> Pular</button>
      </span>
    </div>
  );
}

/** Gasto fixo (ou lembrete com valor) ainda não anotado neste mês */
export function LinhaGastoPrevisto({ p }) {
  const { abrir } = useUI();
  const outros = ovs(p);
  return (
    <div className="row t3 ci prev" style={p.pay ? { '--c': pc(p.pay) } : undefined}>
      {p.lem ? <span className="bic"><Icone n="sino" /></span> : <IconeCategoria c={p.c} />}
      <span className="n">
        <b>{p.d}<span className="tag">{p.lem ? 'lembrete' : 'previsto'}</span></b>
        <small>
          {p.lem ? 'dia ' + p.dia : p.so ? 'só neste mês' : 'todo dia ' + p.dia} · {ehVale(p.pay) ? 'sai do vale quando você anotar' : 'não entra no saldo até você anotar'}
          {outros > 0.004 && ' · com ' + p.os.map((o) => o.w).join(', ') + ' (sua parte ' + R(p.v - outros) + ')'}
        </small>
      </span>
      <div className="mt">
        <span className="dt">{p.sd ? '—' : br(p.date)}</span>
        <span className="ct">{p.c}</span>
        <span className="pg"><Chip n={p.pay} /></span>
      </div>
      <span className="v mu">{R(p.v)}</span>
      <span className="ac" />
      <span className="prev-acoes rod">
        <button type="button" className="btn sm" onClick={() => abrir(<PagarPrevisto p={p} />)}><Icone n="ok" tam={16} /> Paguei</button>
        {p.so || p.lem ? (
          <button type="button" className="btn sm" onClick={() => abrir(p.lem ? <FormLembrete {...p.lem} /> : <GastoQueVem id={p.id} />)}><Icone n="editar" tam={16} /> Mudar</button>
        ) : (
          <button type="button" className="btn sm" onClick={() => abrir(<Pular p={p} m={p.m} fixo={gastoFixo(p.id)} gasto />)}><Icone n="pular" tam={16} /> Pular</button>
        )}
      </span>
    </div>
  );
}

/** "Paguei": confere o valor (vem o do mês passado), a data e o pagamento. ja = o que estava preenchido */
export function PagarPrevisto({ p, ja }) {
  const { abrir, fechar, toast } = useUI();
  const hj = hoje();
  const cartao = S.cards.some((c) => c.n === p.pay);
  const pays = formasPagamento(p.pay);
  if (p.pay && !pays.includes(p.pay)) pays.push(p.pay);
  const [v, setV] = useState(ja ? ja.v : valorCampo(p.v));
  // Conta paga à mão: hoje. No cartão a cobrança cai sozinha: o dia de sempre, se já passou.
  const [dt, setDt] = useState(ja ? ja.dt : p.m !== mesAtual() || (cartao && !p.so && p.date <= hj) ? p.date : hj);
  const [pay, setPay] = useState(ja ? ja.pay : p.pay || pays[0] || '');
  const [c, setC] = useState(ja ? ja.c : p.c);
  const [desconta, setDesconta] = useState(ja && ja.desconta); // compra de antes do saldo informado do vale
  const valor = ev(v) || 0;
  const os = valor > 0 ? divisaoPara(p, valor) : [];
  const anotar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const data = dt && arrumarData(dt);
    if (!(valor > 0)) return toast('Informe um valor maior que zero.');
    if (!data) return toast('Confira o ano da data.');
    const pago = { v: valor, date: data, pay, c, vd: vdDaCompra(pay, data, { desconta }) };
    const gravar = (partes) => {
      pagarPrevisto(p, pago, partes);
      commit();
      fechar();
      toast(partes ? avisoPartes(partes, data) : 'Anotado! ' + p.d + ' entrou nos gastos de ' + lbl(mesDoPrevisto(p, data, pay)) + '.');
    };
    if (faltaNoVale(pay, data, valor, desconta) > 0) abrir(<ValeNaoCobre t={previstoPago(p, pago)} anotar={gravar} voltar={() => abrir(<PagarPrevisto p={p} ja={{ v, dt, pay, c, desconta }} />)} />);
    else gravar();
  };
  return (
    <Dialogo titulo={p.d} botoes={[['Anotar', anotar]]}>
      <form onSubmit={anotar}>
        <label className="fl">
          Quanto foi
          <input autoFocus inputMode="text" value={v} onChange={(e) => setV(e.target.value)} onBlur={(e) => setV(resolverConta(e.target.value))} />
          <small className="mu">{!p.so && (p.lem ? 'Este valor vale também para os próximos meses. ' : 'Este valor vira o previsto do mês seguinte. ')}Aceita conta: 16+16.</small>
        </label>
        <label className="fl">
          Pagou em
          <input type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
        </label>
        <label className="fl">
          Pagamento
          <select value={pay} onChange={(e) => setPay(e.target.value)}>
            {pays.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        {p.lem && (
          <label className="fl">
            Categoria
            <SelectCategoria value={c} onChange={setC} />
          </label>
        )}
        <DicaVale pay={pay} data={dt && arrumarData(dt)} valor={valor} desconta={desconta} onDesconta={setDesconta} />
        {os.length > 0 && <p className="mu">Dividido como no mês passado: {os.map((o) => o.w + ' ' + R(o.v)).join(', ')}.</p>}
        {!p.lem && dt.slice(0, 7) !== p.m && <p className="mu">Fica nos gastos de {lbl(p.m)}, o mês em que estava previsto.</p>}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

function Pular({ p, m, fixo, gasto }) {
  const { fechar } = useUI();
  const o = gasto ? 'o' : 'a';
  const pular = () => {
    S.entPulo = S.entPulo || {};
    S.entPulo[m + '|' + p.id] = 1;
    commit();
    fechar();
  };
  const parar = () => {
    if (fixo) fixo.fim = addM(m, -1);
    commit();
    fechar();
  };
  return (
    <Dialogo titulo={p.d} botoes={[['Pular só este mês', pular], ['Parar de repetir', parar]]}>
      <p className="mu">
        <b>Pular só este mês</b>: {p.d} some de {lbl(m)} e volta a aparecer previst{o} no mês seguinte.
      </p>
      <p className="mu">
        <b>Parar de repetir</b>: {p.d} deixa de aparecer previst{o} a partir de {lbl(m)}. Os meses já {gasto ? 'anotados' : 'confirmados'} não mudam.
      </p>
    </Dialogo>
  );
}

/** Pergunta da primeira vez: quais dos gastos fixos já anotados se repetem */
export function QuaisRepetem() {
  const { fechar, toast } = useUI();
  const [l] = useState(candidatosARepetir);
  const [sim, setSim] = useState(() => new Set(l.filter((x) => x.marcado).map((x) => x.t.id)));
  const alternar = (id) => {
    const n = new Set(sim);
    if (!n.delete(id)) n.add(id);
    setSim(n);
  };
  const concluir = (escolhidos) => {
    repetirEscolhidos(escolhidos);
    S.gasPerg = 1;
    commit();
    fechar();
    const n = escolhidos.length;
    if (n) toast(n === 1 ? escolhidos[0].d + ' vai aparecer como previsto todo mês.' : n + ' gastos vão aparecer como previstos todo mês.');
  };
  return (
    <Dialogo
      titulo="Quais destes gastos se repetem?"
      botoes={[['Repetir marcados', () => concluir(l.map((x) => x.t).filter((t) => sim.has(t.id)))], ['Nenhum repete', () => concluir([])]]}
      cancelar="Depois"
    >
      <p className="mu">
        Os marcados aparecem todo mês nos Gastos como “previsto”, até você anotar que pagou. Só então entram no saldo.
      </p>
      <div className="qr-lista">
        {l.map(({ t }) => (
          <label key={t.id} className="qr-l">
            <input type="checkbox" className="chk" checked={sim.has(t.id)} onChange={() => alternar(t.id)} />
            <span><b>{t.d}</b><small className="mu">dia {+t.date.slice(8)}{t.c ? ' · ' + t.c : ''}{t.pay ? ' · ' + t.pay : ''}</small></span>
            <span className="v">{R(t.v)}</span>
          </label>
        ))}
      </div>
      <p className="mu">Depois dá para mudar no lápis (Editar) de cada gasto.</p>
    </Dialogo>
  );
}

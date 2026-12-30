// "Novo lançamento" da página Mês: um botão flutuante (sempre visível, mesmo
// rolando a página) que abre um diálogo com o formulário.
//
// O diálogo do app é um só: ao abrir "Dividir com pessoas", o formulário some.
// Por isso o que foi digitado fica guardado em `rascunho` e volta quando o
// formulário reabre. O rascunho só vale para o mês em que foi começado.
//
// O que ele faz (useNovoLancamento) é separado do desenho: o celular tem outro formulário,
// com botões grandes (celular/src/Novo.jsx), que anota exatamente do mesmo jeito.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { formasPagamento, parcelas } from '../lib/calc.js';
import { faltaItem, quitada, resumo, situacaoItens } from '../lib/dividas.js';
import { R, addM, arrumarData, ev, hoje, lbl, mesAtual, resolverConta, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from './contexto.jsx';
import Icone from './Icone.jsx';
import BotaoPrincipal from './BotaoPrincipal.jsx';
import { SelectCategoria, Seta } from './comuns.jsx';
import { DividirComPessoas } from '../dialogos/Lancamentos.jsx';
import { acharMeta, guardado, metasAbertas } from '../lib/metas.js';
import { EscolherMeta } from './MetaPecas.jsx';
import { definirRepeticao } from '../lib/entradasFixas.js';
import { ligarAoPrevisto, repetirGasto } from '../lib/gastosFixos.js';
import { mesSugerido } from '../lib/faturas.js';
import { incluirNoPagamento } from '../lib/recebidos.js';
import { MesDestino } from './MesDestino.jsx';
import { ImportarExtrato } from '../dialogos/Importar.jsx';
import { ContasQueSeRepetem } from '../dialogos/ContasQueSeRepetem.jsx';
import { DicaVale, ValeNaoCobre, avisoPartes, faltaNoVale } from '../dialogos/Vale.jsx';
import { anotarEmPartes, ehVale, vdDaCompra } from '../lib/vales.js';
import { anotarEstorno, lerEstorno } from '../lib/estornos.js';
import { CamposEstorno, avisoEstorno } from '../dialogos/Estorno.jsx';

let rascunho = null; // { ym, f }

const dividasAbertas = () => (S.dividas || []).filter((d) => !quitada(d));

/** Valor sugerido ao escolher a dívida (e o item) que foi paga */
function sugestaoDivida(id, it) {
  const dv = (S.dividas || []).find((d) => d.id === id);
  if (!dv) return '';
  let v;
  if (dv.parc) v = dv.parc.v;
  else if (it) v = faltaItem(dv, dv.itens.find((i) => i.id === it) || { id: it, v: 0 });
  else v = dv.mensal > 0 ? Math.min(dv.mensal, resumo(dv).saldo) : resumo(dv).saldo;
  return v > 0 ? String(v.toFixed(2)).replace('.', ',') : '';
}

/** Escolha de qual dívida (e qual item) foi paga, no tipo "Dívida" */
export function EscolherDivida({ f, setF, irParaDividas }) {
  const l = dividasAbertas();
  if (!l.length) {
    return (
      <p className="mu" style={{ margin: '0 0 10px' }}>
        Você não tem nenhuma dívida em aberto.{' '}
        <button type="button" className="lnk" onClick={irParaDividas}>Cadastrar em Dívidas</button>
      </p>
    );
  }
  const atual = l.some((d) => d.id === f.dv) ? f.dv : l[0].id;
  const dv = l.find((d) => d.id === atual);
  const itens = dv && !dv.parc ? situacaoItens(dv).itens.filter((s) => s.falta > 0.004) : [];
  const prox = dv && dv.parc ? parcelas(dv).find((x) => !x.pago) : null;
  return (
    <div className="dupla">
      <label className="fl">
        Pagou para quem
        <select value={atual} onChange={(e) => setF((x) => ({ ...x, dv: e.target.value, it: '', v: sugestaoDivida(e.target.value, '') }))}>
          {l.map((d) => <option key={d.id} value={d.id}>{d.pessoa} (falta {R(resumo(d).saldo)})</option>)}
        </select>
      </label>
      {itens.length > 0 && (
        <label className="fl">
          Pagou o quê
          <select value={f.it} onChange={(e) => setF((x) => ({ ...x, dv: atual, it: e.target.value, v: sugestaoDivida(atual, e.target.value) }))}>
            <option value="">Um pouco da dívida</option>
            {itens.map((s) => <option key={s.x.id} value={s.x.id}>{s.x.d} (falta {R(s.falta)})</option>)}
          </select>
        </label>
      )}
      {prox && (
        <p className="mu" style={{ margin: '22px 0 0' }}>
          Parcela {prox.i} de {dv.parc.n} ({lbl(prox.m)})
        </p>
      )}
    </div>
  );
}

export const TIPOS = [
  ['var', 'Dia a dia'],
  ['fixo', 'Fixo'],
  ['in', 'Entrada'],
  ['inv', 'Guardar'],
  ['divpag', 'Dívida'],
  ['est', 'Estorno'],
];

/** Botão flutuante que abre o diálogo */
export function BotaoNovoLancamento() {
  const { abrir } = useUI();
  return <BotaoPrincipal aoClicar={() => abrir(<NovoLancamento />)}>Novo lançamento</BotaoPrincipal>;
}

function formInicial(ym) {
  const pays = formasPagamento();
  const h = hoje();
  return {
    k: 'var',
    dt: h.slice(0, 7) === ym ? h : ym + '-01',
    v: '',
    d: '',
    c: '',
    pay: pays.includes(S.defCard) ? S.defCard : pays[0] || '',
    parcelas: '',
    divisao: [],
    fixa: false,
    meta: '',
    // Mês escolhido à mão ('' = segue a data e o cartão). Anotando em outro mês, o dia 1º é
    // só um começo: vale o mês que está na tela até a pessoa mexer na data.
    mes: h.slice(0, 7) === ym ? '' : ym,
  };
}

/**
 * tipo: já abre nesse tipo. meta: id da meta escolhida em "Guardar" (da página Metas, sempre no mês atual).
 * pay: já abre com essa forma de pagamento (do extrato do vale ou da fatura). mes: em vez do mês que está na
 * tela; dt: em vez do dia de hoje, um dia de compra desse mês (a fatura de dezembro tem compras de novembro).
 * inicio: campos já preenchidos ({ d, fixa… }). volta: o que abrir depois de anotar. Com meta, só se foi mesmo para ela; sem meta, também ao cancelar.
 */
export function NovoLancamento(props) {
  return <Formulario {...props} />;
}

/** O celular troca o formulário uma vez, ao abrir: tudo o que abre um Novo lançamento passa a abrir o dele. */
export function trocarFormulario(F) {
  Formulario = F;
}

/** O que foi digitado e o que cada botão faz. Recebe o mesmo que <NovoLancamento>. */
export function useNovoLancamento({ tipo, meta, pay, mes, dt: dia, inicio, volta } = {}) {
  const { ym: ymTela, setTab, toast, abrir, fechar } = useUI();
  const ym = meta ? mesAtual() : mes || ymTela;
  const [f, setFBruto] = useState(() => (rascunho && rascunho.ym === ym && !tipo && !pay ? rascunho.f : {
    ...formInicial(ym), ...(tipo ? { k: tipo } : {}), ...(meta ? { meta } : {}), ...(pay ? { pay } : {}), ...inicio,
    ...(dia ? { dt: dia, mes: mesSugerido('var', pay, dia) === ym ? '' : ym } : {}),
  }));
  const [maisOpcoes, setMaisOpcoes] = useState(() => !!(f.parcelas || f.divisao.length));
  const setF = (atualizar) =>
    setFBruto((x) => {
      const n = typeof atualizar === 'function' ? atualizar(x) : atualizar;
      rascunho = { ym, f: n };
      return n;
    });
  const mudar = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));
  const aoSair = (!meta && volta) || fechar;
  const concluir = (msg, depois = aoSair) => {
    rascunho = null;
    depois();
    toast(msg);
  };

  /** Volta para este formulário, com x preenchido */
  const reabrir = (x) => {
    rascunho = { ym, f: x };
    abrir(<NovoLancamento mes={ym} volta={volta} />);
  };

  // Entrada, investimento, dívida e estorno não têm categoria, pagamento, parcelas nem divisão.
  const semDetalhes = f.k !== 'var' && f.k !== 'fixo';
  // O vale não tem fatura nem parcelas: a compra fica no mês da data.
  const vale = !semDetalhes && ehVale(f.pay);

  const data = f.dt ? arrumarData(f.dt) : ym + '-01';
  const sugerido = data ? mesSugerido(f.k, f.pay, data) : ym;
  const destino = (!vale && f.mes) || sugerido;
  // "Já me pagou esta parte também", marcado ao dividir: só vale para o mês em que foi perguntado
  const jaPagou = f.jaPagou && f.jaPagou.m === destino ? f.jaPagou.l : [];

  const mudarTipo = (k) => {
    setF((x) => {
      const n = { ...x, k };
      if (k !== x.k) n.fixa = k === 'fixo'; // gasto fixo já vem marcado para repetir
      if (k !== 'var' && k !== 'fixo') {
        n.parcelas = '';
        n.divisao = [];
      }
      if (k === 'divpag') {
        n.d = '';
        const l = dividasAbertas();
        if (!l.some((d) => d.id === x.dv)) {
          n.dv = l.length ? l[0].id : '';
          n.it = '';
          n.v = sugestaoDivida(n.dv, '');
        }
      }
      return n;
    });
  };

  const dividir = () => {
    const v = ev(f.v);
    if (!(v > 0)) {
      toast('Informe o valor do gasto antes de dividir.');
      return;
    }
    let x = f; // cancelar volta para o formulário como estava
    const aoSalvar = (l, _, pagos) => (x = { ...f, divisao: l, jaPagou: { m: destino, l: pagos } });
    abrir(<DividirComPessoas titulo="Dividir gasto" total={v} lista={f.divisao} mes={destino} jaPagou={jaPagou} aoSalvar={aoSalvar} aoRemover={null} voltar={() => reabrir(x)} />);
  };

  const adicionar = () => {
    if (f.k === 'est') {
      const r = lerEstorno(f);
      if (r.erro) return toast(r.erro);
      anotarEstorno(f, r);
      commit();
      return concluir(avisoEstorno(f, r, ymTela));
    }
    const v = ev(f.v);
    const dt = data;
    if (!dt) {
      toast('Confira o ano da data.');
      return;
    }
    const k = f.k;
    if (k === 'divpag') {
      if (!(v > 0)) {
        toast('Informe um valor maior que zero.');
        return;
      }
      const abertas = dividasAbertas();
      const dv = abertas.find((d) => d.id === f.dv) || abertas[0]; // o mesmo que aparece escolhido
      if (!dv) {
        toast('Escolha para quem foi o pagamento.');
        return;
      }
      // O pagamento vai para a dívida escolhida (aparece no Mês em Pagamentos de dívidas).
      const pg = { id: uid(), v, dt, m: dt.slice(0, 7) };
      if (dv.parc) {
        const prox = parcelas(dv).find((x) => !x.pago);
        if (prox) pg.ps = [prox.m];
      } else if (f.it) pg.it = f.it;
      dv.pagamentos.push(pg);
      commit();
      concluir('Pagamento para ' + dv.pessoa + ' anotado. Já abateu na página Dívidas.');
      return;
    }
    const g = k === 'inv' ? metasAbertas().find((x) => x.id === f.meta) : undefined;
    const desc = f.d.trim() || (g ? g.n : '');
    if (!desc || !(v > 0)) {
      toast('Preencha a descrição e um valor maior que zero.');
      return;
    }
    let n = Math.max(1, Math.min(60, parseInt(f.parcelas) || 1));
    let dvs = f.divisao.slice();
    if (semDetalhes) dvs = [];
    if (semDetalhes || vale) n = 1;
    if (sum(dvs) > v + 0.004) {
      toast('A divisão passa do valor do gasto. Refaça em "Dividir com pessoas".');
      return;
    }
    const grp = n > 1 ? uid() : undefined; // liga as parcelas da mesma compra
    const antes = S.tx.length;
    const somarAoPago = () => S.tx.slice(antes).forEach((t) => t.m === destino && jaPagou.forEach((w) => incluirNoPagamento(t, w)));
    const naTela = destino === ymTela; // foi para outro mês: diz qual, porque some da lista aberta
    const anotado = naTela ? 'Anotado!' : 'Anotado em ' + lbl(destino) + '.';
    if (k === 'in') {
      const t = { id: uid(), k, date: dt, m: destino, d: f.d.trim(), c: '', pay: '', par: '', v, paid: false };
      if (f.fixa) definirRepeticao(t, true);
      S.tx.push(t);
      commit();
      concluir(f.fixa ? 'Anotado! ' + t.d + ' vai aparecer como prevista nos próximos meses.' : anotado);
      return;
    }
    if (vale || (k === 'fixo' && n === 1)) {
      const t = { id: uid(), k, date: dt, m: destino, d: desc, c: f.c, pay: f.pay, par: '', v, paid: false, os: dvs.length ? dvs.map((q) => ({ w: q.w, v: q.v })) : undefined, vd: vdDaCompra(f.pay, dt, { desconta: f.desconta }) };
      // partes = [{ pay, v }] quando o vale não cobriu tudo
      const gravar = (partes) => {
        const repete = k === 'fixo' && (ligarAoPrevisto(t) || f.fixa);
        if (repete) repetirGasto(t, true, !t.ef);
        if (partes) anotarEmPartes(t, partes);
        else S.tx.push(t);
        somarAoPago();
        commit();
        concluir((partes ? avisoPartes(partes, dt) : anotado) + (repete ? ' ' + desc + ' aparece como previsto nos próximos meses.' : ''));
      };
      if (vale && faltaNoVale(f.pay, dt, v, f.desconta) > 0) abrir(<ValeNaoCobre t={t} anotar={gravar} voltar={() => reabrir(f)} />);
      else gravar();
      return;
    }
    for (let i = 0; i < n; i++) {
      S.tx.push({
        id: uid(), k, date: dt, m: addM(destino, i), d: desc,
        c: k === 'in' || k === 'inv' ? '' : f.c,
        pay: k === 'in' || k === 'inv' ? '' : f.pay,
        par: n > 1 ? i + 1 + '/' + n : '', v, paid: false,
        os: dvs.length ? dvs.map((q) => ({ w: q.w, v: q.v })) : undefined,
        grp,
        meta: g ? g.id : undefined,
      });
    }
    somarAoPago();
    commit();
    if (g) {
      concluir(guardado(g) >= g.t - 0.004 ? 'A meta ' + g.n + ' chegou! Parabéns!' : 'Anotado! Já soma em ' + g.n + '.', g.id === meta ? volta : undefined);
      return;
    }
    concluir(n === 1 ? anotado : 'Anotado! ' + n + ' parcelas de ' + R(v) + ' lançadas, de ' + lbl(destino) + ' até ' + lbl(addM(destino, n - 1)) + '.');
  };

  return {
    f, setF, mudar, mudarTipo, adicionar, dividir, aoSair, maisOpcoes, setMaisOpcoes, semDetalhes, vale, data, sugerido, destino, jaPagou,
    pays: formasPagamento(),
    /** Vai para outra página sem guardar o que foi digitado */
    irParaDividas: () => { rascunho = null; fechar(); setTab('mae'); },
    irParaAjustes: () => { fechar(); setTab('cfg'); },
  };
}

let Formulario = FormularioDaJanela;

function FormularioDaJanela(props) {
  const { abrir } = useUI();
  const { inicio } = props;
  const {
    f, setF, mudar, mudarTipo, adicionar, dividir, aoSair, maisOpcoes, setMaisOpcoes, semDetalhes, vale, data, sugerido, destino, jaPagou, pays, irParaDividas, irParaAjustes,
  } = useNovoLancamento(props);
  const enviar = (e) => {
    e.preventDefault();
    adicionar();
  };

  return (
    <Dialogo titulo="Novo lançamento" botoes={[['Anotar', adicionar]]} extra={['Importar arquivo', () => abrir(<ImportarExtrato />)]} aoCancelar={aoSair}>
      <form className="novo" onSubmit={enviar}>
        <div className="tipos" role="group" aria-label="Tipo">
          {TIPOS.map(([k, rotulo]) => (
            <button key={k} type="button" className={'seg' + (f.k === k ? ' on' : '')} aria-pressed={f.k === k} onClick={() => mudarTipo(k)}>{rotulo}</button>
          ))}
        </div>
        {f.k === 'divpag' && <EscolherDivida f={f} setF={setF} irParaDividas={irParaDividas} />}
        {f.k === 'est' && <CamposEstorno f={f} mudar={(x) => setF((y) => ({ ...y, ...x }))} focar />}
        {f.k !== 'divpag' && f.k !== 'est' && (
          <label className="fl">
            Descrição
            <input autoFocus={!(inicio && inicio.d)} placeholder={f.k === 'in' ? 'Ex.: salário' : f.k === 'inv' ? (acharMeta(f.meta) ? 'Onde guardou? Ex.: poupança' : 'Ex.: poupança, Tesouro Selic') : 'O que foi? Ex.: mercado'} value={f.d} onChange={(e) => mudar('d', e.target.value)} />
          </label>
        )}
        {f.k !== 'est' && <div className="dupla">
          <label className="fl">
            Valor
            <input
              inputMode="text"
              autoFocus={f.k === 'divpag' || !!(inicio && inicio.d)}
              placeholder="R$ 0,00"
              value={f.v}
              onChange={(e) => mudar('v', e.target.value)}
              onBlur={(e) => mudar('v', resolverConta(e.target.value))}
            />
            <small className="mu">Aceita conta: 16+16</small>
          </label>
          <label className="fl">
            Data
            <input type="date" value={f.dt} onChange={(e) => setF((x) => ({ ...x, dt: e.target.value, mes: '' }))} />
          </label>
          {!semDetalhes && (
            <>
              <label className="fl">
                Categoria
                <SelectCategoria vazio="Escolha" value={f.c} onChange={(v) => mudar('c', v)} />
              </label>
              <label className="fl">
                Pagamento
                <select value={f.pay} onChange={(e) => mudar('pay', e.target.value)}>
                  {pays.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            </>
          )}
        </div>}
        {vale && <DicaVale pay={f.pay} data={data} valor={ev(f.v)} desconta={f.desconta} onDesconta={(x) => mudar('desconta', x)} />}
        {f.k !== 'divpag' && f.k !== 'est' && !vale && data && (
          <MesDestino gasto={!semDetalhes} pay={f.pay} sugerido={sugerido} valor={destino} onChange={(m) => mudar('mes', m)} />
        )}
        {f.k === 'inv' && (
          <EscolherMeta valor={f.meta || ''} onChange={(id) => mudar('meta', id)} soma={destino <= mesAtual() ? ev(f.v) || 0 : 0} />
        )}
        {f.k === 'in' && (
          <label className="ck">
            <input type="checkbox" checked={f.fixa} onChange={(e) => mudar('fixa', e.target.checked)} /> Entrada fixa (repete todo mês, aparece como prevista até você confirmar)
          </label>
        )}
        {f.k === 'fixo' && (vale || !(parseInt(f.parcelas) > 1)) && (
          <label className="ck">
            <input type="checkbox" checked={f.fixa} onChange={(e) => mudar('fixa', e.target.checked)} /> Repete todo mês (aparece como previsto até você anotar)
          </label>
        )}
        {f.k === 'fixo' && !f.d && !f.v && (
          <p className="mu" style={{ margin: '0 0 10px' }}>Tem várias? <button type="button" className="lnk" onClick={() => abrir(<ContasQueSeRepetem />)}>Marcar aluguel, luz e outras de uma vez</button></p>
        )}
        {!semDetalhes && (
          <div className="mais">
            <button type="button" className="lnk-forte" aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes((m) => !m)}>
              <Seta fechado={!maisOpcoes} />
              {vale ? 'Dividir com alguém' : 'Parcelar ou dividir com alguém'}
            </button>
            {maisOpcoes && (
              <div className={vale ? undefined : 'dupla'} style={{ marginTop: 10 }}>
                {!vale && (
                  <label className="fl">
                    Parcelas
                    <input inputMode="numeric" placeholder="1 = à vista" value={f.parcelas} onChange={(e) => mudar('parcelas', e.target.value)} />
                    <small className="mu">Valor de cada parcela; as próximas entram nos meses seguintes.</small>
                  </label>
                )}
                <div className="fl">
                  Divisão
                  <button type="button" className="btn" onClick={dividir}>Dividir com pessoas…</button>
                  <small className="mu">{f.divisao.length ? 'com ' + f.divisao.map((q) => q.w + ' ' + R(q.v) + (jaPagou.includes(q.w) ? ' (já pagou)' : '')).join(', ') : 'Não dividido'}</small>
                </div>
              </div>
            )}
          </div>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        <p className="mu" style={{ margin: '4px 0 0' }} hidden={semDetalhes}>
          Faltando um cartão ou categoria? <button type="button" className="lnk" onClick={irParaAjustes}>Gerenciar em Ajustes</button>
        </p>
      </form>
    </Dialogo>
  );
}

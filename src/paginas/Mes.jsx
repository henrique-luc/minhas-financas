// Página "Mês": jornada, saldo, as listas do mês (entradas, gastos, guardado)
// e, ao lado, faturas, divididos e categorias. Novo lançamento é um botão flutuante.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { calc } from '../lib/calc.js';
import { fatura, vencimento } from '../lib/comprasFatura.js';
import { buscarTudo, filtroBusca, nomePagamento, tituloRecebido, textosTx } from '../lib/busca.js';
import { MN, R, addM, br, hoje, lbl, mesAtual, nomeMes, norm, sum } from '../lib/util.js';
import { pagar } from '../lib/dividas.js';
import { desfazerPagamento } from '../lib/recebidos.js';
import { dividasAPagar } from '../lib/previsao.js';
import { comanda, comandaAberta, sobraDoMes, xicaraDoMes } from '../lib/coado.js';
import { emPassos } from '../lib/tutorial.js';
import { limiteDe, limitesDoMes, situacaoLimite, totaisPorCategoria } from '../lib/limites.js';
import { acharVale, doBolso } from '../lib/vales.js';
import { useUI } from '../ui/contexto.jsx';
import { PAGINAS_BLOQUEADAS } from '../config.js';
import { Recolhivel, Vazio } from '../ui/comuns.jsx';
import { ListaLancamentos, CabecalhoLista, Linha, ordenar } from '../ui/ListaLancamentos.jsx';
import { Divididos } from '../ui/Divididos.jsx';
import { BotaoNovoLancamento, NovoLancamento } from '../ui/NovoLancamento.jsx';
import { Avisos } from '../ui/Avisos.jsx';
import { BuscaGeral } from '../ui/BuscaGeral.jsx';
import { Conta } from '../ui/Conta.jsx';
import { XicaraMes } from '../ui/Cafe.jsx';
import { Comanda, FraseXicara, deveSobrar } from '../ui/Coado.jsx';
import { LinhaGastoPrevisto, LinhaPrevista } from '../ui/Previstos.jsx';
import { QuantoPagou } from '../dialogos/Recebidos.jsx';
import { LimiteCategoria } from '../dialogos/LimiteCategoria.jsx';
import { Fatura, venceTexto } from '../dialogos/Fatura.jsx';
import Icone from '../ui/Icone.jsx';
import { IconeCategoria } from '../ui/IconeCategoria.jsx';
import { Jornada } from '../ui/Jornada.jsx';
import { PrimeirosPassos } from '../ui/Tutorial.jsx';
import { gastosPorDia } from '../lib/dias.js';
import { GastosPorDia } from '../ui/Dias.jsx';
import { Vales } from '../ui/Vales.jsx';

function irPara(id) {
  const e = document.getElementById(id);
  if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function Mes() {
  const { ym, busca, irPara: irParaMes } = useUI();
  const [escopo, setEscopo] = useState('mes'); // onde a busca procura: 'mes' ou 'todos'
  const c = calc(ym);
  // Busca: as listas mostram só o que combina (descrição, categoria, pagamento, pessoa ou valor).
  // Resumo, faturas, categorias e divididos continuam com o mês inteiro.
  const buscando = !!norm(busca);
  const cf = filtrarMes(c, busca);
  const doTipo = (k) => cf.t.filter((x) => x.k === k && !x.par);
  const temParcelas = cf.t.some((x) => x.par && (x.k === 'fixo' || x.k === 'var'));
  const achados = cf.t.length + cf.recLst.length + cf.dvPag.length + cf.prevLst.length + cf.gprevLst.length;
  const geral = buscando ? juntarBusca(buscarTudo(busca, ym), cf, ym) : null;
  const todos = buscando && escopo === 'todos';
  const mostrar = (n) => !todos && (!buscando || n > 0);
  const abrirMes = (m) => {
    setEscopo('mes');
    irParaMes(m);
    setTimeout(() => document.getElementById('sec-gas')?.scrollIntoView({ block: 'start' }), 60);
  };

  return (
    <>
      {emPassos() ? <PrimeirosPassos /> : <Jornada ym={ym} />}
      <Resumo c={c} />
      {ym === mesAtual() && <Avisos />}
      {/* Duas colunas na janela larga: à esquerda as listas; à direita o que se
          acompanha (fica parada enquanto a página rola). Na janela estreita vira
          uma coluna só: faturas, listas, divididos e categorias. */}
      <div className="mes-grade">
        <div className="col-principal">
          {mostrar(doTipo('in').length + cf.recLst.length + cf.prevLst.length) && <Entradas c={cf} total={c.ent} doTipo={doTipo} buscando={buscando} />}
          <Gastos c={cf} buscando={buscando} achados={achados} geral={geral} todos={todos} setEscopo={setEscopo} abrirMes={abrirMes} />
          {!todos && doTipo('inv').length > 0 && (
            <div className="sec" id="sec-inv">
              <div className="sec-top"><h2>Guardar e investir</h2><span className="tot">{R(sum(doTipo('inv').filter((x) => x.v > 0)))}</span></div>
              <ListaLancamentos arr={doTipo('inv')} pb={1} />
            </div>
          )}
          {!todos && (cf.dpx.length + cf.dvPag.length > 0 || (!buscando && dividasAPagar(ym).length > 0)) && <PagamentosDividas c={cf} buscando={buscando} />}
        </div>
        <div className="col-lado">
          <div className="col-rola">
            <div className="lado-topo">
              <Vales ym={ym} />
              <Faturas c={c} />
            </div>
            {!buscando && (
              <div className="lado-fim">
                <Divididos c={c} />
                <PorCategoria c={c} />
              </div>
            )}
          </div>
        </div>
      </div>
      <BotaoNovoLancamento />
    </>
  );
}

/** O mês só com o que combina com a busca */
export function filtrarMes(c, busca) {
  const acha = filtroBusca(busca);
  return {
    ...c,
    t: c.t.filter((x) => acha(textosTx(x), x.v)),
    recLst: c.recLst.filter((g) => acha([tituloRecebido(g), g.w, ...(g.nomes || [])], g.v)),
    dpx: c.dpx.filter((x) => acha([x.d], x.v)),
    dvPag: c.dvPag.filter((x) => acha([nomePagamento(x)], x.v)),
    prevLst: c.prevLst.filter((p) => acha([p.d], p.v)),
    gprevLst: c.gprevLst.filter((p) => acha([p.d, p.c, p.pay, ...p.os.map((o) => o.w)], p.v)),
  };
}

/** Junta aos outros meses o que a busca achou no mês aberto (com os previstos dele). As assinaturas ficam numa linha só. */
export function juntarBusca(r, cf, ym) {
  const itens = [
    ...cf.t.filter((t) => !t.as).map((t) => ({ id: t.id, data: t.date, v: t.v, t })),
    ...cf.recLst.map((g) => ({ id: 'rc' + g.key + g.pg, data: g.date, v: g.v, d: tituloRecebido(g), tag: 'recebido' })),
    ...cf.dvPag.map((x) => ({ id: 'dv' + x.dividaId + x.id, data: x.dt || '', v: x.v, d: nomePagamento(x), tag: 'dívida' })),
    ...cf.prevLst.map((p) => ({ id: 'prev' + p.id, data: p.date, v: p.v, prev: p })),
    ...cf.gprevLst.map((p) => ({ id: 'gprev' + p.id, data: p.date, v: p.v, gprev: p })),
  ].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const meses = itens.length ? r.meses.concat({ m: ym, itens }).sort((a, b) => (a.m < b.m ? 1 : -1)) : r.meses;
  return { ...r, meses, total: r.assin.length + sum(meses.map((x) => ({ v: x.itens.length }))) };
}

const FILTROS = [
  ['todos', 'Todos'],
  ['fixo', 'Fixos'],
  ['var', 'Dia a dia'],
  ['parc', 'Parcelados'],
];
const EXPLICA = {
  fixo: 'Contas que se repetem todo mês, como aluguel, luz, seguro e plano de saúde.',
  var: 'Gastos variáveis do mês, como mercado, combustível e restaurantes.',
  parc: 'Compras em parcelas. A parcela do mês aparece aqui e as próximas entram nos meses seguintes.',
};
const VAZIO = {
  todos: 'Nenhum gasto neste mês. Xícara cheia! Use + Novo lançamento para anotar um gasto.',
  fixo: 'Nenhum gasto fixo neste mês ainda. Aluguel, luz e plano de saúde entram aqui quando lançados como Fixo.',
  var: 'Nenhum gasto do dia a dia neste mês ainda.',
  parc: 'Nenhuma parcela neste mês. Para parcelar, abra "Parcelar ou dividir com alguém" no Novo lançamento.',
};

/** Todos os gastos do mês num cartão só, com filtros e a busca */
function Gastos({ c, buscando, achados, geral, todos, setEscopo, abrirMes }) {
  const { ym, busca, setBusca, sort } = useUI();
  const [escolhido, setFiltro] = useState('todos');
  const gastos = c.t.filter((x) => x.k === 'fixo' || x.k === 'var');
  const grupos = {
    todos: gastos,
    fixo: gastos.filter((x) => x.k === 'fixo' && !x.par),
    var: gastos.filter((x) => x.k === 'var' && !x.par),
    parc: gastos.filter((x) => x.par),
  };
  // Um filtro para cada vale usado no mês
  const meus = gastos.filter(doBolso);
  const vales = [...new Set(gastos.filter((x) => !doBolso(x)).map((x) => x.pay))].map((n) => ['vale|' + n, n]);
  vales.forEach(([k, n]) => (grupos[k] = gastos.filter((x) => x.pay === n)));
  const filtro = !grupos[escolhido] || (escolhido === 'parc' && !grupos.parc.length) ? 'todos' : escolhido;
  const lista = grupos[filtro];
  const explica = grupos[filtro] && filtro.startsWith('vale|') ? 'Compras pagas com o vale. Não saem do seu dinheiro.' : EXPLICA[filtro];
  const previstos = c.gprevLst.filter((p) => filtro === 'todos' || filtro === 'fixo' || filtro === 'vale|' + p.pay);
  let falta = 0;
  grupos.parc.forEach((x) => {
    const q = x.par.split('/');
    falta += (q[1] - q[0]) * x.v;
  });
  const etiqueta = (t) => (filtro !== 'todos' ? '' : t.par ? 'parcela ' + t.par : t.k === 'fixo' ? 'fixo' : '');

  return (
    // Largura da coluna da categoria (lista em duas linhas): a do nome mais comprido da lista,
    // para o cartão não ficar longe de categorias curtas
    <div className="sec" id="sec-gas" style={{ '--ctw': Math.max(6, ...lista.concat(previstos).map((t) => (t.c || '').length)) + 2 + 'ch' }}>
      <div className="sec-top">
        <div className="gas-tit">
          <h2>{todos ? 'Busca' : <>Gastos <span className="tot-mu">{R(sum(gastos))}</span></>}</h2>
          {!buscando && vales.length > 0 && <p className="mu gas-vale">{R(sum(meus))} do seu dinheiro e {R(sum(gastos) - sum(meus))} {vales.length > 1 ? 'dos vales' : 'do vale'}</p>}
        </div>
        <input
          type="search"
          className="busca"
          aria-label="Buscar"
          placeholder="Buscar nome, pessoa ou valor"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      {buscando && (
        <>
          <div className="filtros" role="group" aria-label="Onde buscar">
            {[['mes', ym === mesAtual() ? 'Neste mês' : 'Em ' + lbl(ym), achados], ['todos', 'Todos os meses', geral.total]].map(([k, rotulo, n]) => (
              <button key={k} type="button" className={'filtro' + ((k === 'todos') === todos ? ' on' : '')} aria-pressed={(k === 'todos') === todos} onClick={() => setEscopo(k)}>
                {(k === 'todos') === todos && <Icone n="ok" />}{rotulo}<small>{n === 1 ? '1 item' : n + ' itens'}</small>
              </button>
            ))}
          </div>
          {!todos && (
            <p className="mu" style={{ margin: '0 0 8px' }}>
              {achados
                ? 'Divididos e categorias ficam escondidos durante a busca.'
                : geral.total
                  ? 'Nada em ' + nomeMes(ym).toLowerCase() + ', mas encontrei ' + (geral.total === 1 ? '1 item' : geral.total + ' itens') + ' em outros meses.'
                  : 'Nada encontrado. Confira a escrita ou tente outra palavra.'}{' '}
              {!achados && geral.total > 0 && <><button type="button" className="lnk" onClick={() => setEscopo('todos')}>Ver em todos os meses</button>{' · '}</>}
              <button type="button" className="lnk" onClick={() => setBusca('')}>Limpar busca</button>
            </p>
          )}
        </>
      )}
      {todos ? <BuscaGeral key={busca} r={geral} total={geral.total} abrirMes={abrirMes} /> : <>
      <div className="filtros" role="group" aria-label="Mostrar">
        {FILTROS.concat(vales).map(([k, rotulo]) => {
          const vazio = k === 'parc' && !grupos.parc.length;
          return (
            <button key={k} type="button" className={'filtro' + (filtro === k ? ' on' : '')} aria-pressed={filtro === k} disabled={vazio} onClick={() => setFiltro(k)}>
              {filtro === k && <Icone n="ok" />}{rotulo}<small>{vazio ? 'nenhum' : R(sum(grupos[k]))}</small>
            </button>
          );
        })}
      </div>
      {explica && <p className="mu hd">{explica}</p>}
      {lista.length || previstos.length ? (
        <>
          <CabecalhoLista pb={filtro === 'parc' ? 0 : 2} />
          {ordenar(lista.concat(previstos.map((p) => ({ ...p, previsto: p, id: 'prev' + p.id }))), sort).map((t) =>
            t.previsto ? <LinhaGastoPrevisto key={t.id} p={t.previsto} /> : <Linha key={t.id} t={t} s={filtro === 'parc' ? 0 : 2} etiqueta={etiqueta(t)} />
          )}
        </>
      ) : (
        <Vazio>{VAZIO[filtro]}</Vazio>
      )}
      {filtro === 'parc' && falta > 0.004 && <p className="mu" style={{ margin: '8px 0 0' }}>Ainda faltam {R(falta)} em parcelas depois deste mês.</p>}
      <p className="mu" style={{ margin: '10px 0 0', fontSize: 'var(--t-apoio)' }}>Para dividir um gasto com alguém, abra o lápis (Editar).</p>
      </>}
    </div>
  );
}

/**
 * Resumo do mês. Todos os meses têm as mesmas peças nos mesmos lugares e com o mesmo tamanho:
 * xícara com um botão embaixo, saldo e linhas de apoio; quatro caixas e uma linha de comparação; a faixa do banco.
 * O que varia de tamanho (a lista do que ainda está previsto) fica na comanda.
 */
function Resumo({ c }) {
  const { ym, abrir, setTab } = useUI();
  const proj = sobraDoMes(c);
  const xicara = xicaraDoMes(ym, c);
  const comFaturas = c.emAberto > 0.004;
  const mesAnt = addM(ym, -1);
  const gAtual = gastosDoMes(c);
  const gAnt = gastosDoMes(calc(mesAnt));
  const atual = mesAtual();
  // Mês em aberto: a comanda diz o que ainda falta e com quanto deve fechar (mesma conta de Próximos meses)
  const aberta = comandaAberta(ym, c);
  const deve = aberta && aberta.falta.length > 0;
  // A caixa de dívidas aparece em todos os meses de quem tem (ou já teve) dívidas
  const temDividas = c.dvOut > 0.004 || (S.dividas || []).length > 0 || S.tx.some((t) => t.k === 'divpag');

  // Comparação curta com o mês anterior (a porcentagem só depois que o mês fecha).
  let comparacao = null;
  if (gAnt > 0.004) {
    const nomeAnt = MN[+mesAnt.split('-')[1] - 1].toLowerCase();
    if (ym < atual) {
      const pct = ((gAtual - gAnt) / gAnt) * 100;
      comparacao = <>Gastos {Math.abs(pct) < 0.5 ? <b>iguais</b> : <><b>{Math.round(Math.abs(pct))}% {pct > 0 ? 'a mais' : 'a menos'}</b></>} que em {nomeAnt} ({R(gAnt)}).</>;
    } else {
      comparacao = <>Em {nomeAnt} você gastou <b>{R(gAnt)}</b>{mesAnt < atual ? ' no mês todo' : ''}.</>;
    }
  }

  return (
    <section className="hero heroi com-xic" aria-label="Resumo do mês">
      <div className="h-xic">
        <div className="h-cafe">
          <XicaraMes pct={xicara.pct} modo={xicara.modo} />
          {(aberta || comanda(ym)) && <button type="button" className="btn sm" onClick={() => abrir(<Comanda m={ym} />)}>Ver comanda</button>}
        </div>
        <div className="h-saldo">
          <small>{comFaturas ? 'Sobra do mês, depois de pagar as faturas' : 'Saldo do mês'}</small>
          <div className="big" style={proj < 0 ? { color: 'var(--rd)' } : undefined}>{R(proj)}</div>
          <p className="apoio"><FraseXicara x={xicara} ym={ym} /></p>
          {comFaturas && (
            <p className="apoio">
              Antes das faturas (<button type="button" className="lnk" title="Ver as faturas em aberto" onClick={() => irPara('sec-fat')}>{R(c.emAberto)}</button>): <b>{R(c.saldo)}</b>
            </p>
          )}
          {deve && <p className="apoio">{deveSobrar(aberta.fim)} <b>{R(Math.abs(aberta.fim))}</b> no fim do mês.</p>}
        </div>
      </div>
      <div className="h-lado">
        <div className={'g3' + (temDividas ? ' q4' : '')}>
          <button type="button" onClick={() => irPara('sec-in')}><b style={{ color: 'var(--entrada)' }}>{R(c.ent)}</b><span>Entrou</span></button>
          <button type="button" onClick={() => irPara('sec-gas')}><b>{R(gAtual)}</b><span>{c.vale > 0.004 ? 'Gastou, sem o vale' : ym === atual ? 'Gastou até agora' : 'Gastou'}</span></button>
          <button type="button" title={c.inv + c.ret > 0.004 ? 'Ver o que você guardou' : 'Anotar algo guardado'} onClick={() => (c.inv + c.ret > 0.004 ? irPara('sec-inv') : abrir(<NovoLancamento tipo="inv" />))}><b>{R(c.inv)}</b><span>Guardou</span></button>
          {temDividas && (
            <button type="button" title="Pagamentos de dívidas também saem do saldo" onClick={() => (document.getElementById('sec-dv') ? irPara('sec-dv') : setTab('mae'))}><b>{R(c.dvOut)}</b><span>Pagou de dívidas</span></button>
          )}
        </div>
        {/* Uma linha só em todos os meses: o que voltou das metas (raro) ou a comparação */}
        <p className="h-comp">{c.ret > 0.004 ? <>Voltou das metas para o saldo: <b>{R(c.ret)}</b>.</> : comparacao}</p>
      </div>
      <Conta />
    </section>
  );
}

/** Faturas dos cartões: uma linha por cartão, com vencimento e a sua parte quando há divisão. A linha abre as compras. */
function Faturas({ c }) {
  const { ym, setTab, abrir } = useUI();
  if (!S.cards.length) return null;
  const atual = mesAtual() === ym;
  let falta = 0;
  const parar = (e) => e.stopPropagation();
  const definir = <button type="button" className="lnk" onClick={(e) => { parar(e); setTab('cfg'); }}>definir</button>;

  // Cartão arquivado só aparece no mês em que ainda tem gasto.
  const linhas = S.cards.filter((cd) => !cd.arq || Math.abs(c.ct[cd.n]) > 0.004).map((cd) => {
    const n = cd.n;
    const { total: v, outros, pessoas, paga } = fatura(n, ym, c.sp);
    const credito = v < -0.004; // voltou mais do que se gastou: abate a próxima fatura do mesmo cartão
    if (!paga && !credito) falta += v;
    const vence = vencimento(cd, ym);
    const urgente = !paga && atual && !!vence && vence.dias <= 3 && v > 0.004;
    const venc = credito ? 'crédito, nada a pagar' : paga ? 'paga' : !vence ? <>sem vencimento · {definir}</> : !atual ? 'vence dia ' + vence.dia : venceTexto(vence.dias) + (vence.dias ? ' (dia ' + vence.dia + ')' : '');
    return (
      <div key={n} className={'fatura' + (paga ? ' paga' : '')} style={{ '--c': cd.c }} onClick={() => abrir(<Fatura n={n} mes={ym} />)}>
        <input
          className="chk"
          type="checkbox"
          aria-label={'Fatura do ' + n + ' paga'}
          checked={paga}
          onClick={parar}
          onChange={() => {
            S.cp[ym + '|' + n] = !S.cp[ym + '|' + n];
            commit();
          }}
        />
        <div className="fat-d">
          <div className="fat-l1"><b>{n}</b><span className={'v' + (credito ? ' est-v' : '')}>{comSinal(v)}</span></div>
          <div className="fat-l2">
            <span className={'fat-sub' + (urgente ? ' urg' : '')}>{venc}</span>
            {/* O clique chega na linha, que abre a janela; o botão existe para o teclado */}
            <button type="button" className="lnk" aria-label={'Ver compras da fatura do ' + n}>Ver compras</button>
          </div>
          {outros > 0.004 && (
            <span className="fat-sub">Sua parte: <b>{R(v - outros)}</b>. {R(outros)} é de {pessoas.map((p) => p.w).join(', ')}.</span>
          )}
        </div>
      </div>
    );
  });

  return (
    <div className="sec" id="sec-fat">
      <div className="sec-top"><h2>Faturas</h2><span className="mu">marque quando pagar</span></div>
      {linhas}
      <div className="fat-tot">
        {falta > 0.004 ? <><b>Falta pagar</b><span className="v">{R(falta)}</span></> : <><b>Tudo pago</b><span className="mu">nenhuma fatura em aberto</span></>}
      </div>
    </div>
  );
}

const CURTA = 6; // linhas das Entradas quando há muitas, até a pessoa clicar em "Ver todas"

function Entradas({ c, total, doTipo, buscando }) {
  const { sort } = useUI();
  // Entradas lançadas e valores recebidos de outras pessoas, todos na mesma lista (e na mesma ordenação).
  const itens = ordenar(
    doTipo('in')
      .map((t) => ({ id: t.id, t, d: t.d, date: t.date, v: t.v }))
      .concat(c.recLst.map((g) => ({ id: g.key + g.pg, g, d: nomeRecebido(g), date: g.date || '', v: g.v })))
      .concat((c.prevLst || []).map((p) => ({ id: 'prev' + p.id, p, d: p.d, date: p.date, v: p.v }))),
    sort
  );
  // Com muitas, mostra as mais novas (ou as primeiras da ordem escolhida). As previstas, que pedem um clique, aparecem sempre.
  const feitas = itens.filter((x) => !x.p);
  const muitas = !buscando && feitas.length > CURTA + 2;
  const todas = !muitas || !!(S.cl && S.cl.entradas);
  const mostra = todas ? feitas : sort.k === 'date' && sort.d === 1 ? feitas.slice(-CURTA) : feitas.slice(0, CURTA);
  const alternar = () => {
    S.cl = S.cl || {};
    if (S.cl.entradas) delete S.cl.entradas;
    else S.cl.entradas = 1;
    commit();
  };
  return (
    <div className="sec" id="sec-in">
      <div className="sec-top"><h2>Entradas</h2><span className="tot" style={{ color: 'var(--entrada)' }}>{R(total)}</span></div>
      {itens.length ? (
        <>
          <CabecalhoLista pb={1} />
          {itens.filter((x) => x.p || mostra.includes(x)).map((x) => (x.t ? <Linha key={x.id} t={x.t} s={1} /> : x.p ? <LinhaPrevista key={x.id} p={x.p} /> : <LinhaRecebido key={x.id} g={x.g} />))}
          {muitas && (
            <div className="ver-mais">
              <button type="button" className="btn sm" aria-expanded={todas} onClick={alternar}>{todas ? 'Ver menos' : 'Ver todas (' + feitas.length + ')'}</button>
              {!todas && <span className="mu">Mais {feitas.length - CURTA}, que somam {R(sum(feitas) - sum(mostra))}</span>}
            </div>
          )}
        </>
      ) : (
        <Vazio>Nada entrou neste mês ainda. Use + Novo lançamento para anotar o salário ou outro valor recebido.</Vazio>
      )}
    </div>
  );
}


function LinhaRecebido({ g }) {
  const { abrir, ask } = useUI();
  const sub = (g.as ? g.nomes.join(', ') + ' (' + g.w + ')' : 'divisão de gastos') + (g.atrasoDe ? ' · atrasado de ' + lbl(g.atrasoDe) : '');
  return (
    <div className="row t2">
      <span className="n"><b>{nomeRecebido(g)}</b><small>{sub}</small></span>
      <div className="mt"><span className="dt">{g.date ? br(g.date) : '—'}</span></div>
      <span className="v">{R(g.v)}</span>
      <span className="ac">
        <button className="x ed" aria-label="Corrigir o que foi pago" title="Corrigir o que foi pago" onClick={() => abrir(<QuantoPagou chave={g.key} id={g.pg} />)}><Icone n="editar" /></button>
        <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled>+</button>
        <button
          className="x ed"
          aria-label="Desfazer recebimento"
          title="Desfazer recebimento"
          onClick={() =>
            ask('Desfazer este recebimento? O valor volta para "a receber" e sai das Entradas.', () => {
              desfazerPagamento(g.key, g.pg);
              commit();
            })
          }
        >
          <Icone n="desfazer" />
        </button>
      </span>
    </div>
  );
}

export function nomeRecebido(g) {
  return g.as ? 'Assinaturas' : 'Recebido de ' + g.w;
}

export function PagamentosDividas({ c, buscando }) {
  const { ym, sort, toast } = useUI();
  const aPagar = buscando ? [] : dividasAPagar(ym);
  if (!c.dpx.length && !c.dvPag.length && !aPagar.length) return null;
  const hj = +hoje().slice(8);
  const atual = ym === mesAtual();
  // Lançamentos do tipo "pagamento de dívida" e pagamentos registrados na página Dívidas, na mesma lista.
  const itens = c.dpx
    .map((t) => ({ id: t.id, t, d: t.d, date: t.date, v: t.v }))
    .concat(c.dvPag.map((x) => ({ id: 'dv' + x.id, x, d: (x.parc ? '' : 'Pagamento para ') + x.pessoa, date: x.dt || '', v: x.v })));
  return (
    <div className="sec" id="sec-dv">
      <h2>Pagamentos de dívidas <span className="mu">{R(c.dvOut)} neste mês</span></h2>
      <p className="mu hd">Quanto você pagou neste mês de empréstimos e parcelas.</p>
      {aPagar.length > 0 && (
        <div className="dv-apagar" aria-label="Ainda a pagar">
          <b className="dv-apagar-t">Ainda a pagar</b>
          {aPagar.map((it) => {
            const n = it.dia - hj;
            const quando = !it.dia ? 'sem dia combinado' : !atual ? 'dia ' + it.dia : it.atrasado ? 'venceu dia ' + it.dia : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : 'vence em ' + n + ' dias';
            return (
              <div key={it.dv.id} className="cob dv-pg">
                {it.dia ? <span className="cob-d">{it.dia}<small>{MN[+ym.slice(5) - 1].slice(0, 3).toLowerCase()}</small></span> : <span className="cob-d sem">sem<small>data</small></span>}
                <span className="cob-n">
                  <b>{it.dv.pessoa}</b>
                  <small>
                    <span className={it.atrasado || (atual && it.dia && n <= 1) ? 'urg' : ''}>{quando}</span>
                    {' · ' + (it.parcela ? 'parcela ' + it.parcela + ' de ' + it.dv.parc.n : 'combinado')}
                  </small>
                </span>
                <span className="v">{R(it.v)}</span>
                <button
                  className="btn sm"
                  onClick={() => {
                    pagar(it, ym);
                    commit();
                    toast('Pagamento de ' + R(it.v) + ' registrado.');
                  }}
                >
                  Paguei
                </button>
              </div>
            );
          })}
        </div>
      )}
      {itens.length > 0 && <CabecalhoLista pb={1} />}
      {ordenar(itens, sort).map((i) => (i.t ? <Linha key={i.id} t={i.t} s={1} /> : <LinhaPagamentoDivida key={i.id} x={i.x} />))}
    </div>
  );
}

function LinhaPagamentoDivida({ x }) {
  const { setTab } = useUI();
  const podeAbrir = !PAGINAS_BLOQUEADAS.includes('mae');
  const vazio = (txt, cls = 'x ed vz') => <button className={cls} aria-hidden="true" tabIndex={-1} disabled>{txt}</button>;
  return (
    <div className="row t2">
      <span className="n"><b>{x.parc ? x.pessoa : 'Pagamento para ' + x.pessoa}</b><small>{x.auto ? 'parcela lançada sozinha' : 'registrado em Dívidas'}</small></span>
      <div className="mt"><span className="dt">{x.dt ? br(x.dt) : '—'}</span></div>
      <span className="v">{R(x.v)}</span>
      <span className="ac">
        {podeAbrir ? (
          <button className="x ed" aria-label="Gerenciar em Dívidas" title="Gerenciar em Dívidas" onClick={() => setTab('mae')}><Icone n="ir" /></button>
        ) : (
          vazio('✎')
        )}
        {vazio('+')}
        {vazio('×', 'x vz')}
      </span>
    </div>
  );
}

/** Valor que pode ser negativo, quando voltou mais do que se gastou: "− R$ 240,00" */
const comSinal = (v) => (v < -0.004 ? '− ' : '') + R(Math.abs(v));

/** O que saiu do seu dinheiro: gastos lançados, sem os pagos com vale, + abatimentos que você marcou como gasto seu */
export function gastosDoMes(c) {
  return sum(c.sp) - c.vale + sum(c.abg);
}

/** "▲ R$ 80,00 a mais que em nov" comparando com o mês anterior */
function Variacao({ agora, antes, nomeAnt }) {
  const dif = agora - (antes || 0);
  if (!antes) return <span>não teve em {nomeAnt}</span>;
  if (Math.abs(dif) < 0.5) return <span>igual a {nomeAnt}</span>;
  return (
    <span style={{ color: dif > 0 ? 'var(--rd)' : 'var(--ok)', fontWeight: 600 }}>
      {dif > 0 ? '▲ ' + R(dif) + ' a mais' : '▼ ' + R(-dif) + ' a menos'} que em {nomeAnt}
    </span>
  );
}

// Tipos de gráfico do cartão de categorias. A escolha fica em S.grafCat
// ('barras' | 'rosca' | 'comparar' | 'dias'; ausente = barras) e vale para todos os meses.
const GRAFICOS = [
  ['barras', 'Barras'],
  ['rosca', 'Rosca'],
  ['comparar', 'Comparar'],
  ['dias', 'Dias'],
];
const MAX_FATIAS = 5; // a rosca mostra as 5 maiores; o resto vira "Outras"

/** Barra da categoria: o seu dinheiro e, encostada nele, a parte paga com vale (total e vale em % da barra) */
function Barra({ total, vale: v, cor }) {
  const vale = Math.max(0, v);
  return (
    <div className="bar cb">
      {total > vale && <i style={{ width: total - vale + '%' }} />}
      {vale > 0 && <i style={{ width: vale + '%', background: cor }} />}
    </div>
  );
}

export function PorCategoria({ c }) {
  const { ym, abrir } = useUI();
  const [tudo, setTudo] = useState(false); // em Dias: contar também contas fixas e parcelas
  const { cat, catm, vale, valem } = totaisPorCategoria(c); // contam também o que foi pago com vale
  const mesAnt = addM(ym, -1);
  const cAnt = calc(mesAnt);
  const ant = gastosDoMes(cAnt) + cAnt.vale > 0.004 ? totaisPorCategoria(cAnt).cat : null;
  const nomeAnt = MN[+mesAnt.split('-')[1] - 1].slice(0, 3).toLowerCase();
  // A que voltou inteira (estorno) sai da lista, a não ser que tenha limite
  const ck = Object.keys(cat).filter((k) => Math.abs(cat[k]) > 0.004 || limiteDe(k, ym)).sort((a, b) => cat[b] - cat[a]);
  const todas = !!(S.cl && S.cl.catall);
  const tipo = GRAFICOS.some(([k]) => k === S.grafCat) ? S.grafCat : 'barras';
  const total = gastosDoMes(c) + c.vale;
  const comVale = [...new Set(c.sp.filter((x) => !doBolso(x)).map((x) => x.pay))];
  const corVale = comVale.length ? acharVale(comVale[0]).c : '';
  const doVale = (v) => v > 0.004 && <span>{R(v)} {comVale.length > 1 ? 'nos vales' : 'no vale'}</span>;
  const dias = tipo === 'dias' ? gastosPorDia(ym, tudo) : null;
  // Base da porcentagem: o que entrou no mês. Se ainda não entrou nada, ou se os gastos
  // passaram do que entrou, usa o total de gastos (assim nunca passa de 100%). Com vale também:
  // o que ele pagou não veio do que entrou.
  const peloQueEntrou = !comVale.length && c.ent > 0.004 && c.ent >= total;
  const base = (peloQueEntrou ? c.ent : ck.reduce((s, k) => s + Math.max(0, cat[k]), 0)) || 1;

  // Limites: só na visão em barras. Categoria com limite aparece mesmo sem gasto no mês,
  // e a que está perto ou passou aparece mesmo fora das 5 maiores.
  const limites = limitesDoMes(ym, catm);
  const daqui = ym >= mesAtual();
  const mudarLimite = (k) => abrir(<LimiteCategoria c={k} />);
  const linhaLimite = (k) => {
    const lim = limiteDe(k, ym);
    const usado = catm[k] || 0;
    const outros = (cat[k] || 0) - usado;
    const s = situacaoLimite(usado, lim);
    return (
      <div key={k} className={'row lim' + (s.est === 'passou' ? ' passou' : '')}>
        <IconeCategoria c={k} />
        <div className="lim-c">
          <b className="lim-n" title={k}>{k}</b>
          {s.est && <span className={'bd ' + (s.est === 'passou' ? 'r' : 'y')}>{s.est === 'cheio' ? 'no limite' : s.est}</span>}
          <span className="v">{comSinal(usado)}{' '}
            {daqui ? <button type="button" className="lnk" title="Mudar o limite" onClick={() => mudarLimite(k)}>de {R(lim)}</button> : <small className="mu">de {R(lim)}</small>}
          </span>
          <Barra total={s.pct} vale={s.est !== 'passou' && usado > 0 && valem[k] ? (s.pct * valem[k]) / usado : 0} cor={corVale} />
          <div className="m">
            <span className="lim-s">{s.est === 'passou' ? 'passou ' + R(-s.resta) : 'restam ' + R(s.resta)}</span>
            {doVale(valem[k])}
            {outros > 0.004 && <span>{R(cat[k])} com a parte dos outros</span>}
            {ant && usado > 0.004 && <Variacao agora={cat[k]} antes={ant[k]} nomeAnt={nomeAnt} />}
          </div>
        </div>
      </div>
    );
  };
  const linha = (k) => limiteDe(k, ym) ? linhaLimite(k) : (
    <div key={k} className="row cat ci">
      <IconeCategoria c={k} />
      <div className="d">
        <b>{k}</b>
        <div className="m">
          {doVale(vale[k])}
          {cat[k] - catm[k] > 0.004 && <span>sua parte {R(catm[k])}</span>}
          {ant && <Variacao agora={cat[k]} antes={ant[k]} nomeAnt={nomeAnt} />}
          {daqui && k !== 'Sem categoria' && <button type="button" className="lnk" aria-label={'Definir limite para ' + k} onClick={() => mudarLimite(k)}>Definir limite</button>}
        </div>
      </div>
      <Barra total={Math.min(100, (cat[k] / base) * 100)} vale={((vale[k] || 0) / base) * 100} cor={corVale} />
      <span className="pcn">{cat[k] > -0.004 && Math.round((cat[k] / base) * 100) + '%'}</span>
      <span className={'v' + (cat[k] < -0.004 ? ' est-v' : '')}>{comSinal(cat[k])}</span>
    </div>
  );
  const verTodas = ck.length > 5 && (
    <button
      className="btn sm"
      style={{ marginTop: 8 }}
      onClick={() => {
        S.cl = S.cl || {};
        S.cl.catall = !S.cl.catall;
        commit();
      }}
    >
      {todas ? 'Ver só as 5 maiores' : 'Ver todas (' + ck.length + ')'}
    </button>
  );
  const visiveis = todas ? ck : ck.slice(0, 5);
  const barras = visiveis.concat(limites.filter((x) => !visiveis.includes(x.c) && (x.est || !(x.c in cat))).map((x) => x.c));

  let corpo;
  if (dias) corpo = <GastosPorDia key={ym} ym={ym} r={dias} tudo={tudo} setTudo={setTudo} />;
  else if (!ck.length && !limites.length) corpo = <Vazio>Ainda não há gastos neste mês. As categorias aparecem aqui conforme você lança.</Vazio>;
  else if (tipo === 'rosca') corpo = <Rosca cat={cat} ck={ck.filter((k) => cat[k] > 0.004)} total={total} />;
  else if (tipo === 'comparar') {
    const maior = Math.max(...visiveis.map((k) => Math.max(cat[k], (ant && ant[k]) || 0)), 1);
    corpo = (
      <>
        <div className="comp-leg">
          <span className="leg"><i className="este" />{MN[+ym.split('-')[1] - 1].toLowerCase()}</span>
          <span className="leg"><i className="ant" />{MN[+mesAnt.split('-')[1] - 1].toLowerCase()}{mesAnt < mesAtual() ? ' (fechado)' : ''}</span>
        </div>
        {!ant && <p className="mu" style={{ margin: '0 0 6px' }}>Não há gastos em {MN[+mesAnt.split('-')[1] - 1].toLowerCase()} para comparar.</p>}
        {visiveis.map((k) => (
          <div key={k} className="comp" title={k + ': ' + R(cat[k]) + (ant ? ' · antes ' + R(ant[k] || 0) : '')}>
            <IconeCategoria c={k} />
            <div>
              <div className="comp-l1"><b>{k}</b><span className="v">{comSinal(cat[k])}</span></div>
              <div className="comp-barras">
                <i className="este" style={{ width: (Math.max(0, cat[k]) / maior) * 100 + '%' }} />
                <i className="ant" style={{ width: (Math.max(0, (ant && ant[k]) || 0) / maior) * 100 + '%' }} />
              </div>
              {ant && <small><Variacao agora={cat[k]} antes={ant[k]} nomeAnt={nomeAnt} /></small>}
            </div>
          </div>
        ))}
        {verTodas}
      </>
    );
  } else
    corpo = (
      <>
        <p className="mu hd">
          {peloQueEntrou
            ? 'A barra mostra quanto do que entrou no mês foi para cada categoria.'
            : comVale.length
              ? 'A barra mostra a parte de cada categoria nos gastos.'
              : c.ent > 0.004
              ? 'Os gastos passaram do que entrou no mês, então a barra mostra a parte de cada categoria nos gastos.'
              : 'Ainda não entrou nada neste mês, então a barra mostra a parte de cada categoria nos gastos.'}
          {limites.length > 0 && ' Nas que têm limite, mostra quanto dele você já usou.'}
        </p>
        {comVale.length > 0 && (
          <div className="comp-leg">
            <span className="leg"><i style={{ background: 'var(--caramelo)' }} />seu dinheiro</span>
            <span className="leg"><i style={{ background: corVale }} />{comVale.length > 1 ? 'vales' : comVale[0]}</span>
          </div>
        )}
        {barras.map(linha)}
        {verTodas}
      </>
    );

  return (
    <Recolhivel id="sec-cat" chave="cat" titulo={dias ? <>Gastos por dia <span className="mu">{R(dias.total)}</span></> : <>Gastos por categoria / local <span className="mu">{R(total)}</span></>}>
      {(ck.length > 0 || dias) && (
        <div className="segc q4" role="group" aria-label="Como ver os gastos">
          {GRAFICOS.map(([k, rotulo]) => (
            <button
              key={k}
              type="button"
              className={tipo === k ? 'on' : ''}
              aria-pressed={tipo === k}
              onClick={() => {
                S.grafCat = k;
                commit();
              }}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}
      {corpo}
    </Recolhivel>
  );
}

/** Rosca: o peso de cada categoria no total gasto. Passar o mouse mostra o valor no meio. */
function Rosca({ cat, ck, total }) {
  const [foco, setFoco] = useState(-1);
  const fatias = ck.slice(0, MAX_FATIAS).map((k) => ({ k, v: cat[k] }));
  if (ck.length > MAX_FATIAS) {
    const resto = ck.slice(MAX_FATIAS);
    fatias.push({ k: 'Outras (' + resto.length + ')', v: sum(resto.map((k) => ({ v: cat[k] }))) });
  }
  const inteira = sum(fatias); // o total gasto, a não ser que uma categoria tenha ficado negativa (estorno)
  const r = 74; // anel mais fino que antes, para o valor caber no meio
  const C = 2 * Math.PI * r;
  const fol = fatias.length > 1 ? 3 : 0; // espaço entre as fatias
  let acc = 0;
  const pct = (v) => (inteira > 0 ? Math.round((v / inteira) * 100) : 0);
  const f = fatias[foco];
  return (
    <div className="rosca">
      <div className="rosca-g">
        <svg width="180" height="180" viewBox="0 0 200 200" role="img" aria-label={'Rosca dos gastos: ' + fatias.map((x) => x.k + ' ' + pct(x.v) + '%').join(', ')}>
          {fatias.map((x, i) => {
            const len = inteira > 0 ? (x.v / inteira) * C : 0;
            const el = (
              <circle
                key={x.k}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke={'var(--s' + (i + 1) + ')'}
                strokeWidth={foco === i ? 28 : 22}
                strokeDasharray={Math.max(0, len - fol) + ' ' + (C - Math.max(0, len - fol))}
                strokeDashoffset={-acc}
                transform="rotate(-90 100 100)"
                opacity={foco >= 0 && foco !== i ? 0.45 : 1}
                onMouseEnter={() => setFoco(i)}
                onMouseLeave={() => setFoco(-1)}
              />
            );
            acc += len;
            return el;
          })}
        </svg>
        <div className="rosca-meio" aria-live="polite">
          {f ? (
            <>
              <span>{f.k}</span>
              <b className={R(f.v).length > 11 ? 'longo' : undefined}>{R(f.v)}</b>
              <span>{pct(f.v)}% dos gastos</span>
            </>
          ) : (
            <>
              <span>gastou</span>
              <b className={R(total).length > 11 ? 'longo' : undefined}>{R(total)}</b>
            </>
          )}
        </div>
      </div>
      <ul className="rosca-leg">
        {fatias.map((x, i) => (
          <li key={x.k} className={foco === i ? 'on' : ''} onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(-1)}>
            <i style={{ background: 'var(--s' + (i + 1) + ')' }} />
            <span className="nm">{x.k}</span>
            <span className="pc">{pct(x.v)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

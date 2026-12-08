// Página "Mês": saldo, faturas, novo lançamento e as listas do mês.

import { S, commit } from '../lib/store.js';
import { calc, ovs } from '../lib/calc.js';
import { MN, R, addM, br, lbl, mesAtual, norm, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { PAGINAS_BLOQUEADAS } from '../config.js';
import { Recolhivel, Vazio } from '../ui/comuns.jsx';
import { ListaLancamentos, CabecalhoLista, Linha, ordenar } from '../ui/ListaLancamentos.jsx';
import { Divididos } from '../ui/Divididos.jsx';
import { NovoLancamento } from '../ui/NovoLancamento.jsx';
import { EditarDataRecebimento } from '../dialogos/Lancamentos.jsx';
import { entradaFixa } from '../lib/entradasFixas.js';
import Icone from '../ui/Icone.jsx';

function irPara(id) {
  const e = document.getElementById(id);
  if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function Mes() {
  const { ym, busca } = useUI();
  const c = calc(ym);
  // Busca: as listas mostram só o que combina com o texto (descrição, categoria ou pagamento).
  // Resumo, faturas, categorias e divididos continuam com o mês inteiro.
  const b = norm(busca);
  const buscando = !!b;
  const acha = (...txt) => !buscando || norm(txt.join(' ')).includes(b);
  const cf = {
    ...c,
    t: c.t.filter((x) => acha(x.d, x.c, x.pay)),
    recLst: c.recLst.filter((g) => acha(nomeRecebido(g), g.w, (g.nomes || []).join(' '))),
    dpx: c.dpx.filter((x) => acha(x.d)),
    dvPag: c.dvPag.filter((x) => acha('Pagamento para ' + x.pessoa)),
    prevLst: (c.prevLst || []).filter((p) => acha(p.d)),
  };
  const doTipo = (k) => cf.t.filter((x) => x.k === k && !x.par);
  const temParcelas = cf.t.some((x) => x.par && (x.k === 'fixo' || x.k === 'var'));
  const achados = cf.t.length + cf.recLst.length + cf.dvPag.length + cf.prevLst.length;
  const mostrar = (n) => !buscando || n > 0;

  return (
    <>
      <Resumo c={c} />
      {/* Duas colunas na janela larga: à esquerda o que se lança e as listas;
          à direita o que se acompanha. Na janela estreita vira uma coluna só,
          na ordem: vencimentos e faturas, listas, categorias e divididos. */}
      <div className="mes-grade">
      <div className="col-principal">
      <NovoLancamento key={ym} />
      <Busca achados={achados} />
      {mostrar(doTipo('in').length + cf.recLst.length + cf.prevLst.length) && <Entradas c={cf} doTipo={doTipo} />}
      {buscando ? (
        doTipo('inv').length > 0 && <div className="sec" id="sec-inv"><h2>Guardar e investir</h2><ListaLancamentos arr={doTipo('inv')} pb={1} /></div>
      ) : doTipo('inv').length ? (
        <div className="sec" id="sec-inv"><h2>Guardar e investir</h2><ListaLancamentos arr={doTipo('inv')} pb={1} /></div>
      ) : (
        <div className="sec" id="sec-inv" style={{ padding: '8px 14px' }}><span className="mu">Guardar e investir: nada neste mês</span></div>
      )}
      {mostrar(cf.dpx.length + cf.dvPag.length) && <PagamentosDividas c={cf} />}
      {mostrar(doTipo('fixo').length) && <Recolhivel chave="fixo" aberta={buscando} titulo={<>Gastos fixos <span className="mu">{R(sum(doTipo('fixo')))}</span></>}>
        <p className="mu hd">Contas que se repetem todo mês, como aluguel, luz, seguro e plano de saúde.</p>
        <ListaLancamentos arr={doTipo('fixo')} pb={2} vazio="Nenhum gasto fixo neste mês ainda. Aluguel, luz e plano de saúde entram aqui quando lançados como Gasto fixo." />
      </Recolhivel>}
      {mostrar(doTipo('var').length) && <Recolhivel chave="var" aberta={buscando} titulo={<>Gastos do dia a dia <span className="mu">{R(sum(doTipo('var')))}</span></>}>
        <p className="mu hd">Gastos variáveis do mês, como mercado, combustível e restaurantes. Lance aqui sempre que gastar.</p>
        <ListaLancamentos arr={doTipo('var')} pb={2} vazio="Por enquanto, está tranquilo por aqui. Lance um gasto em Novo lançamento para começar." />
      </Recolhivel>}
      {mostrar(temParcelas ? 1 : 0) && <Parcelados c={cf} aberta={buscando} />}
      </div>
      <div className="col-lado">
        <div className="lado-topo">
          <Vencimentos c={c} />
          <Faturas c={c} />
        </div>
        {!buscando && (
          <div className="lado-fim">
            <PorCategoria c={c} />
            <Divididos c={c} />
          </div>
        )}
      </div>
      </div>
    </>
  );
}

function Busca({ achados }) {
  const { busca, setBusca } = useUI();
  return (
    <div className="sec" style={{ padding: '10px 14px' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="search"
          aria-label="Buscar lançamento no mês"
          placeholder="Buscar no mês (descrição, categoria ou cartão)"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setBusca('')}
          style={{ flex: 1 }}
        />
        {busca && <button className="btn sm" onClick={() => setBusca('')}>Limpar</button>}
      </div>
      {norm(busca) && (
        <p className="mu" style={{ margin: '6px 0 0' }}>
          {achados ? (achados === 1 ? '1 item encontrado' : achados + ' itens encontrados') + '. "Gastos por categoria" e "Divididos" ficam escondidos durante a busca.' : 'Nada encontrado neste mês. Confira a escrita ou tente outra palavra.'}
        </p>
      )}
    </div>
  );
}

function Resumo({ c }) {
  const { ym } = useUI();
  const proj = c.saldo - c.emAberto;
  const mesAnt = addM(ym, -1);
  const gAtual = gastosDoMes(c);
  const gAnt = gastosDoMes(calc(mesAnt));
  const atual = mesAtual();

  let comparacao = null;
  if (gAnt > 0.004) {
    const nomeAnt = MN[+mesAnt.split('-')[1] - 1].toLowerCase();
    if (ym < atual) {
      const pct = ((gAtual - gAnt) / gAnt) * 100;
      comparacao = (
        <p style={{ margin: '10px 0 0' }}>
          Gastos do mês: <b>{R(gAtual)}</b>, <b>{Math.abs(pct) < 0.5 ? 'igual' : Math.round(Math.abs(pct)) + '% ' + (pct > 0 ? 'a mais' : 'a menos')}</b> que em {nomeAnt} ({R(gAnt)}).
        </p>
      );
    } else {
      comparacao = (
        <p style={{ margin: '10px 0 0' }}>
          Gastos {ym === atual ? 'do mês até agora' : 'já lançados'}: <b>{R(gAtual)}</b>. Em {nomeAnt}: <b>{R(gAnt)}</b>
          {mesAnt < atual ? ' (mês fechado)' : ''}. A comparação em porcentagem só aparece depois que o mês fecha.
        </p>
      );
    }
  }

  return (
    <div className="hero">
      {c.emAberto > 0.004 ? (
        <div className="sd">
          <div><small>Saldo hoje</small><div className="b2">{R(c.saldo)}</div></div>
          <div className="sd2" style={{ cursor: 'pointer' }} onClick={() => irPara('sec-fat')}>
            <small>Saldo se pagar as faturas em aberto ({R(c.emAberto)})</small>
            <div className="big" style={{ color: proj < 0 ? 'var(--rd)' : 'var(--tx)' }}>{R(proj)}</div>
          </div>
        </div>
      ) : (
        <>
          <small>Saldo atual de {MN[+ym.split('-')[1] - 1].toLowerCase()}</small>
          <div className="big">{R(c.saldo)}</div>
        </>
      )}
      <div className="g4">
        <div style={{ cursor: 'pointer' }} onClick={() => irPara('sec-in')}><b>{R(c.ent)}</b><span>Entradas</span></div>
        <div style={{ cursor: 'pointer' }} onClick={() => irPara('sec-fat')}><b>{R(c.out)}</b><span>Saídas pagas</span></div>
        <div style={{ cursor: 'pointer' }} onClick={() => irPara('sec-inv')}><b>{R(c.inv)}</b><span>Investido</span></div>
        <div style={{ cursor: 'pointer' }} onClick={() => irPara('sec-rec')}><b>{R(c.rec)}</b><span>Recebidos</span></div>
      </div>
      {c.prev > 0.004 && (
        <p style={{ margin: '10px 0 0', cursor: 'pointer' }} onClick={() => irPara('sec-in')}>
          Entradas previstas ainda não confirmadas: <b>{R(c.prev)}</b> ({c.prevLst.map((p) => p.d).join(', ')}). Contando com elas, o mês fecha com <b>{R(proj + c.prev)}</b>
          {c.emAberto > 0.004 ? ' depois de pagar as faturas' : ''}.
        </p>
      )}
      {proj < 0 && c.emAberto > 0.004 && (
        <p style={{ margin: '10px 0 0' }}><b>Atenção:</b> contando as faturas em aberto, o saldo fica negativo{c.prev > 0.004 ? ' até as entradas previstas chegarem' : ''}.</p>
      )}
      {comparacao}
    </div>
  );
}

function Vencimentos({ c }) {
  const { ym } = useUI();
  if (mesAtual() !== ym) return null;
  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const venc = [];
  S.cards.forEach((cd) => {
    if (!cd.vc || S.cp[ym + '|' + cd.n] || !(c.ct[cd.n] > 0)) return;
    const py = ym.split('-').map(Number);
    const dd = Math.min(cd.vc, new Date(py[0], py[1], 0).getDate());
    const due = new Date(py[0], py[1] - 1, dd);
    const dias = Math.round((due - t0) / 864e5);
    if (dias <= 7) venc.push({ n: cd.n, cor: cd.c, v: c.ct[cd.n], dias, dia: dd });
  });
  if (!venc.length) return null;
  venc.sort((a, b) => a.dias - b.dias);
  return (
    <div className="sec" id="sec-venc">
      <h2>Próximos vencimentos</h2>
      {venc.map((x) => (
        <div key={x.n} className="row c" style={{ '--c': x.cor }}>
          <div className="d">
            <b>{x.n}</b>
            <div className="m">
              <span>
                {x.dias < 0 ? 'venceu há ' + -x.dias + (x.dias === -1 ? ' dia' : ' dias') : x.dias === 0 ? 'vence hoje' : 'vence em ' + x.dias + (x.dias === 1 ? ' dia' : ' dias')} (dia {x.dia})
              </span>
            </div>
          </div>
          <span className="v" style={{ color: x.dias <= 3 ? 'var(--rd)' : 'var(--tx)' }}>{R(x.v)}</span>
        </div>
      ))}
    </div>
  );
}

function Faturas({ c }) {
  const { ym, setTab } = useUI();
  const dosOutros = (n) => sum(c.sp.filter((s) => s.pay === n).map((s) => ({ v: ovs(s) })));
  let total = 0;
  let pagas = 0;
  let outros = 0;
  S.cards.forEach((x) => {
    const v = c.ct[x.n] || 0;
    total += v;
    if (S.cp[ym + '|' + x.n]) pagas += v;
    outros += dosOutros(x.n);
  });
  const definir = <button type="button" className="lnk" onClick={() => setTab('cfg')}>definir</button>;

  return (
    <div className="sec" id="sec-fat">
      <h2>Faturas dos cartões</h2>
      {S.cards.map((cd) => {
        const n = cd.n;
        const o = dosOutros(n);
        const paga = !!S.cp[ym + '|' + n];
        return (
          <div key={n} className="row fat" style={{ '--c': cd.c }}>
            <input
              className="chk"
              type="checkbox"
              aria-label="Fatura paga"
              checked={paga}
              onChange={() => {
                S.cp[ym + '|' + n] = !S.cp[ym + '|' + n];
                commit();
              }}
            />
            <div className="d"><b>{n}</b><span className="fs">{paga ? 'paga' : 'em aberto'}</span></div>
            <div className="mt">
              <span className="fc">{cd.cl ? 'fecha dia ' + cd.cl : <>fecha: {definir}</>}</span>
              <span className="fc">{cd.vc ? 'vence dia ' + cd.vc : <>vence: {definir}</>}</span>
              <span className="fc">{o > 0 ? 'sua parte ' + R(c.ct[n] - o) : ''}</span>
            </div>
            <span className="v">{R(c.ct[n])}</span>
          </div>
        );
      })}
      <div className="row" style={{ borderTop: '3px solid var(--tx)' }}>
        <div className="d"><b>Total das faturas</b><div className="m"><span>pagas {R(pagas)}</span><span>em aberto {R(total - pagas)}</span></div></div>
        <span className="v">{R(total)}</span>
      </div>
      <div className="row">
        <div className="d"><b>Só a sua parte (sem o que é de outras pessoas)</b><div className="m"><span>o resto, {R(outros)}, é de quem dividiu com você</span></div></div>
        <span className="v">{R(total - outros)}</span>
      </div>
    </div>
  );
}

function Entradas({ c, doTipo }) {
  const { sort } = useUI();
  // Entradas lançadas e valores recebidos de outras pessoas, todos na mesma lista (e na mesma ordenação).
  const itens = doTipo('in')
    .map((t) => ({ id: t.id, t, d: t.d, date: t.date, v: t.v }))
    .concat(c.recLst.map((g) => ({ id: g.key, g, d: nomeRecebido(g), date: g.date || '', v: g.v })))
    .concat((c.prevLst || []).map((p) => ({ id: 'prev' + p.id, p, d: p.d, date: p.date, v: p.v })));
  return (
    <div className="sec" id="sec-in">
      <h2>Entradas</h2>
      {itens.length ? (
        <>
          <CabecalhoLista pb={1} />
          {ordenar(itens, sort).map((x) => (x.t ? <Linha key={x.id} t={x.t} s={1} /> : x.p ? <LinhaPrevista key={x.id} p={x.p} /> : <LinhaRecebido key={x.id} g={x.g} />))}
        </>
      ) : (
        <Vazio>Nenhuma entrada neste mês ainda. Lance o salário ou outro valor recebido em Novo lançamento.</Vazio>
      )}
    </div>
  );
}

/** Entrada fixa ainda não confirmada neste mês */
function LinhaPrevista({ p }) {
  const { abrir, toast } = useUI();
  const confirmar = () => {
    S.tx.push({ id: uid(), k: 'in', date: p.date, m: p.date.slice(0, 7), d: p.d, c: '', pay: '', par: '', v: p.v, paid: false, ef: p.id });
    commit();
    toast(p.d + ' confirmado nas Entradas. Se o valor veio diferente, ajuste no lápis.');
  };
  return (
    <div className="row t2 prev">
      <span className="n"><b>{p.d}</b><small>previsto · todo dia {p.dia} · ainda não confirmado</small></span>
      <div className="mt"><span className="dt">{br(p.date)}</span></div>
      <span className="v mu">{R(p.v)}</span>
      <span className="ac">
        <button className="x ed" aria-label="Confirmar recebimento" title="Confirmar que recebeu" onClick={confirmar}><Icone n="ok" /></button>
        <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled>+</button>
        <button className="x ed" aria-label="Pular ou parar de repetir" title="Não recebi / parar de repetir" onClick={() => abrir(<PularPrevista p={p} />)}><Icone n="pular" /></button>
      </span>
    </div>
  );
}

function PularPrevista({ p }) {
  const { fechar } = useUI();
  const mes = p.date.slice(0, 7);
  const pular = () => {
    S.entPulo = S.entPulo || {};
    S.entPulo[mes + '|' + p.id] = 1;
    commit();
    fechar();
  };
  const parar = () => {
    const e = entradaFixa(p.id);
    if (e) e.fim = addM(mes, -1);
    commit();
    fechar();
  };
  return (
    <Dialogo titulo={p.d} botoes={[['Pular só este mês', pular], ['Parar de repetir', parar]]}>
      <p className="mu">
        <b>Pular só este mês</b>: {p.d} some de {lbl(mes)} e volta a aparecer prevista no mês seguinte.
        <br />
        <b>Parar de repetir</b>: {p.d} deixa de aparecer prevista a partir de {lbl(mes)}. Os meses já confirmados não mudam.
      </p>
    </Dialogo>
  );
}

function nomeRecebido(g) {
  return g.as ? 'Assinaturas' : 'Recebido de ' + g.w;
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
        <button className="x ed" aria-label="Editar data" title="Editar data" onClick={() => abrir(<EditarDataRecebimento chave={g.key} />)}><Icone n="editar" /></button>
        <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled>+</button>
        <button
          className="x ed"
          aria-label="Desfazer recebimento"
          title="Desfazer recebimento"
          onClick={() =>
            ask('Desfazer este recebimento? O valor volta para "a receber" e sai das Entradas.', () => {
              S.rc[g.key] = false;
              if (S.rcMes) delete S.rcMes[g.key];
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

function PagamentosDividas({ c }) {
  const { sort } = useUI();
  if (!c.dpx.length && !c.dvPag.length) {
    return <div className="sec" style={{ padding: '8px 14px' }}><span className="mu">Pagamentos de dívidas: nenhum neste mês</span></div>;
  }
  // Lançamentos do tipo "pagamento de dívida" e pagamentos registrados na página Dívidas, na mesma lista.
  const itens = c.dpx
    .map((t) => ({ id: t.id, t, d: t.d, date: t.date, v: t.v }))
    .concat(c.dvPag.map((x) => ({ id: 'dv' + x.id, x, d: 'Pagamento para ' + x.pessoa, date: x.dt || '', v: x.v })));
  return (
    <div className="sec">
      <h2>Pagamentos de dívidas <span className="mu">{R(c.dvOut)} neste mês</span></h2>
      <p className="mu hd">Quanto você devolveu neste mês a quem te emprestou dinheiro.</p>
      <CabecalhoLista pb={1} />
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
      <span className="n"><b>Pagamento para {x.pessoa}</b><small>registrado em Dívidas</small></span>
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

function Parcelados({ c, aberta }) {
  const pa = c.t.filter((x) => x.par && (x.k === 'fixo' || x.k === 'var'));
  let falta = 0;
  pa.forEach((x) => {
    const q = x.par.split('/');
    falta += (q[1] - q[0]) * x.v;
  });
  return (
    <Recolhivel chave="parc" aberta={aberta} titulo={<>Gastos parcelados <span className="mu">{R(sum(pa))} neste mês</span></>}>
      <p className="mu hd">Compras divididas em parcelas no cartão. A parcela do mês aparece aqui e as próximas entram nos meses seguintes.</p>
      <ListaLancamentos arr={pa} pb={0} vazio="Nenhuma parcela neste mês. Para parcelar uma compra, use Mais opções no Novo lançamento." />
      {pa.length > 0 && <p className="mu" style={{ margin: '8px 0 0' }}>Ainda faltam {R(falta)} em parcelas depois deste mês.</p>}
    </Recolhivel>
  );
}

/** Gastos lançados + abatimentos que você marcou como gasto seu */
function gastosDoMes(c) {
  return sum(c.sp) + sum(c.abg);
}

/** Total por categoria (cat) e só a sua parte (catm) */
function totaisPorCategoria(c) {
  const cat = {};
  const catm = {};
  c.sp.forEach((x) => {
    const k = x.c || 'Sem categoria';
    cat[k] = (cat[k] || 0) + x.v;
    catm[k] = (catm[k] || 0) + x.v - ovs(x);
  });
  c.abg.forEach((x) => {
    const k = x.c || 'Sem categoria';
    cat[k] = (cat[k] || 0) + x.v;
    catm[k] = (catm[k] || 0) + x.v;
  });
  return { cat, catm };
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

function PorCategoria({ c }) {
  const { ym } = useUI();
  const { cat, catm } = totaisPorCategoria(c);
  const mesAnt = addM(ym, -1);
  const cAnt = calc(mesAnt);
  const ant = gastosDoMes(cAnt) > 0.004 ? totaisPorCategoria(cAnt).cat : null;
  const nomeAnt = MN[+mesAnt.split('-')[1] - 1].slice(0, 3).toLowerCase();
  const ck = Object.keys(cat).sort((a, b) => cat[b] - cat[a]);
  const renda = c.ent > 0 ? c.ent : 1;
  const todas = !!(S.cl && S.cl.catall);
  const linha = (k) => (
    <div key={k} className="row cat">
      <div className="d">
        <b>{k}</b>
        {(cat[k] - catm[k] > 0.004 || ant) && (
          <div className="m">
            {cat[k] - catm[k] > 0.004 && <span>sua parte {R(catm[k])}</span>}
            {ant && <Variacao agora={cat[k]} antes={ant[k]} nomeAnt={nomeAnt} />}
          </div>
        )}
      </div>
      <div className="bar cb"><i style={{ width: Math.min(100, (cat[k] / renda) * 100) + '%' }} /></div>
      <span className="pcn">{Math.round((cat[k] / renda) * 100)}%</span>
      <span className="v">{R(cat[k])}</span>
    </div>
  );
  return (
    <Recolhivel chave="cat" titulo={<>Gastos por categoria / local <span className="mu">{R(gastosDoMes(c))}</span></>}>
      <p className="mu hd">A barra mostra quanto da sua renda do mês foi parar em cada categoria.</p>
      {ck.length ? (
        <>
          {ck.slice(0, 5).map(linha)}
          {ck.length > 5 && (
            <>
              {todas && <div>{ck.slice(5).map(linha)}</div>}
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
            </>
          )}
        </>
      ) : (
        <Vazio>Ainda não há gastos neste mês. As categorias aparecem aqui conforme você lança.</Vazio>
      )}
    </Recolhivel>
  );
}

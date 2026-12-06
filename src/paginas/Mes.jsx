// Página "Mês": saldo, faturas, novo lançamento e as listas do mês.

import { S, commit } from '../lib/store.js';
import { calc, ofs, ovs, pc } from '../lib/calc.js';
import { MN, R, addM, br, hoje, mesAtual, sum } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { Recolhivel } from '../ui/comuns.jsx';
import { ListaLancamentos, CabecalhoLista } from '../ui/ListaLancamentos.jsx';
import { NovoLancamento } from '../ui/NovoLancamento.jsx';
import { EditarDataRecebimento } from '../dialogos/Lancamentos.jsx';

function irPara(id) {
  const e = document.getElementById(id);
  if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function Mes() {
  const { ym } = useUI();
  const c = calc(ym);
  const doTipo = (k) => c.t.filter((x) => x.k === k && !x.par);

  return (
    <>
      <Resumo c={c} />
      <Vencimentos c={c} />
      <Faturas c={c} />
      <NovoLancamento key={ym} />
      <Entradas c={c} doTipo={doTipo} />
      {doTipo('inv').length ? (
        <div className="sec" id="sec-inv"><h2>Guardar e investir</h2><ListaLancamentos arr={doTipo('inv')} pb={1} /></div>
      ) : (
        <div className="sec" id="sec-inv" style={{ padding: '8px 14px' }}><span className="mu">Guardar e investir: nada neste mês</span></div>
      )}
      <PagamentosDividas c={c} />
      <Recolhivel chave="fixo" titulo={<>Gastos fixos <span className="mu">{R(sum(doTipo('fixo')))}</span></>}>
        <p className="mu hd">Contas que se repetem todo mês, como aluguel, luz, seguro e plano de saúde.</p>
        <ListaLancamentos arr={doTipo('fixo')} pb={2} vazio="Nenhum gasto fixo neste mês." />
      </Recolhivel>
      <Recolhivel chave="var" titulo={<>Gastos do dia a dia <span className="mu">{R(sum(doTipo('var')))}</span></>}>
        <p className="mu hd">Gastos variáveis do mês, como mercado, combustível e restaurantes. Lance aqui sempre que gastar.</p>
        <ListaLancamentos arr={doTipo('var')} pb={2} vazio="Nenhum gasto lançado neste mês." />
      </Recolhivel>
      <Parcelados c={c} />
      <PorCategoria c={c} />
      <Divididos c={c} />
    </>
  );
}

function Resumo({ c }) {
  const { ym } = useUI();
  const proj = c.saldo - c.emAberto;
  const mesAnt = addM(ym, -1);
  const gAtual = sum(c.sp);
  const gAnt = sum(calc(mesAnt).sp);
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
      {proj < 0 && c.emAberto > 0.004 && (
        <p style={{ margin: '10px 0 0' }}><b>Cuidado:</b> contando as faturas em aberto você ficaria no vermelho.</p>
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
  const entradas = doTipo('in');
  const recebidos = c.recLst.slice().sort((a, b) => ((a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : 0));
  return (
    <div className="sec" id="sec-in">
      <h2>Entradas</h2>
      {entradas.length ? <ListaLancamentos arr={entradas} pb={1} /> : recebidos.length ? <CabecalhoLista pb={1} /> : <div className="empty">Nenhuma entrada neste mês.</div>}
      {recebidos.map((g) => (
        <LinhaRecebido
          key={g.key}
          nome={g.as ? 'Assinaturas' : 'Recebido de ' + g.w}
          sub={g.as ? g.nomes.join(', ') + ' (' + g.w + ')' : 'divisão de gastos'}
          v={g.v}
          data={g.date}
          chave={g.key}
        />
      ))}
    </div>
  );
}

function LinhaRecebido({ nome, sub, v, data, chave }) {
  const { abrir, ask } = useUI();
  return (
    <div className="row t2">
      <span className="n"><b>{nome}</b><small>{sub}</small></span>
      <div className="mt"><span className="dt">{data ? br(data) : '—'}</span></div>
      <span className="v">{R(v)}</span>
      <span className="ac">
        <button className="x ed" aria-label="Editar data" title="Editar data" onClick={() => abrir(<EditarDataRecebimento chave={chave} />)}>✎</button>
        <button
          className="x"
          aria-label="Desfazer recebimento"
          title="Desfazer recebimento"
          onClick={() =>
            ask('Desfazer este recebimento? O valor volta para "a receber" e sai das Entradas.', () => {
              S.rc[chave] = false;
              commit();
            })
          }
        >
          ×
        </button>
      </span>
    </div>
  );
}

function PagamentosDividas({ c }) {
  if (!c.dpx.length && !c.dvPag.length) {
    return <div className="sec" style={{ padding: '8px 14px' }}><span className="mu">Pagamentos de dívidas: nenhum neste mês</span></div>;
  }
  return (
    <div className="sec">
      <h2>Pagamentos de dívidas <span className="mu">{R(c.dvOut)} neste mês</span></h2>
      <p className="mu hd">Quanto você devolveu neste mês a quem te emprestou dinheiro.</p>
      {c.dpx.length > 0 && <ListaLancamentos arr={c.dpx} pb={1} />}
      {c.dvPag.map((x) => (
        <div key={x.id} className="row">
          <div className="d"><b>Pagamento para {x.pessoa}</b><div className="m"><span>{br(x.dt)}</span></div></div>
          <span className="v">{R(x.v)}</span>
        </div>
      ))}
    </div>
  );
}

function Parcelados({ c }) {
  const pa = c.t.filter((x) => x.par && (x.k === 'fixo' || x.k === 'var'));
  let falta = 0;
  pa.forEach((x) => {
    const q = x.par.split('/');
    falta += (q[1] - q[0]) * x.v;
  });
  return (
    <Recolhivel chave="parc" titulo={<>Gastos parcelados <span className="mu">{R(sum(pa))} neste mês</span></>}>
      <p className="mu hd">Compras divididas em parcelas no cartão. A parcela do mês aparece aqui e as próximas entram nos meses seguintes.</p>
      <ListaLancamentos arr={pa} pb={0} vazio="Nenhuma parcela neste mês." />
      {pa.length > 0 && <p className="mu" style={{ margin: '8px 0 0' }}>Ainda faltam {R(falta)} em parcelas depois deste mês.</p>}
    </Recolhivel>
  );
}

function PorCategoria({ c }) {
  const cat = {};
  const catm = {};
  c.sp.forEach((x) => {
    const k = x.c || 'Sem categoria';
    cat[k] = (cat[k] || 0) + x.v;
    catm[k] = (catm[k] || 0) + x.v - ovs(x);
  });
  const ck = Object.keys(cat).sort((a, b) => cat[b] - cat[a]);
  const renda = c.ent > 0 ? c.ent : 1;
  const todas = !!(S.cl && S.cl.catall);
  const linha = (k) => (
    <div key={k} className="row cat">
      <div className="d">
        <b>{k}</b>
        {cat[k] - catm[k] > 0.004 && <div className="m"><span>sua parte {R(catm[k])}</span></div>}
      </div>
      <div className="bar cb"><i style={{ width: Math.min(100, (cat[k] / renda) * 100) + '%' }} /></div>
      <span className="pcn">{Math.round((cat[k] / renda) * 100)}%</span>
      <span className="v">{R(cat[k])}</span>
    </div>
  );
  return (
    <Recolhivel chave="cat" titulo={<>Gastos por categoria / local <span className="mu">{R(sum(c.sp))}</span></>}>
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
        <div className="empty">Sem gastos neste mês.</div>
      )}
    </Recolhivel>
  );
}

function Divididos({ c }) {
  const pessoas = Object.keys(c.oth);
  if (!pessoas.length) {
    return <div className="sec" id="sec-rec" style={{ padding: '8px 14px' }}><span className="mu">Divididos com outras pessoas: nada neste mês</span></div>;
  }
  const partes = [];
  c.sp.forEach((x) => ofs(x).forEach((o) => partes.push({ x, o })));
  return (
    <div className="sec" id="sec-rec">
      <h2>Divididos com outras pessoas <span className="mu">{R(c.rec + c.pen)} no mês</span></h2>
      {pessoas.map((w) => <DivididoPessoa key={w} c={c} partes={partes} w={w} />)}
    </div>
  );
}

function ItemDividido({ q }) {
  const cor = q.x.pay ? pc(q.x.pay) : '#94a3b8';
  return <span className="dvi" style={{ '--c': cor }}>{q.x.d}: {R(q.o.v)}</span>;
}

function DivididoPessoa({ c, partes, w }) {
  const { ym } = useUI();
  const it = partes.filter((q) => q.o.w === w);
  const manuais = it.filter((q) => !q.x.as);
  const deAssinaturas = it.filter((q) => q.x.as);
  const marcarManual = () => {
    const k = ym + '|' + w;
    S.rc[k] = S.rc[k] ? false : hoje();
    commit();
  };
  const marcarAssinatura = (aid) => {
    const k = ym + '|' + w + '|' + aid;
    S.rc[k] = S.rc[k] ? false : hoje();
    commit();
  };
  const recebidoTxt = (rc, verbo) => (rc ? verbo + ' (já entra nas Entradas)' : 'a receber');

  if (!deAssinaturas.length) {
    const rc = !!S.rc[ym + '|' + w];
    return (
      <div className="row">
        <input className="chk" type="checkbox" aria-label="Recebido" checked={rc} onChange={marcarManual} />
        <div className="d">
          <div className="nm"><b>{w}</b><span className="st">{recebidoTxt(rc, 'recebido')}</span></div>
          <div className="m">{manuais.map((q, i) => <ItemDividido key={i} q={q} />)}</div>
        </div>
        <span className="v">{R(c.oth[w])}</span>
      </div>
    );
  }

  const rcMan = !!S.rc[ym + '|' + w];
  return (
    <>
      <div className="row"><div className="d"><b>{w}</b></div><span className="v">{R(c.oth[w])}</span></div>
      {manuais.length > 0 && (
        <div className="row" style={{ paddingLeft: 14 }}>
          <input className="chk" type="checkbox" aria-label="Recebido" checked={rcMan} onChange={marcarManual} />
          <div className="d">
            <div className="m">{manuais.map((q, i) => <ItemDividido key={i} q={q} />)}</div>
            <div className="m"><span>{recebidoTxt(rcMan, 'recebido')}</span></div>
          </div>
          <span className="v">{R(sum(manuais.map((q) => ({ v: q.o.v }))))}</span>
        </div>
      )}
      {deAssinaturas.map((q) => {
        const rc = !!S.rc[ym + '|' + w + '|' + q.x.as];
        return (
          <div key={q.x.as} className="row" style={{ paddingLeft: 14 }}>
            <input className="chk" type="checkbox" aria-label="Repassou" checked={rc} onChange={() => marcarAssinatura(q.x.as)} />
            <div className="d">
              <div className="m"><span className="dvi" style={{ '--c': q.x.pay ? pc(q.x.pay) : '#94a3b8' }}>{q.x.d}</span></div>
              <div className="m"><span>{recebidoTxt(rc, 'repassou')}</span></div>
            </div>
            <span className="v">{R(q.o.v)}</span>
          </div>
        );
      })}
    </>
  );
}

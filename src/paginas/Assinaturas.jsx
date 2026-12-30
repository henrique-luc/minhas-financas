// Página "Assinaturas": Netflix, Spotify etc., quem paga cada mês e quem deve.
// Layout igual ao do Mês: resumo no topo, lista à esquerda, e à direita as
// cobranças do mês e quem te deve (parada ao rolar). Clicar numa assinatura
// abre o detalhe (rodízio, participantes e repasses do mês).

import { useState } from 'react';
import { CELULAR } from '../config.js';
import { S, commit, useDados } from '../lib/store.js';
import {
  aPeople, aReceber, asCalc, assinaturasNoAno, cfgFor, cobraEm, contrato, diaMes, ehAnual, mensagemCobranca, mesesTxt, mudancasPreco, nextCharge, pc, pnome,
  porNome, proxCobranca, repasse, respDe,
} from '../lib/calc.js';
import { desfazerPagamento, receber } from '../lib/recebidos.js';
import { CASH, MN, R, addM, az, hoje, lbl, mesAtual, sum } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Chip, Seta, TelaVazia } from '../ui/comuns.jsx';
import { FormAssinatura, EscolherResponsavel, ExcluirAssinatura, PausarAssinatura, MensagemCobranca } from '../dialogos/Assinaturas.jsx';
import { CobrarPessoa } from '../dialogos/Cobrar.jsx';
import Icone from '../ui/Icone.jsx';
import BotaoPrincipal from '../ui/BotaoPrincipal.jsx';

const mes3 = (m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase();
export const encerradaEm = (A, m) => !!(A.fim && m >= A.fim);

/** Dia em que cai no mês m (dia 31 vira o último dia em meses curtos) */
export function diaNoMes(dia, m) {
  const [y, mo] = m.split('-').map(Number);
  return Math.min(dia, new Date(y, mo, 0).getDate());
}

/** "amanhã", "em 3 dias", "já caiu no cartão"... (só faz sentido no mês atual) */
export function quando(A, ym) {
  const a = cfgFor(A, ym);
  if (!a.dia || ym !== mesAtual()) return null;
  const d = diaNoMes(a.dia, ym);
  const h = +hoje().slice(8);
  if (d < h && cobraEm(A, ym)) return a.cartao && !CASH.includes(a.cartao) ? { txt: 'já caiu no ' + a.cartao, curto: 'já caiu no cartão', passou: true } : { txt: 'já passou', passou: true };
  const n = nextCharge(a);
  if (!n) return null;
  if (n.dias === 0) return { txt: 'hoje', urg: true };
  if (n.dias === 1) return { txt: 'amanhã', urg: true };
  return { txt: 'em ' + n.dias + ' dias' };
}

export default function Assinaturas() {
  const { ym, abrir } = useUI();
  const nomeMes = MN[+ym.split('-')[1] - 1].toLowerCase();
  const cur = mesAtual();
  const ord = S.ordAssin || 'dia';
  const todas = (S.assin || []).filter((a) => a.ativo !== false);
  const dias = (a) => {
    const n = nextCharge(cfgFor(a, cur));
    return n ? n.dias : 999;
  };
  const A = todas.slice().sort((x, y) => {
    if (ord === 'dia') return dias(x) - dias(y) || az(x.n || '', y.n || '');
    return az(x.n || '', y.n || '') * (ord === 'za' ? -1 : 1);
  });

  if (!todas.length) {
    return (
      <TelaVazia sozinha rotulo="Minhas assinaturas" titulo="Nenhuma assinatura por aqui." botao="Cadastrar uma assinatura" aoClicar={() => abrir(<FormAssinatura />)}>
        Cadastre Netflix, Spotify, Prime Video e as outras. O Coffree mostra quanto você paga por mês e no ano, quando
        cada uma cobra e, se for dividida, quem já te repassou.
      </TelaVazia>
    );
  }

  let tot = 0;
  let sua = 0;
  let pen = 0;
  let rec = 0;
  let nRep = 0;
  let nRec = 0;
  let ativas = 0;
  let anuais = 0;
  A.forEach((a) => {
    const m = proxCobranca(a, ym); // nas anuais, a próxima vez que ela cobra
    if (encerradaEm(a, m)) return;
    ativas++;
    const r = asCalc(a, m);
    const anual = ehAnual(r.cfg);
    if (anual) anuais++;
    tot += r.cfg.v / (anual ? 12 : 1);
    sua += r.sua / (anual ? 12 : 1);
    if (m !== ym) return;
    r.os.forEach((o) => {
      const g = repasse(a, o.w, ym, o.v);
      nRep++;
      rec += g.v - g.aberto;
      pen += g.aberto;
      if (g.recebido) nRec++;
    });
  });

  const ordenar = (k) => {
    S.ordAssin = k === 'nome' ? (ord === 'az' ? 'za' : 'az') : 'dia';
    commit();
  };

  return (
    <>
      <section className="hero heroi" aria-label="Resumo das assinaturas">
        <div>
          <small>Você paga por mês, com a sua parte</small>
          <div className="big">{R(sua)}</div>
          <p className="apoio">
            {ativas === 1 ? '1 assinatura soma ' : ativas + ' assinaturas somam '}
            <b>{R(tot)}</b>{anuais > 0 && (anuais === 1 ? ', com a anual dividida por 12' : ', com as anuais divididas por 12')}.
          </p>
        </div>
        <div className="h-lado">
          <div className="g3">
            <div className="caixa"><b>{R(assinaturasNoAno(ym))}</b><span>Você paga no ano</span></div>
            {nRep > 0 && (
              <button type="button" onClick={() => document.getElementById('sec-deve')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                <b>{R(pen)}</b>
                <span>A receber em {nomeMes}</span>
                <small>{nRec} de {nRep} {nRep === 1 ? 'repasse' : 'repasses'}{rec > 0.004 ? ' · ' + R(rec) + ' já recebido' : ''}</small>
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="mes-grade">
        <div className="col-principal">
          <section className="sec">
            <div className="sec-top">
              <h2>Minhas assinaturas {ativas > 0 && <span className="tot-mu">{R(tot)}</span>}</h2>
            </div>
            <div className="row as th">
              <button type="button" className={'hs' + (ord !== 'dia' ? ' on' : '')} onClick={() => ordenar('nome')} title="Ordenar pelo nome">
                Assinatura{ord === 'az' ? ' ▲' : ord === 'za' ? ' ▼' : ''}
              </button>
              <button type="button" className={'hs' + (ord === 'dia' ? ' on' : '')} onClick={() => ordenar('dia')} title="Ordenar pela próxima cobrança">
                Cobra{ord === 'dia' ? ' ▲' : ''}
              </button>
              <span className="v">Sua parte</span>
              <span>{MN[+ym.split('-')[1] - 1]}</span>
              <span />
            </div>
            {A.map((a) => <LinhaAssinatura key={a.id} A={a} />)}
            <p className="mu" style={{ margin: '10px 0 0', fontSize: 'var(--t-apoio)' }}>Clique numa assinatura para ver o rodízio, os participantes e marcar quem repassou.</p>
          </section>
        </div>
        <div className="col-lado">
          <div className="col-rola">
            <div className="lado-fim">
              <Cobrancas A={A} />
              <QuemDeve />
            </div>
          </div>
        </div>
      </div>
      <BotaoPrincipal aoClicar={() => abrir(<FormAssinatura />)}>Nova assinatura</BotaoPrincipal>
    </>
  );
}

/** Situação do mês numa etiqueta curta */
function Situacao({ A, ym }) {
  const a = cfgFor(A, ym);
  const r = asCalc(A, ym);
  if (encerradaEm(A, ym)) return <span className="bd n">encerrada</span>;
  if (A.desde && ym < A.desde) return <span className="bd n">começa em {lbl(A.desde)}</span>;
  if (!cobraEm(A, ym)) return <span className="bd n">não cobra</span>;
  if (a.modo === 'rodizio') {
    if (!r.resp) return <span className="bd n">sem participantes</span>;
    if (r.resp === 'Eu') return <span className="bd n">{mes3(ym)}: você paga</span>;
    return repasse(A, r.resp, ym, a.v).recebido ? <span className="bd ok">{pnome(r.resp)} repassou</span> : <span className="bd rec">{pnome(r.resp)} a receber</span>;
  }
  if (a.modo === 'igual') {
    if (!r.os.length) return <span className="bd n">sem participantes</span>;
    const pend = r.os.filter((o) => !repasse(A, o.w, ym, o.v).recebido);
    if (!pend.length) return <span className="bd ok">todos repassaram</span>;
    return <span className="bd rec">{pend.length === 1 ? pnome(pend[0].w) + ' a receber' : pend.length + ' a receber'}</span>;
  }
  return <span className="bd n">só você</span>;
}

function descricaoModo(a) {
  const n = aPeople(a).length;
  if (a.modo === 'rodizio') return 'rodízio · ' + n + (n === 1 ? ' pessoa' : ' pessoas');
  if (a.modo === 'igual') return 'dividida · ' + n + (n === 1 ? ' pessoa' : ' pessoas');
  return 'só você';
}

/** Aumento de preço recente (nos últimos 3 meses até o mês aberto) */
export function aumentoRecente(A, ym) {
  const l = mudancasPreco(A).filter((x) => x.m && x.m <= ym && x.m > addM(ym, -3) && x.para > x.de + 0.004);
  return l[l.length - 1] || null;
}

function LinhaAssinatura({ A }) {
  const { ym, abrir } = useUI();
  const a = cfgFor(A, ym);
  const subiu = aumentoRecente(A, ym);
  const anual = ehAnual(a);
  const r = asCalc(A, proxCobranca(A, ym));
  const enc = encerradaEm(A, ym);
  const q = enc ? null : quando(A, ym);
  const detalhe = () => abrir(<DetalheAssinatura id={A.id} />);
  const parar = (f) => (e) => {
    e.stopPropagation();
    f();
  };
  const excluir = () => abrir(<ExcluirAssinatura id={A.id} />);
  return (
    <div
      className={'row as clica' + (enc ? ' enc' : '')}
      style={{ '--c': a.cartao ? pc(a.cartao) : 'transparent' }}
      role="button"
      tabIndex={0}
      aria-label={'Ver ' + A.n}
      onClick={detalhe}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          detalhe();
        }
      }}
    >
      <span className="n">
        <b>{A.n}{anual && <span className="tag">anual</span>}</b>
        <small>{descricaoModo(a)}</small>
        {subiu && <small className="subiu">subiu {R(subiu.para - subiu.de)} em {mes3(subiu.m)}</small>}
      </span>
      <span className="n">
        <b className="dia-c">{anual ? diaMes(a) : a.dia ? 'dia ' + a.dia : '—'}</b>
        {q && <small className={q.urg ? 'urg' : ''}>{q.curto || q.txt}</small>}
      </span>
      <span className="v sua">
        {enc ? '—' : R(r.sua)}
        {!enc && anual && <small>por ano</small>}
        {!enc && !anual && Math.abs(r.sua - a.v) > 0.004 && <small>de {R(a.v)}</small>}
      </span>
      <span><Situacao A={A} ym={ym} /></span>
      <span className="ac">
        <button className="x ed" aria-label="Editar" title="Editar" onClick={parar(() => abrir(<FormAssinatura id={A.id} />))}><Icone n="editar" /></button>
        <button className="x ed" aria-label="Pausar ou cancelar" title="Pausar ou cancelar" onClick={parar(() => abrir(<PausarAssinatura id={A.id} />))}><Icone n="pausa" /></button>
        <button className="x del" aria-label="Excluir" title="Excluir" onClick={parar(excluir)}><Icone n="excluir" /></button>
      </span>
    </div>
  );
}

/** Cobranças do mês em ordem de dia */
function Cobrancas({ A }) {
  const { ym } = useUI();
  const atual = ym === mesAtual();
  const l = A.filter((a) => !encerradaEm(a, ym) && !(a.desde && ym < a.desde) && cobraEm(a, ym))
    .map((a) => ({ A: a, c: cfgFor(a, ym) }))
    .sort((x, y) => (x.c.dia || 99) - (y.c.dia || 99));
  // A anual que cobra primeiro, das que não cobram neste mês
  const prox = A.filter((a) => !cobraEm(a, ym))
    .map((a) => ({ a, m: proxCobranca(a, ym), c: cfgFor(a, ym) }))
    .filter((x) => !encerradaEm(x.a, x.m))
    .sort((x, y) => (x.m < y.m ? -1 : x.m > y.m ? 1 : (x.c.dia || 99) - (y.c.dia || 99)))[0];
  if (!l.length && !prox) return null;
  return (
    <section className="sec" aria-label="Cobranças do mês">
      <div className="sec-top">
        <h2>Cobranças de {MN[+ym.split('-')[1] - 1].toLowerCase()}</h2>
        {atual && <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>hoje é dia {+hoje().slice(8)}</span>}
      </div>
      {l.map(({ A: a, c }) => {
        const q = quando(a, ym);
        const r = asCalc(a, ym);
        const sub = [q && (q.urg ? <b key="q" className="urg">{q.txt}</b> : q.txt), !q?.curto && c.cartao, c.modo === 'rodizio' && r.resp === 'Eu' ? 'você paga' : null].filter(Boolean);
        return (
          <div key={a.id} className={'cob' + (q && q.passou ? ' feito' : '')}>
            <span className="cob-d">{c.dia ? diaNoMes(c.dia, ym) : '—'}<small>{mes3(ym)}</small></span>
            <span className="cob-n">
              <b>{a.n}{ehAnual(c) && <span className="tag">anual</span>}</b>
              <small>{c.dia ? sub.map((x, i) => <span key={i}>{i > 0 && ' · '}{x}</span>) : 'sem dia definido'}</small>
            </span>
            <span className="v">{R(c.v)}</span>
          </div>
        );
      })}
      {!l.length && <p className="mu" style={{ margin: 0 }}>Nenhuma assinatura cobra neste mês.</p>}
      {prox && <p className="mu cob-prox">Próxima anual: <b className="tx">{prox.a.n}</b>, {diaMes(prox.c)}, {R(prox.c.v)}.</p>}
    </section>
  );
}

/** Quem te deve, somando assinaturas e gastos divididos de todos os meses até hoje */
function QuemDeve() {
  const { abrir } = useUI();
  const [aberto, setAberto] = useState({});
  const dv = aReceber();
  const quem = Object.keys(dv).sort((x, y) => dv[y].tot - dv[x].tot);
  if (!quem.length) return null;
  return (
    <section className="sec" id="sec-deve" aria-label="Quem te deve">
      <div className="sec-top">
        <h2>Quem te deve</h2>
        <span className="tot">{R(sum(quem.map((k) => ({ v: dv[k].tot }))))}</span>
      </div>
      <p className="mu hd">Assinaturas e gastos divididos ainda não marcados como recebidos, somando todos os meses.</p>
      {quem.map((w) => {
        const l = porNome(dv[w].it);
        const nomes = l.filter((g) => g.as);
        const resumo = [];
        if (dv[w].as) resumo.push((nomes.length === 1 ? nomes[0].n : nomes.length + ' assinaturas') + (dv[w].div ? ' ' + R(dv[w].as) : ''));
        if (dv[w].div) resumo.push('gastos divididos' + (dv[w].as ? ' ' + R(dv[w].div) : ''));
        resumo.push('desde ' + lbl(dv[w].it[0].m));
        const ab = !!aberto[w];
        return (
          <div key={w} className="deve">
            <div className="deve-l1">
              <button type="button" className="lnk-forte" aria-expanded={ab} onClick={() => setAberto((x) => ({ ...x, [w]: !x[w] }))}>
                <Seta fechado={!ab} />
                <span className="n"><b>{w}</b><small>{resumo.join(' · ')}</small></span>
              </button>
              <span className="v">{R(dv[w].tot)}</span>
              <button className="btn sm" onClick={() => abrir(<CobrarPessoa w={w} />)}>Cobrar</button>
            </div>
            {ab && (
              <div className="deve-det">
                {l.map((g) => (
                  <div key={g.n + (g.as ? '|as' : '')}>
                    <span><b>{g.n}</b> {mesesTxt(g.meses)}</span>
                    <span className="v">{R(g.v)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Detalhe de uma assinatura: dados, participantes, rodízio e repasses do mês */
export function DetalheAssinatura({ id }) {
  useDados(); // redesenha ao marcar um repasse
  const { ym, abrir } = useUI();
  const A = (S.assin || []).find((x) => x.id === id);
  if (!A) return null;
  const a = cfgFor(A, ym);
  const anual = ehAnual(a);
  const r = asCalc(A, proxCobranca(A, ym));
  const ppl = aPeople(a);
  const us = ppl.length;
  const extras = [];
  if (a.vagas) extras.push(us + ' de ' + a.vagas + ' vagas');
  extras.push(contrato(A, ym));
  const enc = encerradaEm(A, ym);
  return (
    <Dialogo
      titulo={A.n}
      cancelar="Fechar"
      botoes={[['Editar', () => abrir(<FormAssinatura id={A.id} />)]]}
      extra={['Pausar ou cancelar', () => abrir(<PausarAssinatura id={A.id} />)]}
    >
      <div className="det-as">
        <p style={{ margin: '0 0 12px' }}><b>{R(a.v)}</b> {anual ? <>por ano <span className="mu">({R(a.v / 12)} por mês)</span></> : 'por mês'}</p>
        <div className="dg">
          <div><small className="lb">Pagamento</small>{a.cartao ? <Chip n={a.cartao} /> : <span className="mu">definir em Editar</span>}</div>
          <div><small className="lb">Cobra</small><div>{anual ? diaMes(a) : a.dia ? 'dia ' + a.dia : '—'}</div></div>
          <div><small className="lb">Divisão</small><div>{a.modo === 'rodizio' ? 'Rodízio' : a.modo === 'igual' ? 'Dividir igual' : 'Só eu pago'}</div></div>
          <div>
            <small className="lb">{a.modo === 'rodizio' ? 'Cada um paga' : 'Por pessoa'}</small>
            <div>
              {a.modo === 'rodizio' && us > 0
                ? us === 1 ? R(a.v) + (anual ? ' todo ano' : ' todo mês') : R(a.v) + ' a cada ' + us + (anual ? ' anos' : ' meses')
                : a.modo === 'igual' && us > 0 ? R(a.v / us) : '—'}
            </div>
          </div>
        </div>
        <p className="mu dg-pe">{extras.join(' · ')}</p>
        <VagasLivres a={a} r={r} us={us} />
        <HistoricoPreco A={A} />
        {a.modo !== 'sozinho' && (
          <>
            <small className="lb">{a.modo === 'rodizio' ? 'Ordem do rodízio' : 'Participantes'}</small>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0 10px' }}>
              {ppl.length ? (
                ppl.map((n, i) => (
                  <span key={n} className="pessoa-chip">
                    {a.modo === 'rodizio' && <span className="mu">{i + 1}</span>}
                    {n === 'Eu' ? 'Você' : n}
                  </span>
                ))
              ) : (
                <span className="mu">Nenhum participante ainda. Adicione em Editar.</span>
              )}
            </div>
          </>
        )}
        {enc ? <div className="empty">Assinatura encerrada neste mês.</div> : <DetalheMes A={A} a={a} r={r} ppl={ppl} />}
        {CELULAR && <button type="button" className="btn c-apaga c-cheio" onClick={() => abrir(<ExcluirAssinatura id={A.id} />)}><Icone n="excluir" />Excluir assinatura</button>}
      </div>
    </Dialogo>
  );
}

function LinhaRepasse({ nome, texto, valor, aid }) {
  const { ym, abrir } = useUI();
  const A = S.assin.find((x) => x.id === aid);
  const g = repasse(A, nome, ym, valor);
  const rc = g.recebido;
  return (
    <div className="row rep">
      <input
        className="chk"
        type="checkbox"
        aria-label={nome + ' repassou'}
        checked={rc}
        onChange={() => {
          if (rc) g.pgs.forEach((p) => desfazerPagamento(g.key, p.id));
          else receber(g, ym);
          commit();
        }}
      />
      <div className="d">
        <b>{nome}</b>
        <div className="m"><span>{rc ? 'repassou (já entra nas Entradas)' : g.pgs.length ? 'repassou ' + R(g.pago) + ', falta ' + R(g.aberto) : texto}</span></div>
      </div>
      <span className="v">{R(valor)}</span>
      <button
        className="btn sm"
        onClick={() => {
          const t = A && mensagemCobranca(A, nome, ym);
          if (t) abrir(<MensagemCobranca texto={t} />);
        }}
      >
        Cobrar
      </button>
    </div>
  );
}

function DetalheMes({ A, a, r, ppl }) {
  const { ym, abrir } = useUI();
  const anual = ehAnual(a);
  const prox = proxCobranca(A, ym);
  let linhaDoTempo = null;
  if (a.modo === 'rodizio' && ppl.length) {
    let algumManual = false;
    const meses = [0, 1, 2, 3].map((i) => {
      const m = addM(prox, anual ? 12 * i : i);
      const quem = A.fim && m >= A.fim ? '' : respDe(A, m);
      const manual = A.resp && A.resp[m];
      const rotulo = anual ? m.slice(0, 4) : mes3(m) + (m.slice(0, 4) !== ym.slice(0, 4) ? '/' + m.slice(2, 4) : '');
      if (quem && manual) algumManual = true;
      return quem ? (
        <button key={m} className={i === 0 ? 'on' : ''} title="Clique para trocar o responsável" onClick={() => abrir(<EscolherResponsavel id={A.id} mes={m} />)}>
          <small>{rotulo}</small>
          <b>{quem === 'Eu' ? 'Você' : pnome(quem)}{manual ? ' •' : ''}</b>
        </button>
      ) : (
        <div key={m} className="off"><small>{rotulo}</small><b>—</b></div>
      );
    });
    linhaDoTempo = (
      <>
        <small className="lb">Quem paga nos próximos {anual ? 'anos' : 'meses'} ({CELULAR ? 'toque' : 'clique'} para trocar)</small>
        <div className="tl">{meses}</div>
        {algumManual && <small className="lb" style={{ marginTop: 2 }}>• definido manualmente</small>}
      </>
    );
  }

  if (prox !== ym) {
    return (
      <>
        {linhaDoTempo}
        <p className="mu" style={{ margin: '4px 0 0' }}>Não cobra em {MN[+ym.split('-')[1] - 1].toLowerCase()}. A próxima cobrança é em {lbl(prox)}.</p>
      </>
    );
  }

  let repasses = null;
  if (a.modo === 'rodizio' && r.resp && r.resp !== 'Eu') {
    repasses = <LinhaRepasse nome={r.resp} texto={'a receber · repassa ' + R(a.v) + ' neste mês'} valor={a.v} aid={A.id} />;
  } else if (a.modo === 'rodizio' && r.resp === 'Eu') {
    repasses = <p className="mu" style={{ margin: '4px 0 0' }}>Neste mês quem paga é você.</p>;
  } else if (a.modo === 'igual' && r.os.length) {
    repasses = (
      <>
        {r.os.map((o) => <LinhaRepasse key={o.w} nome={o.w} texto="a receber · marque quando pagar" valor={o.v} aid={A.id} />)}
        {ppl.indexOf('Eu') > -1 && (
          <div className="row rep"><span /><div className="d"><b>Você</b><div className="m"><span>sua parte</span></div></div><span className="v">{R(r.sua)}</span><span /></div>
        )}
      </>
    );
  }

  return (
    <>
      {linhaDoTempo}
      {repasses && (
        <>
          <h3 className="det-h">Repasse de {MN[+ym.split('-')[1] - 1].toLowerCase()}</h3>
          {repasses}
        </>
      )}
    </>
  );
}

/** "Com mais 1 pessoa, sua parte cai para..." quando sobram vagas no plano */
function VagasLivres({ a, r, us }) {
  const livres = (a.vagas || 0) - us;
  if (livres <= 0 || !(a.v > 0)) return null;
  const n = us + 1;
  const nova = a.v / n;
  const [cada, vez, vezes] = ehAnual(a) ? ['por ano', 'ano', 'anos'] : ['por mês', 'mês', 'meses'];
  let txt;
  if (a.modo === 'rodizio') txt = <>Com mais 1 pessoa no rodízio, você pagaria 1 {vez} a cada {n} {vezes} em vez de a cada {Math.max(us, 1)}: em média <b>{R(nova)}</b> {cada}.</>;
  else if (a.modo === 'igual') txt = <>Com mais 1 pessoa, sua parte cai de {R(r.sua)} para <b>{R(nova)}</b> {cada}{!ehAnual(a) && ' (' + R((r.sua - nova) * 12) + ' a menos no ano)'}.</>;
  else txt = <>Você paga sozinho um plano com {a.vagas} vagas. Dividindo com mais 1 pessoa, sua parte cairia para <b>{R(a.v / 2)}</b> {cada}.</>;
  return (
    <p className="dica-as">
      <b>{livres === 1 ? '1 vaga livre' : livres + ' vagas livres'}.</b> {txt}
    </p>
  );
}

/** Preços anteriores da assinatura, da mudança mais nova para a mais antiga */
function HistoricoPreco({ A }) {
  const l = mudancasPreco(A).filter((x) => x.m).reverse();
  if (!l.length) return null;
  return (
    <div style={{ margin: '0 0 10px' }}>
      <small className="lb">Mudanças de preço</small>
      {l.map((x) => {
        const d = x.para - x.de;
        const pct = x.de > 0 ? Math.round((d / x.de) * 100) : 0;
        return (
          <div key={x.m} className="preco-l">
            <span>{lbl(x.m)}</span>
            <span>{R(x.de)} → <b>{R(x.para)}</b></span>
            <span className={d > 0 ? 'urg' : 'mu'}>{d > 0 ? '+' : '−'}{R(Math.abs(d))} ({Math.abs(pct)}%)</span>
          </div>
        );
      })}
    </div>
  );
}

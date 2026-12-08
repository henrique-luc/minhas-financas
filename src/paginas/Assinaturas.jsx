// Página "Assinaturas": Netflix, Spotify etc., quem paga cada mês e quem deve.

import { S, commit } from '../lib/store.js';
import {
  aPeople, abatimentos, asCalc, cfgFor, chaveReceber, contrato, devidos, mensagemCobranca, mensagemCobrarTudo, nextCharge, pnome, porAssin, respDe,
} from '../lib/calc.js';
import { MN, R, addM, az, hoje, lbl, mesAtual, sum } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { Chip, Hero, Vazio } from '../ui/comuns.jsx';
import { FormAssinatura, EscolherResponsavel, PausarAssinatura, MensagemCobranca } from '../dialogos/Assinaturas.jsx';
import Icone from '../ui/Icone.jsx';

export default function Assinaturas() {
  const { ym, abrir } = useUI();
  const nomeMes = MN[+ym.split('-')[1] - 1].toLowerCase();
  const ordem = S.ordAssin === 'za' ? -1 : 1;
  const A = (S.assin || []).filter((a) => a.ativo !== false).sort((x, y) => az(x.n || '', y.n || '') * ordem);
  const cur = mesAtual();
  let tot = 0;
  let sua = 0;
  let rec = 0;
  let pen = 0;
  const avisos = [];
  A.forEach((a) => {
    if (!(a.fim && ym >= a.fim)) {
      const r = asCalc(a, ym);
      tot += r.cfg.v;
      sua += r.sua;
      r.os.forEach((o) => {
        const key = chaveReceber(ym, o.w, a.id);
        const v = Math.max(0, o.v - sum(abatimentos(key)));
        if (S.rc[key]) rec += v;
        else pen += v;
      });
    }
    if (!(a.fim && cur >= a.fim)) {
      const nc = nextCharge(cfgFor(a, cur));
      if (nc && nc.dias <= 7) {
        avisos.push(a.n + ' vence ' + (nc.dias === 0 ? 'hoje' : nc.dias === 1 ? 'amanhã' : 'em ' + nc.dias + ' dias') + ' (dia ' + cfgFor(a, cur).dia + ')');
      }
    }
  });
  const dv = devidos();
  const quemDeve = Object.keys(dv);

  return (
    <>
      <Hero
        titulo={'Assinaturas em ' + nomeMes}
        valor={R(tot)}
        itens={[['Sua parte', R(sua)], ['A receber', R(pen)], ['Recebido', R(rec)], ['Total no ano', R(tot * 12)]]}
      />
      {avisos.length > 0 && (
        <div className="sec">
          <h2>Avisos</h2>
          {avisos.map((x) => (
            <div key={x} className="row"><div className="d"><b style={{ whiteSpace: 'normal' }}>{x}</b></div></div>
          ))}
        </div>
      )}
      {quemDeve.length > 0 && (
        <div className="sec">
          <h2>Quem me deve <span className="mu">{R(sum(quemDeve.map((k) => ({ v: dv[k].tot }))))}</span></h2>
          <p className="mu hd">Repasses de assinaturas ainda não marcados como recebidos, somando todos os meses até hoje.</p>
          {quemDeve.map((w) => (
            <div key={w} className="row">
              <div className="d"><b>{w}</b><div className="m"><span>{porAssin(dv[w]).join('; ')}</span></div></div>
              <span className="v">{R(dv[w].tot)}</span>
              <button className="btn sm" onClick={() => abrir(<MensagemCobranca texto={mensagemCobrarTudo(w)} />)}>Cobrar</button>
            </div>
          ))}
        </div>
      )}
      <div className="top">
        <h2 style={{ margin: 0 }}>Minhas assinaturas <span className="mu">tudo o que se repete, em um só lugar</span></h2>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            className="btn sm"
            title="Mudar a ordem das assinaturas"
            onClick={() => {
              S.ordAssin = S.ordAssin === 'za' ? 'az' : 'za';
              commit();
            }}
          >
            {S.ordAssin === 'za' ? 'Z → A' : 'A → Z'}
          </button>
          <button className="btn pri" onClick={() => abrir(<FormAssinatura />)}>Nova assinatura</button>
        </span>
      </div>
      {A.length ? (
        A.map((a) => <CartaoAssinatura key={a.id} A={a} />)
      ) : (
        <Vazio cartao titulo="Nada por aqui. Bora passar um café?">Cadastre Netflix, Spotify, Prime Video e as outras para acompanhar quem paga.</Vazio>
      )}
    </>
  );
}

function Situacao({ A, a, r, encerrada }) {
  const { ym } = useUI();
  const mes = MN[+ym.split('-')[1] - 1];
  if (encerrada) return <span className="bd n">encerrada a partir de {lbl(A.fim)}</span>;
  if (a.modo === 'rodizio') {
    if (!r.resp) return <span className="bd n">{mes}: sem participantes</span>;
    if (r.resp === 'Eu') return <span className="bd n">{mes}: você paga</span>;
    return S.rc[ym + '|' + r.resp + '|' + A.id]
      ? <span className="bd g">{mes}: {pnome(r.resp)} repassou</span>
      : <span className="bd y">{mes}: {pnome(r.resp)}, a receber</span>;
  }
  if (a.modo === 'igual') {
    if (!r.os.length) return <span className="bd n">{mes}: dividida, sem participantes</span>;
    const pend = r.os.filter((o) => !S.rc[ym + '|' + o.w + '|' + A.id]).length;
    return pend
      ? <span className="bd y">{mes}: {pend}{pend === 1 ? ' pessoa a receber' : ' pessoas a receber'}</span>
      : <span className="bd g">{mes}: todos repassaram</span>;
  }
  return <span className="bd n">{mes}: só você paga</span>;
}

function LinhaRepasse({ nome, texto, valor, aid }) {
  const { ym, abrir } = useUI();
  const chave = ym + '|' + nome + '|' + aid;
  const rc = !!S.rc[chave];
  const A = S.assin.find((x) => x.id === aid);
  return (
    <div className="row">
      <input
        className="chk"
        type="checkbox"
        aria-label="Repassou"
        checked={rc}
        onChange={() => {
          S.rc[chave] = S.rc[chave] ? false : hoje();
          if (S.rcMes) delete S.rcMes[chave];
          commit();
        }}
      />
      <div className="d">
        <div className="nm"><b>{nome}</b><span className="st">{rc ? 'repassou (já entra nas Entradas)' : 'a receber'}</span></div>
        <div className="m"><span>{texto}</span></div>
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

function CartaoAssinatura({ A }) {
  const { ym, abrir, ask } = useUI();
  const a = cfgFor(A, ym);
  const r = asCalc(A, ym);
  const ppl = aPeople(a);
  const us = ppl.length;
  const aberto = !!(S.ao && S.ao[A.id]);
  const encerrada = !!(A.fim && ym >= A.fim);

  const alternar = () => {
    S.ao = S.ao || {};
    S.ao[A.id] = !S.ao[A.id];
    commit();
  };
  const parar = (f) => (e) => {
    e.stopPropagation();
    f();
  };
  const excluir = () =>
    ask('Excluir esta assinatura? Os meses que ela lança sozinha no Mês deixam de aparecer.', () => {
      S.assin = S.assin.filter((x) => x.id !== A.id);
      commit();
    });

  const extras = [];
  if (a.vagas) extras.push(us + ' de ' + a.vagas + ' vagas' + (a.vagas > us ? ' · ' + (a.vagas - us) + (a.vagas - us === 1 ? ' livre' : ' livres') : ''));
  extras.push(contrato(A, ym));

  return (
    <div className="sec" style={encerrada ? { opacity: 0.7 } : undefined}>
      <div className="top tg" style={{ marginBottom: 0 }} onClick={alternar}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0 }}>
            <span className="ar">{aberto ? '▼' : '▶'}</span> {A.n} <span className="mu">{R(a.v)} por mês</span>
          </h2>
          <div style={{ margin: '4px 0 0 1.1em', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Situacao A={A} a={a} r={r} encerrada={encerrada} />
            {A.desde && ym < A.desde && <span className="bd n">Ainda não lançada no Mês: começa em {lbl(A.desde)}</span>}
          </div>
        </div>
        <span style={{ whiteSpace: 'nowrap' }}>
          <button className="x ed" aria-label="Editar" title="Editar" onClick={parar(() => abrir(<FormAssinatura id={A.id} />))}><Icone n="editar" /></button>
          <button className="x ed" aria-label="Pausar ou cancelar" title="Pausar ou cancelar" onClick={parar(() => abrir(<PausarAssinatura id={A.id} />))}>⏸</button>
          <button className="x" aria-label="Excluir" title="Excluir" onClick={parar(excluir)}><Icone n="excluir" /></button>
        </span>
      </div>
      {aberto && (
        <div>
          <div style={{ height: 10 }} />
          <div className="dg">
            <div><small className="lb">Cartão</small>{a.cartao ? <Chip n={a.cartao} /> : <span className="mu">definir no lápis</span>}</div>
            <div><small className="lb">Cobra</small><div>{a.dia ? 'dia ' + a.dia : '—'}</div></div>
            <div><small className="lb">Divisão</small><div>{a.modo === 'rodizio' ? 'Rodízio' : a.modo === 'igual' ? 'Dividir igual' : 'Só eu pago'}</div></div>
            <div>
              <small className="lb">{a.modo === 'rodizio' ? 'Cada um paga' : 'Por pessoa'}</small>
              <div>
                {a.modo === 'rodizio' && us > 0
                  ? us === 1 ? R(a.v) + ' todo mês' : R(a.v) + ' a cada ' + us + ' meses'
                  : a.modo === 'igual' && us > 0 ? R(a.v / us) : '—'}
              </div>
            </div>
          </div>
          <div className="m" style={{ fontSize: 13, color: 'var(--mu)', display: 'flex', gap: '4px 12px', flexWrap: 'wrap', marginBottom: 8 }}>
            {extras.map((x) => <span key={x}>{x}</span>)}
          </div>
          {a.modo !== 'sozinho' && (
            <>
              <small className="lb">{a.modo === 'rodizio' ? 'Ordem do rodízio' : 'Participantes'}</small>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {ppl.length ? (
                  ppl.map((n, i) => (
                    <span key={n} className="chip" style={{ background: '#fff', color: 'var(--tx)' }}>
                      {a.modo === 'rodizio' && <><span style={{ color: 'var(--mu)' }}>{i + 1}</span> </>}
                      {n}
                    </span>
                  ))
                ) : (
                  <span className="mu">Nenhum participante ainda. Adicione no lápis.</span>
                )}
              </div>
            </>
          )}
          {encerrada ? <div className="empty">Assinatura encerrada neste mês.</div> : <DetalheMes A={A} a={a} r={r} ppl={ppl} />}
        </div>
      )}
    </div>
  );
}

function DetalheMes({ A, a, r, ppl }) {
  const { ym, abrir } = useUI();
  let linhaDoTempo = null;
  if (a.modo === 'rodizio' && ppl.length) {
    let algumManual = false;
    const meses = [0, 1, 2, 3].map((i) => {
      const m = addM(ym, i);
      const quem = A.fim && m >= A.fim ? '' : respDe(A, m);
      const manual = A.resp && A.resp[m];
      const rotulo = MN[+m.slice(5) - 1].slice(0, 3).toLowerCase() + (m.slice(0, 4) !== ym.slice(0, 4) ? '/' + m.slice(2, 4) : '');
      if (quem && manual) algumManual = true;
      return quem ? (
        <button key={m} className={i === 0 ? 'on' : ''} title="Tocar para trocar o responsável" onClick={() => abrir(<EscolherResponsavel id={A.id} mes={m} />)}>
          <small>{rotulo}</small>
          <b>{quem === 'Eu' ? 'Você' : pnome(quem)}{manual ? ' •' : ''}</b>
        </button>
      ) : (
        <div key={m} className="off"><small>{rotulo}</small><b>—</b></div>
      );
    });
    linhaDoTempo = (
      <>
        <small className="lb">Quem paga nos próximos meses (toque para trocar)</small>
        <div className="tl">{meses}</div>
        {algumManual && <small className="lb" style={{ marginTop: 2 }}>• definido manualmente</small>}
      </>
    );
  }

  let repasses = null;
  if (a.modo === 'rodizio' && r.resp && r.resp !== 'Eu') {
    repasses = <LinhaRepasse nome={r.resp} texto={'repassa ' + R(a.v) + ' neste mês'} valor={a.v} aid={A.id} />;
  } else if (a.modo === 'igual' && r.os.length) {
    repasses = (
      <>
        {r.os.map((o) => <LinhaRepasse key={o.w} nome={o.w} texto="paga a parte dela" valor={o.v} aid={A.id} />)}
        {ppl.indexOf('Eu') > -1 && (
          <div className="row"><div className="d"><b>Você</b><div className="m"><span>sua parte</span></div></div><span className="v">{R(r.sua)}</span></div>
        )}
      </>
    );
  }

  return (
    <>
      {linhaDoTempo}
      {repasses && (
        <>
          <h2 style={{ fontSize: 15, margin: '10px 0 2px' }}>Repasse de {MN[+ym.split('-')[1] - 1].toLowerCase()}</h2>
          {repasses}
        </>
      )}
    </>
  );
}

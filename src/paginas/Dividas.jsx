// Página "Dívidas": o que você deve a alguém. Três tipos: alguém te emprestou
// (vai pagando aos poucos), parcelado (empréstimo, financiamento, acordo) e
// alguém pagou por você. Layout igual ao das Assinaturas: resumo no topo, lista
// à esquerda e, à direita, os pagamentos do mês e as dívidas quitadas.

import { useState } from 'react';
import { S, commit, useDados } from '../lib/store.js';
import { parcelas } from '../lib/calc.js';
import {
  TIPOS, acertar, agendaMes, alternarAuto, antecipar, extrato, pagar, pagarProxima, quitada, quitadaEm, resumo, tipoDe, valorAcerto,
} from '../lib/dividas.js';
import { corPessoa, nomesPessoas } from '../lib/ajustes.js';
import { MN, R, addM, br, ev, hoje, lbl, mesAtual, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, Vazio } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const mes3 = (m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase();
const mesAno = (m) => (m ? mes3(m) + '/' + m.slice(0, 4) : '');
const rs = (v) => R(v).replace(/,00$/, '');

export default function Dividas() {
  const { ym, abrir } = useUI();
  const todas = S.dividas || [];
  const abertas = todas.filter((dv) => !quitada(dv));
  const quitadas = todas.filter((dv) => quitada(dv));
  const rr = abertas.map(resumo);
  const deve = sum(rr.map((r) => ({ v: r.saldo })));
  const total = sum(rr.map((r) => ({ v: r.total })));
  const pago = Math.max(0, total - deve);
  const pct = total > 0 ? Math.round((pago / total) * 100) : 0;
  const agenda = agendaMes(ym);
  const aPagar = sum(agenda.filter((x) => !x.feito));
  const nomeMes = MN[+ym.slice(5) - 1].toLowerCase();
  const prev = rr.map((r) => r.quita).filter(Boolean).sort();
  const semPrevL = abertas.filter((dv, i) => !rr[i].quita).map((dv) => dv.pessoa);
  const semPrev = semPrevL.length;

  return (
    <>
      {todas.length > 0 && (
        <section className="hero heroi" aria-label="Resumo das dívidas">
          <div>
            <small>{abertas.length ? 'Você ainda deve' : 'Você não deve nada'}</small>
            <div className="big">{R(deve)}</div>
            {abertas.length > 0 && (
              <div className="dv-hero-barra">
                <span className="dv-barra"><i style={{ width: pct + '%' }} /></span>
                <span>já pagou <b>{R(pago)}</b> de {R(total)} ({pct}%)</span>
              </div>
            )}
          </div>
          <div className="h-lado">
            <div className="g3">
              <div className="caixa">
                <b>{R(aPagar)}</b>
                <span>Para pagar em {nomeMes}</span>
                <small>{agenda.length ? agenda.filter((x) => x.feito).length + ' de ' + agenda.length + (agenda.length === 1 ? ' pagamento' : ' pagamentos') : 'nada marcado'}</small>
              </div>
              <div className="caixa">
                <b>{abertas.length ? (prev.length ? mesAno(prev[prev.length - 1]) : '—') : 'Tudo quitado'}</b>
                <span>{abertas.length ? 'Fica livre de tudo' : 'Parabéns!'}</span>
                <small>
                  {!abertas.length
                    ? quitadas.length + (quitadas.length === 1 ? ' dívida quitada' : ' dívidas quitadas')
                    : !prev.length
                      ? 'combine um valor por mês para prever'
                      : semPrev
                        ? 'sem contar ' + (semPrev <= 2 ? semPrevL.join(' e ') : semPrev + ' dívidas sem previsão')
                        : 'pagando o combinado todo mês'}
                </small>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="mes-grade">
        <div className="col-principal">
          <section className="sec">
            <div className="sec-top">
              <h2>Minhas dívidas {abertas.length > 0 && <span className="tot">{R(deve)}</span>}</h2>
            </div>
            {abertas.length ? (
              <>
                <div className="dv-l th">
                  <span>Dívida</span>
                  <span>Quanto já pagou</span>
                  <span className="v">Falta</span>
                  <span />
                </div>
                {abertas.map((dv) => <LinhaDivida key={dv.id} dv={dv} />)}
                <p className="mu" style={{ margin: '10px 0 0', fontSize: 13 }}>Clique numa dívida para ver o extrato, as parcelas e registrar pagamentos.</p>
              </>
            ) : (
              <Vazio titulo={todas.length ? 'Nenhuma dívida em aberto. Bora passar um café?' : 'Nada por aqui. Bora passar um café?'}>
                Anote o que você deve: um empréstimo da sua mãe, um financiamento parcelado, uma conta que alguém pagou por você.
              </Vazio>
            )}
          </section>
        </div>
        <div className="col-lado">
          <div className="lado-fim">
            <PagamentosMes agenda={agenda} />
            <Quitadas l={quitadas} />
          </div>
        </div>
      </div>
      <button type="button" className="btn pri fab" onClick={() => abrir(<FormDivida />)}>
        <Icone n="mais" tam={22} />
        Nova dívida
      </button>
    </>
  );
}

function descricao(dv, r) {
  if (r.tipo === 'parc') {
    const p = dv.parc;
    return p.n + 'x de ' + R(p.v) + (p.dia ? ' · dia ' + p.dia : '');
  }
  if (r.tipo === 'pagou') {
    const it = dv.itens.slice().sort((a, b) => ((a.dt || '') < (b.dt || '') ? -1 : 1));
    const nomes = it.map((i) => i.d).filter(Boolean);
    const dt = it.length ? it[it.length - 1].dt : '';
    return (nomes.length > 2 ? nomes.length + ' contas' : nomes.join(', ') || 'conta paga por ' + dv.pessoa) + (dt ? ' · ' + br(dt).slice(0, 5) : '');
  }
  const desde = dv.itens.map((i) => (i.dt || '').slice(0, 7)).filter(Boolean).sort()[0];
  return 'pegou ' + rs(r.total) + (desde ? ' desde ' + mesAno(desde) : '') + (dv.mensal > 0 ? ' · combinado ' + rs(dv.mensal) + '/mês' : '');
}

function progresso(dv, r) {
  if (r.tipo === 'parc') return parcelas(dv).filter((x) => x.pago).length + ' de ' + dv.parc.n + ' parcelas';
  if (r.pago <= 0.004) return 'nada ainda';
  return rs(r.pago) + ' de ' + rs(r.total);
}

function LinhaDivida({ dv }) {
  const { abrir, ask } = useUI();
  const r = resumo(dv);
  const cor = corPessoa(dv.pessoa);
  const detalhe = () => abrir(<DetalheDivida id={dv.id} />);
  const parar = (f) => (e) => {
    e.stopPropagation();
    f();
  };
  const excluir = () =>
    ask('Excluir esta dívida e todo o histórico dela? Os pagamentos dela saem do Mês.', () => {
      S.dividas = S.dividas.filter((d) => d.id !== dv.id);
      commit();
    });
  return (
    <>
      <div
        className="dv-l clica"
        style={{ '--c': cor }}
        role="button"
        tabIndex={0}
        aria-label={'Ver ' + dv.pessoa}
        onClick={detalhe}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            detalhe();
          }
        }}
      >
        <span className="n">
          <b>{dv.pessoa}<span className="dv-tipo">{TIPOS[r.tipo]}</span></b>
          <small>{descricao(dv, r)}</small>
        </span>
        <span className="dv-prog">
          <span className="dv-barra"><i style={{ width: r.pct + '%' }} /></span>
          <span>{progresso(dv, r)}</span>
        </span>
        <span className="v dv-falta">
          {R(r.saldo)}
          <small>{r.quita ? 'quita ' + mesAno(r.quita) : r.tipo === 'pagou' ? 'quando puder' : 'sem valor combinado'}</small>
        </span>
        <span className="ac">
          <button className="x ed" aria-label="Editar" title="Editar" onClick={parar(() => abrir(<FormDivida id={dv.id} />))}><Icone n="editar" /></button>
          <button className="x del" aria-label="Excluir" title="Excluir" onClick={parar(excluir)}><Icone n="excluir" /></button>
        </span>
      </div>
      <Acerto dv={dv} />
    </>
  );
}

/** "Fulano também te deve": paga só a diferença */
function Acerto({ dv }) {
  const { ym, ask, toast } = useUI();
  const a = valorAcerto(dv);
  if (a.v <= 0.004) return null;
  const saldo = resumo(dv).saldo;
  const resto = Math.max(0, saldo - a.v);
  const origem = [...new Set(a.l.map((x) => x.as || 'divididos'))];
  const fazer = () =>
    ask(
      'Acertar as contas com ' + dv.pessoa + '? ' + R(a.v) + ' do que ' + dv.pessoa + ' te deve é abatido desta dívida. Não entra nem sai dinheiro no Mês.',
      () => {
        acertar(dv, ym);
        commit();
        toast('Contas acertadas: ' + R(a.v) + ' abatidos.');
      }
    );
  return (
    <div className="dv-acerto">
      <Icone n="juntar" tam={16} />{' '}
      <b>{dv.pessoa} também te deve {R(a.deve)}</b> ({origem.length > 2 ? 'repasses e divididos' : origem.join(' e ')}).{' '}
      {resto > 0.004 ? (
        <>Dá para acertar as contas: você paga só <b>{R(resto)}</b> e as duas ficam {a.deve - a.v > 0.004 ? 'menores' : 'zeradas'}.</>
      ) : (
        <>Dá para acertar: a dívida zera e {dv.pessoa} ainda fica te devendo {R(a.deve - a.v)}.</>
      )}{' '}
      <button type="button" className="lnk-forte" onClick={fazer}>Acertar</button>
    </div>
  );
}

/** Pagamentos do mês aberto, em ordem de dia */
function PagamentosMes({ agenda }) {
  const { ym, toast } = useUI();
  if (!agenda.length) return null;
  const atual = ym === mesAtual();
  const hj = +hoje().slice(8);
  return (
    <section className="sec" aria-label="Pagamentos do mês">
      <div className="sec-top">
        <h2>Pagamentos de {MN[+ym.slice(5) - 1].toLowerCase()}</h2>
        {atual && <span className="mu" style={{ fontSize: 13 }}>hoje é dia {hj}</span>}
      </div>
      {agenda.map((it) => {
        const { dv } = it;
        const t = tipoDe(dv);
        let q = null;
        if (atual && it.dia && !it.feito) {
          const n = it.dia - hj;
          q = n < 0 ? <b className="urg">venceu dia {it.dia}</b> : n === 0 ? <b className="urg">hoje</b> : n === 1 ? <b className="urg">amanhã</b> : 'em ' + n + ' dias';
        }
        const sub = [
          it.feito ? 'pago' : q,
          t === 'parc' ? 'parcela ' + it.parcela + ' de ' + dv.parc.n : t === 'emp' ? 'combinado' : dv.itens.map((i) => i.d).filter(Boolean).slice(0, 2).join(', '),
        ].filter(Boolean);
        return (
          <div key={dv.id} className={'cob dv-pg' + (it.feito ? ' feito' : '')}>
            {it.dia ? <span className="cob-d">{it.dia}<small>{mes3(ym)}</small></span> : <span className="cob-d sem">sem<small>data</small></span>}
            <span className="cob-n">
              <b>{dv.pessoa}</b>
              <small>{sub.map((x, i) => <span key={i}>{i > 0 && ' · '}{x}</span>)}</small>
            </span>
            <span className="v">{R(it.v)}</span>
            {it.feito ? (
              <span className="dv-ok" title="Pago"><Icone n="ok" tam={18} /></span>
            ) : (
              <button
                className="btn sm"
                onClick={() => {
                  pagar(it, ym);
                  commit();
                  toast('Pagamento de ' + R(it.v) + ' registrado. Entra em Pagamentos de dívidas no Mês.');
                }}
              >
                Paguei
              </button>
            )}
          </div>
        );
      })}
      <p className="mu" style={{ margin: '8px 0 0', fontSize: 13 }}>"Paguei" registra o pagamento e ele entra em Pagamentos de dívidas no Mês.</p>
    </section>
  );
}

function Quitadas({ l }) {
  const { abrir } = useUI();
  if (!l.length) return null;
  const ano = mesAtual().slice(0, 4);
  const noAno = sum(l.filter((dv) => quitadaEm(dv).slice(0, 4) === ano).map((dv) => ({ v: resumo(dv).total })));
  return (
    <section className="sec" aria-label="Dívidas quitadas">
      <div className="sec-top">
        <h2>Quitadas</h2>
        {noAno > 0.004 && <span className="mu" style={{ fontSize: 13 }}>{R(noAno)} em {ano}</span>}
      </div>
      {l.map((dv) => {
        const r = resumo(dv);
        const em = quitadaEm(dv);
        return (
          <button type="button" key={dv.id} className="dv-quit" onClick={() => abrir(<DetalheDivida id={dv.id} />)}>
            <span className="dv-selo"><Icone n="ok" tam={14} /></span>
            <span className="cob-n">
              <b>{dv.pessoa}</b>
              <small>{r.tipo === 'parc' ? dv.parc.n + 'x de ' + R(dv.parc.v) : TIPOS[r.tipo]}{em ? ' · quitada em ' + mesAno(em) : ''}</small>
            </span>
            <span className="v">{R(r.total)}</span>
          </button>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

function DetalheDivida({ id }) {
  useDados();
  const dv = (S.dividas || []).find((x) => x.id === id);
  if (!dv) return null;
  return dv.parc ? <DetalheParcelado dv={dv} /> : <DetalheEmprestimo dv={dv} />;
}

function Numeros({ itens }) {
  return (
    <div className="dv-nums">
      {itens.map(([rot, v, sub, cls]) => (
        <div key={rot}>
          <span className="mu">{rot}</span>
          <b className={cls}>{v}</b>
          {sub && <small className="mu">{sub}</small>}
        </div>
      ))}
    </div>
  );
}

function DetalheEmprestimo({ dv }) {
  const { abrir, ask } = useUI();
  const r = resumo(dv);
  const volta = () => abrir(<DetalheDivida id={dv.id} />);
  const ext = extrato(dv);
  const remover = (x) =>
    ask(x.item ? 'Tirar "' + x.d + '" desta dívida?' : 'Excluir este pagamento? Ele sai do Mês também.', () => {
      if (x.item) dv.itens = dv.itens.filter((i) => i.id !== x.id);
      else dv.pagamentos = dv.pagamentos.filter((p) => p.id !== x.id);
      commit();
      volta();
    });
  const pagou = r.tipo === 'pagou';
  return (
    <Dialogo
      titulo={dv.pessoa}
      cancelar="Fechar"
      botoes={[
        ['Registrar pagamento', () => abrir(<NovoPagamento dv={dv} volta={volta} />)],
        [pagou ? 'Pagou mais uma' : 'Pegou mais', () => abrir(<MaisItem dv={dv} volta={volta} />)],
      ]}
      extra={['Editar', () => abrir(<FormDivida id={dv.id} volta={volta} />)]}
    >
      <div className="dv-det" style={{ '--c': corPessoa(dv.pessoa) }}>
        <span className="dv-tipo" style={{ marginLeft: 0 }}>{TIPOS[r.tipo]}</span>
        <Numeros itens={[[pagou ? 'Pagou por você' : 'Pegou', R(r.total)], ['Já pagou', R(r.pago), null, 'in'], ['Falta', R(r.saldo)]]} />
        <div className="dv-prog">
          <span className="dv-barra"><i style={{ width: r.pct + '%' }} /></span>
          <span>
            {dv.mensal > 0 ? (
              <>Combinado: <b>{R(dv.mensal)} por mês{dv.dia ? ', todo dia ' + dv.dia : ''}</b>.{r.quita ? ' Nesse ritmo, quita em ' + mesAno(r.quita) + '.' : ''}</>
            ) : r.saldo > 0.004 ? (
              pagou ? 'Devolva quando puder.' : 'Sem valor combinado por mês. Em "Editar" dá para combinar um e ver quando quita.'
            ) : (
              'Quitada. Parabéns!'
            )}
          </span>
        </div>
        <div className="det-h">Extrato</div>
        {ext.length ? (
          <div className="dv-ext">
            <span className="h1">Data</span><span className="h1">O quê</span><span className="h1 v">Valor</span><span className="h1 v">Falta</span><span className="h1" />
            {ext.map((x) => (
              <Linha key={x.id} x={x} remover={remover} />
            ))}
          </div>
        ) : (
          <div className="empty">Nada anotado ainda.</div>
        )}
      </div>
    </Dialogo>
  );
}

function Linha({ x, remover }) {
  return (
    <>
      <span>{x.dt ? br(x.dt).slice(0, 5) : '—'}</span>
      <span className="dv-ext-d">{x.d}</span>
      <span className={'v ' + (x.mais ? 'mais' : 'menos')}>{x.mais ? '+ ' : '− '}{R(x.v)}</span>
      <span className="v mu">{rs(x.s)}</span>
      <span><button className="x del" aria-label="Excluir" title="Excluir" onClick={() => remover(x)}><Icone n="excluir" tam={16} /></button></span>
    </>
  );
}

function DetalheParcelado({ dv }) {
  const { ym, abrir, ask, toast } = useUI();
  const p = dv.parc;
  const l = parcelas(dv);
  const r = resumo(dv);
  const pagas = l.filter((x) => x.pago).length;
  const prox = l.find((x) => !x.pago);
  const volta = () => abrir(<DetalheDivida id={dv.id} />);
  const reais = dv.pagamentos.slice().sort((a, b) => ((a.dt || '') < (b.dt || '') ? 1 : -1));
  const botoes = prox
    ? [
        ['Paguei a parcela ' + prox.i, () => {
          pagarProxima(dv, ym);
          commit();
          toast('Parcela ' + prox.i + ' registrada. Entra em Pagamentos de dívidas no Mês.');
        }],
        ['Antecipar parcelas', () => abrir(<Antecipar dv={dv} volta={volta} />)],
      ]
    : [];
  return (
    <Dialogo titulo={dv.pessoa} cancelar="Fechar" botoes={botoes} extra={['Editar', () => abrir(<FormDivida id={dv.id} volta={volta} />)]}>
      <div className="dv-det" style={{ '--c': corPessoa(dv.pessoa) }}>
        <span className="dv-tipo" style={{ marginLeft: 0 }}>parcelado</span>
        <Numeros
          itens={[
            ['Parcela', R(p.v), p.dia ? 'todo dia ' + p.dia : null],
            ['Já pagou', R(r.pago), pagas + ' de ' + p.n, 'in'],
            ['Falta', R(r.saldo), r.saldo > 0.004 ? (p.n - pagas) + (p.n - pagas === 1 ? ' parcela' : ' parcelas') + (r.quita ? ' · até ' + mesAno(r.quita) : '') : 'quitada'],
          ]}
        />
        <div className="det-h">Parcelas</div>
        <div className="dv-parcs">
          {l.map((x) => (
            <span key={x.i} className={x.pago ? 'ok' : prox && x.i === prox.i ? 'prox' : ''} title={x.pago === 'antes' ? 'paga antes de anotar aqui' : x.pago === 'auto' ? 'lançada sozinha' : x.pago ? 'paga' : 'em aberto'}>
              {x.i}<small>{mes3(x.m)}{x.m.slice(0, 4) !== p.ini.slice(0, 4) && x.m.slice(5) === '01' ? '/' + x.m.slice(2, 4) : ''}</small>
            </span>
          ))}
        </div>
        {p.pegou > 0 && (
          <p className="mu" style={{ margin: '8px 0 0' }}>
            Total pago no fim: {R(p.n * p.v)} (pegou {R(p.pegou)}{p.n * p.v - p.pegou > 0.004 ? ': ' + R(p.n * p.v - p.pegou) + ' de juros' : ''}).
          </p>
        )}
        <label className="dv-auto">
          <input
            type="checkbox"
            className="chk"
            checked={!!p.auto}
            onChange={() => {
              alternarAuto(dv);
              commit();
            }}
          />
          <span>
            <b>Lançar a parcela no Mês sozinha</b>
            <small className="mu">Todo mês a parcela entra em Pagamentos de dívidas{p.dia ? ' no dia ' + p.dia : ''}, como as assinaturas.</small>
          </span>
        </label>
        {reais.length > 0 && (
          <>
            <div className="det-h">Pagamentos registrados</div>
            {reais.map((pg) => (
              <div key={pg.id} className="dv-pgl">
                <span>{pg.dt ? br(pg.dt) : '—'}</span>
                <span className="mu">{(pg.ps || []).length > 1 ? pg.ps.length + ' parcelas antecipadas' : pg.ps && pg.ps[0] ? 'parcela de ' + mes3(pg.ps[0]) : 'pagamento'}</span>
                <span className="v">{R(pg.v)}</span>
                <button
                  className="x del"
                  aria-label="Excluir"
                  title="Excluir"
                  onClick={() =>
                    ask('Excluir este pagamento? Ele sai do Mês também e a parcela volta a ficar em aberto.', () => {
                      dv.pagamentos = dv.pagamentos.filter((x) => x.id !== pg.id);
                      commit();
                      volta();
                    })
                  }
                >
                  <Icone n="excluir" tam={16} />
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Janelas menores
// ---------------------------------------------------------------------------

function NovoPagamento({ dv, volta }) {
  const { ym, toast } = useUI();
  const r = resumo(dv);
  const sug = dv.mensal > 0 ? Math.min(dv.mensal, r.saldo) : r.saldo;
  const [v, setV] = useState(sug > 0 ? String(sug.toFixed(2)).replace('.', ',') : '');
  const [dt, setDt] = useState(ym === mesAtual() ? hoje() : ym + '-01');
  const registrar = () => {
    const valor = ev(v);
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    dv.pagamentos.push({ id: uid(), v: valor, dt: dt || hoje(), m: (dt || hoje()).slice(0, 7) });
    commit();
    volta();
  };
  return (
    <Dialogo titulo={'Pagamento para ' + dv.pessoa} botoes={[['Registrar', registrar]]}>
      <Campo rotulo="Valor pago (R$)" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <Campo rotulo="Data" type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
      <p className="mu" style={{ margin: 0 }}>Entra em Pagamentos de dívidas no Mês da data.</p>
    </Dialogo>
  );
}

function MaisItem({ dv, volta }) {
  const { toast } = useUI();
  const pagou = tipoDe(dv) === 'pagou';
  const [d, setD] = useState('');
  const [v, setV] = useState('');
  const [dt, setDt] = useState(hoje());
  const adicionar = () => {
    const valor = ev(v);
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    dv.itens.push({ id: uid(), d: d.trim() || (pagou ? 'Conta' : 'Empréstimo'), v: valor, dt: dt || hoje() });
    commit();
    volta();
  };
  return (
    <Dialogo titulo={pagou ? dv.pessoa + ' pagou mais uma' : 'Pegou mais com ' + dv.pessoa} botoes={[['Adicionar', adicionar]]}>
      <Campo rotulo="Quanto (R$)" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <Campo rotulo={pagou ? 'O quê' : 'Para quê (opcional)'} value={d} onChange={(e) => setD(e.target.value)} placeholder={pagou ? 'Ex.: ingresso do show' : 'Ex.: conserto do carro'} />
      <Campo rotulo="Quando" type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
    </Dialogo>
  );
}

function Antecipar({ dv, volta }) {
  const { ym, toast } = useUI();
  const abertas = parcelas(dv).filter((x) => !x.pago).length;
  const [k, setK] = useState(String(Math.min(abertas, 1)));
  const [v, setV] = useState('');
  const n = Math.max(1, Math.min(abertas, Math.floor(+k) || 0));
  const cheio = n * dv.parc.v;
  const fazer = () => {
    const valor = v.trim() ? ev(v) : cheio;
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    antecipar(dv, n, valor, ym);
    commit();
    volta();
  };
  return (
    <Dialogo titulo="Antecipar parcelas" botoes={[['Antecipar', fazer]]}>
      <p className="mu" style={{ marginTop: 0 }}>Paga as últimas parcelas de uma vez. Costuma ter desconto dos juros.</p>
      <Campo rotulo={'Quantas parcelas (de ' + abertas + ' em aberto)'} type="number" min="1" max={abertas} value={k} onChange={(e) => setK(e.target.value)} autoFocus />
      <Campo rotulo="Quanto pagou (R$)" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder={R(cheio) + ' sem desconto'} />
      {v.trim() && ev(v) < cheio - 0.004 && ev(v) > 0 && <p className="mu" style={{ margin: 0 }}>Desconto de <b>{R(cheio - ev(v))}</b>.</p>}
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Nova dívida / editar
// ---------------------------------------------------------------------------

const OPCOES = [
  ['emp', 'Alguém me emprestou', 'Mãe, amigo… Vai pagando aos poucos.'],
  ['parc', 'Parcelado', 'Empréstimo, financiamento, acordo: parcelas fixas.'],
  ['pagou', 'Pagou por mim', 'Alguém pagou uma conta sua e você devolve.'],
];

const num = (v) => (v > 0 ? String(Number(v.toFixed(2))).replace('.', ',') : '');

/** Parcelas com mês antes do mês atual (sugestão de "já pagas") */
function jaPassaram(ini, n) {
  if (!/^\d{4}-\d{2}$/.test(ini)) return 0;
  let k = 0;
  const cur = mesAtual();
  for (let i = 0; i < n; i++) if (addM(ini, i) < cur) k++;
  return k;
}

function FormDivida({ id, volta }) {
  const { fechar, toast } = useUI();
  const dv = id ? (S.dividas || []).find((x) => x.id === id) : null;
  const [tipo, setTipo] = useState(dv ? tipoDe(dv) : 'emp');
  const p0 = (dv && dv.parc) || {};
  const [nome, setNome] = useState(dv ? dv.pessoa : '');
  const [valor, setValor] = useState('');
  const [oque, setOque] = useState('');
  const [quando, setQuando] = useState(hoje());
  const [mensal, setMensal] = useState(dv ? num(dv.mensal || 0) : '');
  const [dia, setDia] = useState(dv ? String((dv.parc ? p0.dia : dv.dia) || '') : '');
  const [pv, setPv] = useState(num(p0.v || 0));
  const [pn, setPn] = useState(p0.n ? String(p0.n) : '');
  const [ini, setIni] = useState(p0.ini || mesAtual());
  const [antes, setAntes] = useState(p0.antes != null ? String(p0.antes) : '');
  const [pegou, setPegou] = useState(num(p0.pegou || 0));
  const [auto, setAuto] = useState(dv ? !!p0.auto : true);
  const nomes = nomesPessoas();
  const nParc = Math.floor(+pn) || 0;
  const sugAntes = jaPassaram(ini, nParc);

  const salvar = () => {
    const n = nome.trim();
    if (!n) {
      toast(tipo === 'parc' ? 'Dê um nome (ex.: Empréstimo Nubank).' : 'Informe o nome de quem ' + (tipo === 'pagou' ? 'pagou.' : 'emprestou.'));
      return;
    }
    const d = Math.max(0, Math.min(31, Math.floor(+dia) || 0)) || null;
    if (tipo === 'parc') {
      const v = ev(pv);
      if (!(v > 0) || !(nParc > 0) || nParc > 480) {
        toast('Informe o valor da parcela e quantas parcelas são.');
        return;
      }
      if (!/^\d{4}-\d{2}$/.test(ini)) {
        toast('Informe o mês da primeira parcela.');
        return;
      }
      const ant = Math.max(0, Math.min(nParc, antes.trim() === '' ? sugAntes : Math.floor(+antes) || 0));
      const parc = { n: nParc, v, ini, dia: d, antes: ant, auto, autoDesde: dv && dv.parc && dv.parc.auto && auto ? dv.parc.autoDesde : mesAtual() };
      const pg = ev(pegou);
      if (pg > 0) parc.pegou = pg;
      if (dv) {
        dv.pessoa = n;
        dv.parc = parc;
        dv.tipo = 'parc';
      } else S.dividas.push({ id: uid(), pessoa: n, tipo: 'parc', itens: [], pagamentos: [], parc });
    } else {
      const m = ev(mensal);
      if (dv) {
        dv.pessoa = n;
        dv.tipo = tipo;
        if (tipo === 'emp' && m > 0) {
          dv.mensal = m;
          dv.dia = d;
        } else {
          delete dv.mensal;
          delete dv.dia;
        }
      } else {
        const v = ev(valor);
        if (!(v > 0)) {
          toast('Informe quanto foi.');
          return;
        }
        const novo = { id: uid(), pessoa: n, tipo, itens: [{ id: uid(), d: oque.trim() || (tipo === 'pagou' ? 'Conta' : 'Empréstimo'), v, dt: quando || hoje() }], pagamentos: [] };
        if (tipo === 'emp' && m > 0) {
          novo.mensal = m;
          if (d) novo.dia = d;
        }
        S.dividas.push(novo);
      }
    }
    commit();
    if (volta) volta();
    else fechar();
  };

  const total = tipo === 'emp' ? (dv ? resumo(dv).saldo : ev(valor)) : 0;
  const m = ev(mensal);
  const meses = total > 0 && m > 0 ? Math.ceil(total / m - 1e-9) : 0;

  return (
    <Dialogo titulo={dv ? 'Editar dívida' : 'Nova dívida'} botoes={[[dv ? 'Salvar' : 'Anotar', salvar]]}>
      <div className="dv-form">
        {!dv && (
          <div className="dv-opt" role="radiogroup" aria-label="Tipo de dívida">
            {OPCOES.map(([k, t, s]) => (
              <button key={k} type="button" role="radio" aria-checked={tipo === k} className={tipo === k ? 'on' : ''} onClick={() => setTipo(k)}>
                <Icone n={k === 'emp' ? 'entrada' : k === 'parc' ? 'mes' : 'juntar'} tam={22} />
                <b>{t}</b>
                {s}
              </button>
            ))}
          </div>
        )}
        {tipo === 'parc' ? (
          <div className="dv-2">
            <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Empréstimo Nubank" autoFocus={!dv} />
            <Campo rotulo="Valor da parcela (R$)" inputMode="decimal" value={pv} onChange={(e) => setPv(e.target.value)} />
            <Campo rotulo="Quantas parcelas" type="number" min="1" value={pn} onChange={(e) => setPn(e.target.value)} />
            <Campo rotulo="Primeira parcela" type="month" value={ini} onChange={(e) => setIni(e.target.value)} />
            <Campo rotulo="Dia do pagamento" type="number" min="1" max="31" value={dia} onChange={(e) => setDia(e.target.value)} />
            <Campo rotulo="Quantas já pagou" type="number" min="0" value={antes} onChange={(e) => setAntes(e.target.value)} placeholder={String(sugAntes)} />
            <Campo rotulo="Quanto pegou (opcional, para ver os juros)" inputMode="decimal" value={pegou} onChange={(e) => setPegou(e.target.value)} />
          </div>
        ) : (
          <div className="dv-2">
            <label className="fl">
              {tipo === 'pagou' ? 'Quem pagou' : 'Quem emprestou'}
              <input value={nome} onChange={(e) => setNome(e.target.value)} list="dv-nomes" autoFocus={!dv} />
              <datalist id="dv-nomes">{nomes.map((x) => <option key={x} value={x} />)}</datalist>
            </label>
            {!dv && (
              <>
                <Campo rotulo="Quanto (R$)" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
                <Campo rotulo={tipo === 'pagou' ? 'O quê' : 'Para quê (opcional)'} value={oque} onChange={(e) => setOque(e.target.value)} placeholder={tipo === 'pagou' ? 'Ex.: ingresso do show' : 'Ex.: notebook'} />
                <Campo rotulo="Quando" type="date" value={quando} onChange={(e) => setQuando(e.target.value)} />
              </>
            )}
          </div>
        )}
        {tipo === 'emp' && (
          <div className="dv-comb">
            <b>Combinaram um valor por mês?</b>
            <small className="mu">Opcional. Ajuda a saber quando acaba e lembra você no dia.</small>
            <div className="dv-2">
              <Campo rotulo="Valor por mês (R$)" inputMode="decimal" value={mensal} onChange={(e) => setMensal(e.target.value)} />
              <Campo rotulo="Dia" type="number" min="1" max="31" value={dia} onChange={(e) => setDia(e.target.value)} />
            </div>
          </div>
        )}
        {tipo === 'emp' && meses > 0 && (
          <p className="mu" style={{ margin: 0 }}>Nesse ritmo, você quita em <b>{meses === 1 ? '1 mês' : meses + ' meses'}</b>.</p>
        )}
        {tipo === 'parc' && (
          <>
            <label className="dv-auto">
              <input type="checkbox" className="chk" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              <span>
                <b>Lançar a parcela no Mês sozinha</b>
                <small className="mu">A partir de {lbl(mesAtual()).toLowerCase()}, a parcela entra sozinha em Pagamentos de dívidas. Se você já lança a parcela no Mês à mão, deixe desligado.</small>
              </span>
            </label>
            {nParc > 0 && ev(pv) > 0 && (
              <p className="mu" style={{ margin: 0 }}>
                Total: <b>{R(nParc * ev(pv))}</b>, até {mesAno(addM(/^\d{4}-\d{2}$/.test(ini) ? ini : mesAtual(), nParc - 1))}.
              </p>
            )}
          </>
        )}
      </div>
    </Dialogo>
  );
}

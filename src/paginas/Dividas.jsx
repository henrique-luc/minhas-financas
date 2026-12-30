// Página "Dívidas": o que você deve a alguém. Três tipos: alguém te emprestou
// (vai pagando aos poucos), parcelado (empréstimo, financiamento, acordo) e
// alguém pagou por você. Layout igual ao das Assinaturas: resumo no topo, lista
// à esquerda e, à direita, os pagamentos do mês e as dívidas quitadas.

import { useState } from 'react';
import { CELULAR } from '../config.js';
import { S, commit, useDados } from '../lib/store.js';
import { parcelas } from '../lib/calc.js';
import {
  TIPOS, acertar, agendaMes, alternarAuto, antecipar, faltaItem, pagar, pagarProxima, quitada, quitadaEm, resumo, situacaoItens, tipoDe, valorAcerto,
} from '../lib/dividas.js';
import { corPessoa, nomesPessoas } from '../lib/ajustes.js';
import { MN, R, addM, arrumarData, br, ev, hoje, lbl, letraSobre, mesAtual, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, Seta, TelaVazia, Vazio } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';
import BotaoPrincipal from '../ui/BotaoPrincipal.jsx';

const mes3 = (m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase();
export const mesAno = (m) => (m ? mes3(m) + '/' + m.slice(0, 4) : '');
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
  const combinados = agenda.filter((x) => !x.livre);
  const aPagar = sum(combinados.filter((x) => !x.feito));
  const livres = sum(agenda.filter((x) => x.livre));
  const nomeMes = MN[+ym.slice(5) - 1].toLowerCase();
  const prev = rr.map((r) => r.quita).filter(Boolean).sort();
  const semPrevL = abertas.filter((dv, i) => !rr[i].quita).map((dv) => dv.pessoa);
  const semPrev = semPrevL.length;

  if (!todas.length) {
    return (
      <TelaVazia sozinha rotulo="Minhas dívidas" titulo="Nenhuma dívida anotada. Que bom!" botao="Anotar uma dívida" aoClicar={() => abrir(<FormDivida />)}>
        Se você deve algo, anote aqui: um empréstimo de alguém da família, um financiamento parcelado, uma conta que alguém
        pagou por você. O Coffree mostra quanto falta, o que pagar em cada mês e quando você fica livre.
      </TelaVazia>
    );
  }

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
                <small>
                  {combinados.length ? combinados.filter((x) => x.feito).length + ' de ' + combinados.length + (combinados.length === 1 ? ' pagamento' : ' pagamentos') : 'nada marcado'}
                  {livres > 0.004 && <> · fora {R(livres)} quando puder</>}
                </small>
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
              <h2>Minhas dívidas {abertas.length > 0 && <span className="tot-mu">{R(deve)}</span>}</h2>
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
                <p className="mu" style={{ margin: '10px 0 0', fontSize: 'var(--t-apoio)' }}>Clique numa dívida para ver os itens, as parcelas e registrar pagamentos.</p>
              </>
            ) : (
              <Vazio titulo="Tudo quitado. Agora o café desce leve.">
                Se aparecer outra, anote em + Nova dívida.
              </Vazio>
            )}
          </section>
        </div>
        <div className="col-lado">
          <div className="col-rola">
            <div className="lado-fim">
              <PagamentosMes agenda={agenda} />
              <Quitadas l={quitadas} />
            </div>
          </div>
        </div>
      </div>
      <BotaoPrincipal aoClicar={() => abrir(<FormDivida />)}>Nova dívida</BotaoPrincipal>
    </>
  );
}

export function descricao(dv, r) {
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

export function progresso(dv, r) {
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
  const excluir = () => excluirDivida(dv, ask);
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
export function Acerto({ dv }) {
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
        {atual && <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>hoje é dia {hj}</span>}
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
      <p className="mu" style={{ margin: '8px 0 0', fontSize: 'var(--t-apoio)' }}>"Paguei" registra o pagamento e ele entra em Pagamentos de dívidas no Mês.</p>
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
        {noAno > 0.004 && <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>{R(noAno)} em {ano}</span>}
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

/** No computador, o lixeiro fica na linha da lista; no celular, no fim da janela dela */
const excluirDivida = (dv, ask) =>
  ask('Excluir esta dívida e todo o histórico dela? Os pagamentos dela saem do Mês.', () => {
    S.dividas = S.dividas.filter((d) => d.id !== dv.id);
    commit();
  });

export function DetalheDivida({ id }) {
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
  const [ordem, setOrdem] = useState('data');
  const [verPagos, setVerPagos] = useState(false);
  const r = resumo(dv);
  const volta = () => abrir(<DetalheDivida id={dv.id} />);
  const sit = situacaoItens(dv);
  const abertos = sit.itens.filter((s) => s.falta > 0.004);
  if (ordem === 'menor') abertos.sort((a, b) => a.falta - b.falta);
  if (ordem === 'maior') abertos.sort((a, b) => b.falta - a.falta);
  const pagos = sit.itens.filter((s) => s.falta <= 0.004).reverse();
  const editar = (x) => abrir(<MaisItem dv={dv} volta={volta} item={x} />);
  const tirarItem = (x) =>
    ask('Tirar "' + x.d + '" desta dívida?', () => {
      dv.itens = dv.itens.filter((i) => i.id !== x.id);
      dv.pagamentos.forEach((p) => {
        if (p.it === x.id) delete p.it; // o que já foi pago dele vira pagamento avulso
      });
      commit();
      volta();
    });
  const pagar = (id) => abrir(<NovoPagamento dv={dv} volta={volta} item={id} />);
  const desfazer = (s) =>
    ask('Desfazer o pagamento de "' + s.x.d + '"? Ele volta para Falta pagar e o pagamento sai do Mês.', () => {
      dv.pagamentos = dv.pagamentos.filter((p) => p.it !== s.x.id);
      commit();
      volta();
    });
  const excluirAvulso = (p) =>
    ask('Excluir este pagamento de ' + R(p.v) + '? Ele sai do Mês também.', () => {
      dv.pagamentos = dv.pagamentos.filter((x) => x.id !== p.id);
      commit();
      volta();
    });
  const pagou = r.tipo === 'pagou';
  const totalPagos = sum(pagos.map((s) => ({ v: s.x.v })));
  return (
    <Dialogo
      titulo={dv.pessoa}
      cancelar="Fechar"
      botoes={[
        ['Registrar pagamento', () => abrir(<NovoPagamento dv={dv} volta={volta} />)],
        [pagou ? 'Pagou mais uma' : 'Pegou mais', () => abrir(<MaisItem dv={dv} volta={volta} />)],
      ]}
      extra={['Editar dívida', () => abrir(<FormDivida id={dv.id} volta={volta} />)]}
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
              pagou ? 'Devolva quando puder.' : 'Sem valor combinado por mês. Em "Editar dívida" dá para combinar um e ver quando quita.'
            ) : (
              'Quitada. Parabéns!'
            )}
          </span>
        </div>
        <div className="dv-caixa">
          <div className="dv-caixa-top">
            <h3>Falta pagar <span className="tot-mu">{R(r.saldo)}</span></h3>
            {abertos.length > 1 && (
              <label className="dv-ordem">
                Ordenar
                <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
                  <option value="data">na ordem em que anotei</option>
                  <option value="menor">menor valor primeiro</option>
                  <option value="maior">maior valor primeiro</option>
                </select>
              </label>
            )}
          </div>
          {abertos.length ? (
            abertos.map((s) => (
              <div key={s.x.id} className="dv-it">
                <span className="dv-it-d">
                  <b>{s.x.d}</b>
                  {s.pago > 0.004 ? (
                    <span className="dv-it-parte">
                      <span className="dv-barra"><i style={{ width: Math.round((s.pago / s.x.v) * 100) + '%' }} /></span>
                      <small>falta {R(s.falta)} de {R(s.x.v)}</small>
                    </span>
                  ) : (
                    <small>{s.x.dt ? 'anotado em ' + br(s.x.dt) : ''}</small>
                  )}
                </span>
                <span className="v">{R(s.falta)}</span>
                <button className="btn sm" title={'Registrar que você pagou ' + s.x.d} onClick={() => pagar(s.x.id)}>Paguei</button>
                <span className="ac">
                  <button className="x ed" aria-label={'Editar ' + s.x.d} title="Editar" onClick={() => editar(s.x)}><Icone n="editar" tam={16} /></button>
                  <button className="x del" aria-label={'Tirar ' + s.x.d} title="Tirar da dívida" onClick={() => tirarItem(s.x)}><Icone n="excluir" tam={16} /></button>
                </span>
              </div>
            ))
          ) : (
            <div className="empty">{dv.itens.length ? 'Tudo pago!' : 'Nada anotado ainda.'}</div>
          )}
        </div>

        {(pagos.length > 0 || sit.avulsos.length > 0) && (
          <div className="dv-caixa pagos">
            <button type="button" className="dv-caixa-top lnk-forte" aria-expanded={verPagos} onClick={() => setVerPagos((x) => !x)}>
              <Seta fechado={!verPagos} />
              <h3>
                Pagos <span className="tot-mu">{pagos.length === 1 ? '1 item' : pagos.length + ' itens'} · {R(totalPagos)}</span>
              </h3>
            </button>
            {verPagos && (
              <>
                {pagos.map((s) => (
                  <div key={s.x.id} className="dv-it pago">
                    <span className="dv-selo"><Icone n="ok" tam={14} /></span>
                    <span className="dv-it-d">
                      <b>{s.x.d}</b>
                      <small>
                        {s.quitadoEm ? 'pago em ' + br(s.quitadoEm) : 'pago'}
                        {s.avulso > 0.004 ? (s.proprio > 0.004 ? ' · parte com pagamento avulso' : ' · com pagamento avulso') : ''}
                      </small>
                    </span>
                    <span className="v">{R(s.x.v)}</span>
                    {s.proprio > 0.004 ? (
                      <button className="btn sm" title="Volta para Falta pagar" onClick={() => desfazer(s)}>Desfazer</button>
                    ) : (
                      <span />
                    )}
                    <span className="ac">
                      <button className="x ed" aria-label={'Editar ' + s.x.d} title="Editar" onClick={() => editar(s.x)}><Icone n="editar" tam={16} /></button>
                    </span>
                  </div>
                ))}
                {sit.avulsos.length > 0 && (
                  <div className="dv-avulsos">
                    <small className="mu">Pagamentos sem item escolhido (quitam os itens mais antigos primeiro):</small>
                    {sit.avulsos.map((p) => (
                      <div key={p.id} className="dv-pgl">
                        <span>{p.dt ? br(p.dt) : '—'}</span>
                        <span className="mu">{p.ac ? 'Acerto (' + dv.pessoa + ' te devia)' : 'Pagamento avulso'}</span>
                        <span className="v">{R(p.v)}</span>
                        <button className="x del" aria-label="Excluir" title="Excluir" onClick={() => excluirAvulso(p)}><Icone n="excluir" tam={16} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {CELULAR && <button type="button" className="btn c-apaga c-cheio" onClick={() => excluirDivida(dv, ask)}><Icone n="excluir" />Excluir dívida</button>}
      </div>
    </Dialogo>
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
    <Dialogo titulo={dv.pessoa} cancelar="Fechar" botoes={botoes} extra={['Editar dívida', () => abrir(<FormDivida id={dv.id} volta={volta} />)]}>
      <div className="dv-det" style={{ '--c': corPessoa(dv.pessoa), '--c-txt': letraSobre(corPessoa(dv.pessoa)) }}>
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
        {CELULAR && <button type="button" className="btn c-apaga c-cheio" onClick={() => excluirDivida(dv, ask)}><Icone n="excluir" />Excluir dívida</button>}
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Janelas menores
// ---------------------------------------------------------------------------

function NovoPagamento({ dv, volta, item = '' }) {
  const { ym, toast } = useUI();
  const r = resumo(dv);
  const abertos = dv.itens.filter((i) => faltaItem(dv, i) > 0.004 || i.id === item);
  const valorDe = (id) => {
    const i = dv.itens.find((x) => x.id === id);
    const sug = i ? faltaItem(dv, i) : dv.mensal > 0 ? Math.min(dv.mensal, r.saldo) : r.saldo;
    return sug > 0 ? String(sug.toFixed(2)).replace('.', ',') : '';
  };
  const [it, setIt] = useState(item);
  const [v, setV] = useState(valorDe(item));
  const [dt, setDt] = useState(ym === mesAtual() ? hoje() : ym + '-01');
  const registrar = () => {
    const valor = ev(v);
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    const data = dt ? arrumarData(dt) : hoje();
    if (!data) {
      toast('Confira o ano da data.');
      return;
    }
    const pg = { id: uid(), v: valor, dt: data, m: data.slice(0, 7) };
    if (it) pg.it = it;
    dv.pagamentos.push(pg);
    commit();
    volta();
  };
  return (
    <Dialogo titulo={'Pagamento para ' + dv.pessoa} botoes={[['Registrar', registrar]]}>
      {abertos.length > 0 && (
        <label className="fl">
          Pagou o quê
          <select
            value={it}
            onChange={(e) => {
              setIt(e.target.value);
              setV(valorDe(e.target.value));
            }}
          >
            <option value="">Um pouco da dívida (nenhum item em especial)</option>
            {abertos.map((i) => (
              <option key={i.id} value={i.id}>{i.d} (falta {R(faltaItem(dv, i))})</option>
            ))}
          </select>
        </label>
      )}
      <Campo rotulo="Valor pago (R$)" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <Campo rotulo="Data" type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
      <p className="mu" style={{ margin: 0 }}>Entra em Pagamentos de dívidas no Mês da data.</p>
    </Dialogo>
  );
}

/** Novo item da dívida ("Pegou mais") ou edição de um item que já existe */
function MaisItem({ dv, volta, item }) {
  const { toast } = useUI();
  const pagou = tipoDe(dv) === 'pagou';
  const [d, setD] = useState(item ? item.d || '' : '');
  const [v, setV] = useState(item ? String(item.v.toFixed(2)).replace('.', ',') : '');
  const [dt, setDt] = useState(item ? item.dt || hoje() : hoje());
  const adicionar = () => {
    const valor = ev(v);
    if (!(valor > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    const data = !dt ? hoje() : item && dt === item.dt ? dt : arrumarData(dt);
    if (!data) {
      toast('Confira o ano da data.');
      return;
    }
    const novo = { d: d.trim() || (pagou ? 'Conta' : 'Empréstimo'), v: valor, dt: data };
    if (item) Object.assign(item, novo);
    else dv.itens.push({ id: uid(), ...novo });
    commit();
    volta();
  };
  return (
    <Dialogo
      titulo={item ? 'Editar item' : pagou ? dv.pessoa + ' pagou mais uma' : 'Pegou mais com ' + dv.pessoa}
      botoes={[[item ? 'Salvar' : 'Adicionar', adicionar]]}
    >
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

export function FormDivida({ id, volta }) {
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
  const [iniCampo, setIni] = useState(p0.ini || mesAtual());
  const ini = arrumarData(iniCampo + '-01').slice(0, 7); // '' se o ano não fizer sentido
  const [antes, setAntes] = useState(p0.antes != null ? String(p0.antes) : '');
  const [pegou, setPegou] = useState(num(p0.pegou || 0));
  const [auto, setAuto] = useState(dv ? !!p0.auto : true);
  const nomes = nomesPessoas();
  const nParc = Math.floor(+pn) || 0;
  const sugAntes = ini ? jaPassaram(ini, nParc) : 0;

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
        toast(iniCampo ? 'Confira o ano da primeira parcela.' : 'Informe o mês da primeira parcela.');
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
        const data = quando ? arrumarData(quando) : hoje();
        if (!data) {
          toast('Confira o ano da data.');
          return;
        }
        const novo = { id: uid(), pessoa: n, tipo, itens: [{ id: uid(), d: oque.trim() || (tipo === 'pagou' ? 'Conta' : 'Empréstimo'), v, dt: data }], pagamentos: [] };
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
            <Campo rotulo="Primeira parcela" type="month" value={iniCampo} onChange={(e) => setIni(e.target.value)} />
            <Campo rotulo="Dia do pagamento" type="number" min="1" max="31" value={dia} onChange={(e) => setDia(e.target.value)} />
            <Campo rotulo="Quantas já pagou" type="number" min="0" value={antes} onChange={(e) => setAntes(e.target.value)} placeholder={String(sugAntes)} />
            <Campo rotulo="Quanto pegou (opcional)" ajuda="Para ver os juros." inputMode="decimal" value={pegou} onChange={(e) => setPegou(e.target.value)} />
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

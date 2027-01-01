// Página Agenda: o calendário do mês, o saldo do banco dia por dia e os lembretes.
// Contas em src/lib/agenda.js; lembretes em src/lib/lembretes.js.

import { useLayoutEffect, useRef, useState } from 'react';
import { S, commit } from '../lib/store.js';
import { agendaDoMes, proximaEntrada, proximos } from '../lib/agenda.js';
import { pagar } from '../lib/dividas.js';
import { confirmarPrevista } from '../lib/entradasFixas.js';
import { calc } from '../lib/calc.js';
import { faltam, marcarFeito, reabrir, somaDias } from '../lib/lembretes.js';
import { R, R0, br, diaNoMes, hoje, mesAtual, norm, nomeMes, sum } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import BotaoPrincipal from '../ui/BotaoPrincipal.jsx';
import { CorrigirConta } from '../ui/Conta.jsx';
import Icone from '../ui/Icone.jsx';
import { IconeCategoria } from '../ui/IconeCategoria.jsx';
import { PagarPrevisto } from '../ui/Previstos.jsx';
import { ContasQueSeRepetem } from '../dialogos/ContasQueSeRepetem.jsx';
import { GastoQueVem } from '../dialogos/GastoQueVem.jsx';
import { AdiarLembrete, FormLembrete, diaDaSemana } from '../dialogos/Lembrete.jsx';

const CABEM = 2; // itens que cabem em cada dia do calendário
const LISTA = 4; // próximos dias que aparecem sem pedir
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const mesMin = (m) => nomeMes(m).toLowerCase();
const curto = (dt) => diaDaSemana(dt).replace('-feira', '');
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);

export default function Agenda() {
  const { ym, abrir } = useUI();
  const r = agendaDoMes(ym);
  const [sel, setSel] = useState({ m: '', dia: 0 });
  const doDia = useRef(null);
  const atual = r.quando === 'atual';
  // Ao abrir: hoje; num outro mês, o primeiro dia com alguma coisa
  const primeiro = atual ? +hoje().slice(8) : (r.dias.find((d) => d.itens.some((x) => x.s !== 'info')) || r.dias[0]).dia;
  const dia = sel.m === ym ? Math.min(sel.dia, r.dias.length) : primeiro;
  const escolher = (d) => {
    setSel({ m: ym, dia: d });
    // Na janela estreita, o cartão do dia fica embaixo do calendário: vai até ele
    requestAnimationFrame(() => doDia.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  const dt = r.dias[dia - 1].dt;
  return (
    <>
      <Topo r={r} />
      <div className="agd-grade">
        <div className="agd-col">
          <Calendario r={r} dia={dia} escolher={escolher} />
          <div className="agd-so-estreita" ref={doDia}><DoDia r={r} dia={dia} /></div>
          {r.banco && <Banco r={r} dia={dia} escolher={escolher} />}
        </div>
        <div className="agd-col">
          <div className="agd-so-larga"><DoDia r={r} dia={dia} /></div>
          {atual && <ProximosDias r={r} />}
          {!atual && r.pessoas.length > 0 && <QuemVaiDever r={r} />}
          <SemDia r={r} />
        </div>
      </div>
      <BotaoPrincipal aoClicar={() => abrir(<FormLembrete dt={dt > hoje() ? dt : somaDias(hoje(), 1)} />)}>Novo lembrete</BotaoPrincipal>
    </>
  );
}

// ---------------------------------------------------------------------------
// Topo: o dia mais apertado. Tem a mesma altura em todos os meses e situações.
// ---------------------------------------------------------------------------

function Topo({ r }) {
  const { abrir } = useUI();
  const mes = mesMin(r.m);
  const passou = r.quando === 'passado';
  const futuro = r.quando === 'futuro';
  const nada = r.vazio && !(S.gasFixos || []).length && !(S.entFixas || []).length;
  if (nada && !passou) {
    return (
      <Faixa rotulo={'Agenda de ' + mes} titulo="Nada marcado ainda" frase="Marque aluguel, luz e internet uma vez, e elas aparecem aqui todo mês." botao="Marcar contas" aoClicar={() => abrir(<ContasQueSeRepetem />)} />
    );
  }
  const caixas = [
    [r.entra, passou ? 'entrou' : futuro ? 'deve entrar' : 'ainda entra', 'ent'],
    [r.sai, passou ? 'saiu' : 'contas a pagar'],
  ];
  if (!r.banco) {
    if (!S.contaOff && !(S.conta || []).length) {
      return <Faixa rotulo={'Agenda de ' + mes} titulo="Quanto você tem no banco hoje?" frase="Com isso, a Agenda mostra quanto deve ter em cada dia." botao="Informar saldo" aoClicar={() => abrir(<CorrigirConta />)} />;
    }
    const prox = passou ? null : r.dias.flatMap((d) => d.itens.filter((x) => x.b < 0 && d.dt >= hoje()).map((x) => ({ ...x, dia: d.dia })))[0];
    return (
      <section className="hero heroi agd-topo" aria-label={'Agenda de ' + mes}>
        <div>
          <small>{passou ? 'Saiu em ' + mes : 'Contas a pagar em ' + mes}</small>
          <div className="big">{R0(r.sai)}</div>
          <p className="apoio">{passou ? (r.antes ? 'O saldo no banco só começa a valer quando você informou.' : 'Conta tudo o que saiu do banco no mês.') : prox ? <>A próxima é <b>{prox.d}</b>, {prox.dt === hoje() ? 'hoje' : 'no dia ' + prox.dia}.</> : 'Nenhuma conta com dia marcado até o fim do mês.'}</p>
        </div>
        <Caixas l={caixas.slice(0, 1)} />
      </section>
    );
  }
  const { banco: b, pior } = r;
  const dt = diaNoMes(r.m, pior.dia);
  const ap = r.dias[pior.dia - 1].ap;
  const negativo = pior.v < -0.5;
  const entrada = passou ? null : proximaEntrada(r, pior.dia);
  const noDia = dt === hoje() ? 'É hoje' : (passou ? 'Foi n' : 'É n') + (/^(sábado|domingo)/.test(diaDaSemana(dt)) ? 'o ' : 'a ') + curto(dt) + ', dia ' + pior.dia;
  let rotulo = passou ? 'Dia com menos dinheiro em ' + mes : ap ? 'Dia mais apertado ' + (futuro ? 'de ' : 'até o fim de ') + mes : 'Nenhum dia apertado ' + (futuro ? 'em ' : 'até o fim de ') + mes;
  let frase = passou ? noDia + '.' : ap ? noDia + (entrada ? '. No dia ' + entrada.dia + ' entra ' + entrada.d + '.' : ', e nada mais deve entrar no mês.') : 'É o menor saldo do mês' + (dt === hoje() ? ', hoje.' : ', n' + (/^(sábado|domingo)/.test(diaDaSemana(dt)) ? 'o ' : 'a ') + curto(dt) + ', dia ' + pior.dia + '.');
  if (negativo && !passou) {
    const neg = r.dias.filter((d) => d.saldo < -0.5 && (futuro || d.dt >= hoje()));
    const [de, ate] = [neg[0].dia, neg[neg.length - 1].dia];
    rotulo = 'Vai faltar dinheiro em ' + mes;
    frase = (de === ate ? 'No dia ' + de : 'Do dia ' + de + (ate === r.dias.length ? ' até o fim do mês' : ' ao dia ' + ate)) + '. ' + (entrada && ate < r.dias.length ? 'No dia ' + entrada.dia + ' entra ' + entrada.d + '.' : 'Veja o que dá para adiar.');
  }
  const l = passou
    ? [[b.ini, 'começou com'], [b.fim, 'terminou com'], ...caixas]
    : [futuro ? [b.ini, 'deve começar com'] : [b.hoje, 'no banco hoje'], [b.fim, 'no fim de ' + mes], ...caixas];
  return (
    <section className="hero heroi agd-topo" aria-label={rotulo}>
      <div>
        <small>{rotulo}</small>
        <div className={'big' + (negativo ? ' neg' : '')}>{R0(pior.v)}</div>
        <p className="apoio">{frase}</p>
      </div>
      <Caixas l={l} />
    </section>
  );
}

function Caixas({ l }) {
  return (
    <div className="g3 agd-cx">
      {l.map(([v, t, cor]) => <div key={t} className="caixa"><b className={v < -0.5 ? 'neg' : cor}>{R0(v)}</b><span>{t}</span></div>)}
    </div>
  );
}

function Faixa({ rotulo, titulo, frase, botao, aoClicar }) {
  return (
    <section className="hero heroi agd-topo agd-faixa" aria-label={titulo}>
      <div>
        <small>{rotulo}</small>
        <h2>{titulo}</h2>
        <p className="apoio">{frase}</p>
      </div>
      <button type="button" className="btn" onClick={aoClicar}>{botao}</button>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Calendário
// ---------------------------------------------------------------------------

const FILTROS = [['', 'Tudo'], ['in', 'Vai entrar'], ['sai', 'Vai sair'], ['lem', 'Lembretes']];

function Calendario({ r, dia, escolher }) {
  const [filtro, setFiltro] = useState('');
  const hj = hoje();
  const antes = new Date(+r.m.slice(0, 4), +r.m.slice(5) - 1, 1).getDay(); // casas vazias antes do dia 1
  const passa = (x) => !filtro || (!x.feito && x.s === filtro);
  return (
    <section className="sec agd-cal" aria-label="Calendário">
      <div className="sec-top">
        <h2>Calendário</h2>
        <div className="filtros" role="group" aria-label="Mostrar">
          {FILTROS.map(([k, nome]) => (
            <button key={k} type="button" className={'filtro' + (filtro === k ? ' on' : '')} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>
              {k === 'lem' ? <Icone n="sino" /> : k ? <i className={k} /> : <Icone n="ok" />}{nome}
            </button>
          ))}
        </div>
      </div>
      <div className="agd-sem" aria-hidden="true">{SEMANA.map((x) => <span key={x}>{x}</span>)}</div>
      <div className="agd-dias">
        {r.dias.map((d) => {
          const l = d.itens.filter(passa);
          const eHoje = d.dt === hj;
          const cls = ['agd-d', d.dt < hj && 'foi', eHoje && 'hj', d.dia === dia && 'sel', d.ap && 'ap'].filter(Boolean).join(' ');
          return (
            <button
              key={d.dia}
              type="button"
              className={cls}
              style={d.dia === 1 && antes ? { gridColumnStart: antes + 1 } : undefined}
              aria-pressed={d.dia === dia}
              aria-label={(eHoje ? 'Hoje, dia ' : 'Dia ') + d.dia + ', ' + diaDaSemana(d.dt) + (l.length ? ': ' + l.map((x) => x.d + (x.feito ? ' (feito)' : '')).join(', ') : ': nada marcado') + (d.ap ? '. Apertado, com ' + R0(d.saldo) : '')}
              onClick={() => escolher(d.dia)}
            >
              <span className="num">{d.dia}{eHoje && <em className="h">hoje</em>}{l.length > CABEM && <em>+{l.length - CABEM}</em>}{d.ap && <i>{R0(d.saldo).replace('− ', '−')}</i>}</span>
              {l.slice(0, CABEM).map((x) => <Etiqueta key={x.id} x={x} />)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Etiqueta({ x }) {
  const icone = x.feito ? 'ok' : x.tipo === 'fatura' ? 'cartao' : x.s === 'lem' ? 'sino' : '';
  return <span className={'agd-e ' + (x.feito ? 'ok' : x.s)} title={x.d + (x.v ? ' · ' + R(x.v) : '')}>{icone && <Icone n={icone} tam={13} className="" />}<span>{x.d}</span></span>;
}

// ---------------------------------------------------------------------------
// O dia escolhido
// ---------------------------------------------------------------------------

function DoDia({ r, dia }) {
  const { abrir } = useUI();
  const d = r.dias[dia - 1];
  const eHoje = d.dt === hoje();
  const passou = d.dt < hoje();
  const l = eHoje ? r.atrasados.concat(d.itens) : d.itens;
  const saldo = d.saldo !== null && (eHoje ? 'Hoje deve terminar com ' : passou ? 'Terminou com ' : 'Deve terminar com ');
  return (
    <section className="sec agd-dia" aria-live="polite">
      <h2>{eHoje ? 'Hoje, ' + diaDaSemana(d.dt) + ', ' + dia : maiuscula(diaDaSemana(d.dt)) + ', ' + dia}</h2>
      {l.map((x) => <Item key={x.id} x={x} atrasado={r.atrasados.includes(x)} />)}
      {!l.length && <p className="mu agd-nada">{passou ? 'Nada marcado neste dia.' : 'Nada marcado para este dia.'}</p>}
      {(saldo || !passou) && (
        <div className="agd-pe">
          {saldo && <span>{saldo}<b className={d.saldo < -0.5 ? 'neg' : undefined}>{R0(d.saldo)}</b> no banco.</span>}
          {!passou && <button type="button" className="btn sm" onClick={() => abrir(<FormLembrete dt={d.dt} />)}><Icone n="mais" tam={16} /> Lembrete neste dia</button>}
        </div>
      )}
    </section>
  );
}

const ICONE = { fatura: 'cartao', entrada: 'entrada', vale: 'cartao', lem: 'sino', divida: 'dividas', assin: 'assinaturas', recebido: 'pessoas' };
const quandoFoi = (dt) => (faltam(dt) === -1 ? 'era ontem' : 'era dia ' + (dt.slice(0, 7) === mesAtual() ? +dt.slice(8) : br(dt)));

/** Uma linha com o que dá para fazer: Paguei, Chegou, Feito. Lembrete também se adia e muda. */
function Item({ x, atrasado }) {
  const { abrir, mudou, setTab, toast } = useUI();
  const bt = (rotulo, acao) => <button type="button" className="btn sm" onClick={acao}>{rotulo}</button>;
  const agora = (x.m || (x.dt || hoje()).slice(0, 7)) <= mesAtual(); // de um mês que ainda vem, só os lembretes têm botão
  const feito = () => {
    const volta = marcarFeito(x.x.id, x.x.vez);
    commit();
    mudou('“' + x.d + '” feito.', volta);
  };
  let botao = null;
  if (!x.feito && x.tipo === 'lem') {
    const p = x.v > 0 && calc(x.dt.slice(0, 7), true).gprevLst.find((g) => g.lem && g.lem.id === x.x.id && g.lem.vez === x.x.vez);
    botao = p ? bt('Paguei', () => abrir(<PagarPrevisto p={p} />)) : bt('Feito', feito);
  } else if (!x.feito && agora) {
    if (x.tipo === 'entrada') {
      botao = bt('Chegou', () => {
        const cedo = x.dt > hoje(); // chegou antes do dia: já está no banco hoje
        confirmarPrevista(x.p, cedo ? hoje() : undefined);
        commit();
        toast(x.d + ' confirmado nas Entradas' + (cedo ? ', com a data de hoje' : '') + '. Se o valor veio diferente, ajuste no lápis, no Mês.');
      });
    } else if (x.tipo === 'conta') botao = bt('Paguei', () => abrir(<PagarPrevisto p={x.p} />));
    else if (x.tipo === 'fatura' && x.s !== 'info') {
      botao = bt('Paguei', () => {
        const k = x.m + '|' + x.cartao;
        S.cp[k] = true;
        commit();
        mudou('Fatura do ' + x.cartao + ' marcada como paga.', () => {
          S.cp[k] = false;
          return true;
        });
      });
    } else if (x.tipo === 'divida' && !x.auto) {
      botao = x.antes ? bt('Ver', () => setTab('mae')) : bt('Paguei', () => {
        pagar(x.it, x.m);
        const pgs = x.it.dv.pagamentos;
        const pg = pgs[pgs.length - 1];
        commit();
        mudou('Pagamento de ' + R(x.v) + ' registrado.', () => {
          const i = pgs.indexOf(pg);
          if (i < 0) return false;
          pgs.splice(i, 1);
          return true;
        });
      });
    }
  }
  const det = x.tipo === 'lem' && !x.feito ? 'lembrete' + (x.x.av ? ', avisa ' + x.x.av + (x.x.av > 1 ? ' dias' : ' dia') + ' antes' : '') : x.det;
  return (
    <div className={'agd-i' + (x.feito ? ' feito' : '')}>
      {x.feito ? <span className="bic"><Icone n="ok" /></span> : x.p && x.p.c ? <IconeCategoria c={x.p.c} /> : <span className="bic"><Icone n={ICONE[x.tipo] || 'dividas'} /></span>}
      <span className="agd-n"><b>{x.d}</b><small className="mu">{atrasado && <span className="urg">{x.dt ? quandoFoi(x.dt) : 'atrasado'}</span>}{atrasado && ' · '}{det}</small></span>
      {x.v > 0 && <Valor x={x} />}
      {botao}
      {x.tipo === 'lem' && !x.feito && (
        <span className="agd-mais">
          <button type="button" className="lnk" onClick={() => abrir(<AdiarLembrete x={x.x} />)}>Adiar</button>
          <button type="button" className="lnk" onClick={() => abrir(<FormLembrete id={x.x.id} vez={x.x.vez} />)}>Mudar</button>
        </span>
      )}
      {x.tipo === 'lem' && x.feito && !x.x.t && <button type="button" className="lnk" onClick={() => { reabrir(x.x.id, x.x.vez); commit(); }}>Desfazer</button>}
      {x.tipo === 'conta' && x.p.so && !x.feito && <span className="agd-mais"><button type="button" className="lnk" onClick={() => abrir(<GastoQueVem id={x.p.id} />)}>{x.dt ? 'Mudar' : 'Marcar o dia'}</button></span>}
    </div>
  );
}

const Valor = ({ x }) => <span className={'v' + (x.s === 'in' && !x.feito ? ' ent' : '') + (x.s === 'info' ? ' mu' : '')}>{x.s === 'in' ? '+ ' : ''}{R(x.v)}</span>;

// ---------------------------------------------------------------------------
// Próximos dias, quem te deve e o que não tem dia
// ---------------------------------------------------------------------------

function ProximosDias({ r }) {
  const [todos, setTodos] = useState(false);
  const l = proximos(r, hoje(), LISTA);
  const mais = l.length > LISTA;
  return (
    <section className="sec">
      <h2>Próximos dias</h2>
      {(todos ? l : l.slice(0, LISTA)).map((x) => (
        <div key={x.id + x.dt} className="agd-i">
          <span className="cob-d">{+x.dt.slice(8)}<small>{x.dt.slice(0, 7) === r.m ? SEMANA[new Date(x.dt + 'T00:00').getDay()].toLowerCase() : mesMin(x.dt).slice(0, 3)}</small></span>
          <span className="agd-n"><b>{x.d}</b><small className="mu">{x.det}{x.tipo === 'lem' && x.v > 0 ? ' com valor' : ''}</small></span>
          {x.v > 0 && <Valor x={x} />}
        </div>
      ))}
      {!l.length && <p className="mu agd-nada">Nada marcado daqui para a frente.</p>}
      {mais && <div className="agd-pe"><button type="button" className="lnk" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : 'Ver até o fim de ' + mesMin(r.m)}</button></div>}
    </section>
  );
}

/** As linhas de quem te deve. O que ainda está previsto vem à parte, apagado. */
function Pessoas({ l }) {
  const { abrir } = useUI();
  return l.map((p, i) => {
    const nome = 'Cobrar ' + p.w;
    const jaTem = (S.lembretes || []).some((e) => norm(e.d) === norm(nome) && e.dt >= hoje() && !(e.ok || {}).u);
    return (
      <div key={p.w + p.prev} className="agd-i">
        <span className="bic"><Icone n="pessoas" /></span>
        <span className="agd-n"><b>{p.w}</b><small className="mu">{p.itens.slice(0, 2).join(', ') + (p.itens.length > 2 ? ' e mais ' + (p.itens.length - 2) : '') + (p.prev ? ', ainda previsto' : '')}</small></span>
        <span className={'v' + (p.prev ? ' mu' : ' ent')}>{p.prev ? '' : '+ '}{R(p.v)}</span>
        {(i === 0 || l[i - 1].w !== p.w) && (jaTem ? <small className="mu">lembrete criado</small> : <button type="button" className="btn sm" title={'Criar um lembrete para cobrar ' + p.w} onClick={() => abrir(<FormLembrete d={nome} dt={somaDias(hoje(), 1)} />)}>Lembrar</button>)}
      </div>
    );
  });
}

function QuemVaiDever({ r }) {
  return (
    <section className="sec">
      <h2>{r.quando === 'futuro' ? 'Quem vai te dever' : 'Quem te deve'} <span className="tot-mu">{R(sum(r.pessoas))}</span></h2>
      <Pessoas l={r.pessoas} />
    </section>
  );
}

function SemDia({ r }) {
  const pessoas = r.quando === 'atual' ? r.pessoas : [];
  if (!pessoas.length && !r.semDia.length) return null;
  return (
    <section className="sec">
      <h2>Sem dia marcado {pessoas.length > 0 && !r.semDia.length && <span className="mu">quem te deve em {mesMin(r.m)}</span>}</h2>
      {r.semDia.map((x) => <Item key={x.id} x={x} />)}
      <Pessoas l={pessoas} />
      {r.banco && <p className="mu agd-nota">Sem dia, {r.semDia.length ? 'isto' : 'este dinheiro'} só entra na conta do último dia do mês.</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// No banco, dia por dia: um degrau por dia
// ---------------------------------------------------------------------------

const A = 196;
const [X0, Y0, Y1] = [2, 158, 30];

function Banco({ r, dia, escolher }) {
  const [foco, setFoco] = useState(0);
  const [L, setL] = useState(700); // a largura de verdade: assim as letras não encolhem na janela estreita
  const quadro = useRef(null);
  useLayoutEffect(() => {
    const medir = () => setL(Math.max(300, Math.round(quadro.current.clientWidth)));
    medir();
    const o = new ResizeObserver(medir);
    o.observe(quadro.current);
    return () => o.disconnect();
  }, []);
  const X1 = L - X0;
  const n = r.dias.length;
  const v = r.dias.map((d) => d.saldo);
  const maior = Math.max(1, ...v);
  const menor = Math.min(0, ...v);
  const dx = (X1 - X0) / n;
  const x = (d) => X0 + dx * (d - 1);
  const y = (s) => Y0 - ((s - menor) * (Y0 - Y1)) / (maior - menor);
  const f = (k) => +k.toFixed(1);
  const zero = f(y(0));
  const prev = r.quando === 'passado' ? n + 1 : r.quando === 'atual' ? +hoje().slice(8) : 1; // de que dia em diante é previsão
  const degraus = (a, b) => {
    let p = 'M' + f(x(a)) + ' ' + f(y(v[a - 1]));
    for (let d = a; d <= b; d++) p += 'V' + f(y(v[d - 1])) + 'H' + f(x(d + 1));
    return p;
  };
  const area = (a, b) => degraus(a, b) + 'V' + zero + 'H' + f(x(a)) + 'z';
  const meio = (d) => x(d) + dx / 2;
  const mostra = foco || r.pior.dia;
  const mx = meio(mostra);
  const lado = mx < 110 ? 'start' : mx > L - 110 ? 'end' : 'middle';
  // Blocos seguidos de dias apertados, para pintar o fundo
  const blocos = [];
  r.dias.forEach((d) => {
    if (!d.ap) return;
    const u = blocos[blocos.length - 1];
    if (u && u[1] === d.dia - 1) u[1] = d.dia;
    else blocos.push([d.dia, d.dia]);
  });
  const marcas = [1, 5, 10, 15, 20, 25, n].filter((d) => prev > n || prev === 1 || Math.abs(d - prev) > 1);
  const apontar = (e) => {
    const c = e.currentTarget.getBoundingClientRect();
    const d = Math.ceil((((e.clientX - c.left) / c.width) * L - X0) / dx);
    setFoco(Math.max(1, Math.min(n, d)));
  };
  const porDia = Math.round(r.banco.porDia);
  return (
    <section className="sec agd-banco" aria-label="No banco, dia por dia">
      <h2>No banco, dia por dia</h2>
      <p className="mu hd">
        {r.quando === 'passado' ? 'Quanto havia no fim de cada dia. A fatura sai no dia em que vence.' : (r.quando === 'atual' ? 'A parte clara é previsão.' : 'Tudo aqui é previsão.') + (porDia > 0 ? ' Ela conta também o dia a dia, uns ' + R0(porDia) + ' por dia.' : '')}
      </p>
      <div ref={quadro}>
      <svg viewBox={'0 0 ' + L + ' ' + A} height={A} role="img" aria-label={'Saldo de cada dia de ' + mesMin(r.m) + '. O menor é ' + R0(r.pior.v) + ', no dia ' + r.pior.dia + '.'} onMouseMove={apontar} onMouseLeave={() => setFoco(0)} onClick={() => foco && escolher(foco)}>
        {blocos.map(([a, b]) => <rect key={a} className="ap" x={f(x(a))} y={Y1 - 14} width={f(dx * (b - a + 1))} height={Y0 - Y1 + 14} rx="6" />)}
        {prev > 1 && <path className="ja" d={area(1, Math.min(prev - 1, n))} />}
        {prev <= n && <path className="vem" d={area(prev, n)} />}
        {prev > 1 && <path className="li" d={degraus(1, Math.min(prev - 1, n)) + (prev <= n ? 'V' + f(y(v[prev - 1])) : '')} />}
        {prev <= n && <path className="li pt" d={degraus(prev, n)} />}
        <path className="eixo" d={'M' + X0 + ' ' + zero + 'H' + X1} />
        {foco > 0 && <path className="guia" d={'M' + f(mx) + ' ' + Y1 + 'V' + Y0} />}
        <circle cx={f(mx)} cy={f(y(v[mostra - 1]))} r="5.5" />
        <text className="vl" x={f(lado === 'start' ? X0 : lado === 'end' ? X1 : mx)} y="14" textAnchor={lado}>dia {mostra}: <tspan>{R0(v[mostra - 1])}</tspan></text>
        {marcas.map((d) => <text key={d} className={d === dia ? 'dd on' : 'dd'} x={f(meio(d))} y={Y0 + 22} textAnchor="middle">{d}</text>)}
        {prev > 1 && prev <= n && <text className="dd on" x={f(meio(prev))} y={Y0 + 22} textAnchor="middle">hoje</text>}
      </svg>
      </div>
    </section>
  );
}

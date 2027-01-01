// Seção "Divididos com outras pessoas" da página Mês.
//
// Cada pessoa aparece do mesmo jeito: uma linha com o nome e o resumo (clique para
// abrir) e, aberta, cada grupo que ela deve (gastos divididos do mês, cada assinatura e
// os atrasados de meses anteriores): o que falta numa linha com a caixinha vazia e uma
// linha marcada para cada pagamento, com o lápis para corrigir quanto a pessoa pagou.
// Do mês atual em diante entra também a parte dela nos gastos que ainda estão previstos: é o que
// ela VAI dever, então não soma no "a receber" nem na cobrança.

import { Fragment, useState } from 'react';
import { S, commit } from '../lib/store.js';
import { aReceber, pc } from '../lib/calc.js';
import { divididoPrevisto } from '../lib/previsao.js';
import { abatimentos, descontar, desfazerPagamento, ondeDescontar, receber, tirarAbatimento } from '../lib/recebidos.js';
import { R, br, ev, hoje, lbl, mesTexto, sum, uid } from '../lib/util.js';
import { CobrarPessoa } from '../dialogos/Cobrar.jsx';
import { QuantoPagou } from '../dialogos/Recebidos.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import { Campo, SelectCategoria, Seta } from './comuns.jsx';
import Icone from './Icone.jsx';

const MIN = 0.004;
const soma = (gs) => gs.reduce((s, g) => s + g.aberto, 0);

export function Divididos({ c }) {
  const { ym } = useUI();
  const pessoas = [];
  const porNome = {};
  const pessoa = (w) => porNome[w] || (pessoas.push((porNome[w] = { w, grupos: [] })), porNome[w]);
  c.grupos.forEach((g) => pessoa(g.w).grupos.push(g));
  c.atrasados.forEach((g) => pessoa(g.w).grupos.push(g));
  const previstos = divididoPrevisto(ym, c.gprevLst);
  previstos.forEach((x) => (pessoa(x.w).prev = x));

  if (!pessoas.length) {
    return null; // só aparece quando alguém te deve, ou vai dever
  }
  const cobrar = aReceber(); // sempre o total de hoje, mesmo com outro mês aberto
  const doMes = sum(c.grupos);
  const emAtraso = soma(c.atrasados);
  const previsto = sum(previstos);
  return (
    <div className="sec" id="sec-rec">
      <h2>
        Divididos com outras pessoas{' '}
        <span className="mu">{R(doMes)} no mês{previsto > MIN ? ' · ' + R(previsto) + ' previsto' : ''}{emAtraso > MIN ? ' · ' + R(emAtraso) + ' em atraso' : ''}</span>
      </h2>
      {pessoas.map((p) => <Pessoa key={p.w} p={p} ym={ym} cobrar={!!cobrar[p.w]} />)}
    </div>
  );
}

// Os pagamentos que aparecem no mês da tela: no mês do gasto, todos; num mês seguinte, só os que entraram nele
const pagosAqui = (g, ym) => (g.m === ym ? g.pgs : g.pgs.filter((p) => p.m === ym));

function Pessoa({ p, ym, cobrar }) {
  const { abrir, ask } = useUI();
  const chave = 'dv|' + p.w;
  const aberto = !!(S.cl && S.cl[chave]);
  const alternar = () => {
    S.cl = S.cl || {};
    if (S.cl[chave]) delete S.cl[chave];
    else S.cl[chave] = 1;
    commit();
  };
  const pendentes = p.grupos.filter((g) => g.aberto > MIN);
  const aReceber = soma(pendentes);
  const emAtraso = soma(pendentes.filter((g) => g.m !== ym));
  const pagos = p.grupos.flatMap((g) => pagosAqui(g, ym));
  const recebido = sum(pagos.filter((x) => x.m === ym));
  const abatido = sum(p.grupos.flatMap((g) => g.abats).concat(pagos.flatMap((x) => x.abats)));
  const nPend = pendentes.reduce((n, g) => n + g.abertos.length, 0);
  const nItens = p.grupos.reduce((n, g) => n + new Set(g.abertos.concat(...pagosAqui(g, ym).map((x) => x.itens)).map((q) => q.x.id)).size, p.prev ? p.prev.l.length : 0);
  const resumo = []; // o total a receber já aparece à direita
  if (recebido > MIN) resumo.push(R(recebido) + ' recebido');
  if (abatido > MIN) resumo.push(R(abatido) + ' abatido');
  const previsto = p.prev ? p.prev.v : 0;
  const soPrevisto = aReceber <= MIN && previsto > MIN; // o valor previsto vai para a direita
  if (previsto > MIN) resumo.push(soPrevisto ? 'previsto' : 'mais ' + R(previsto) + ' previsto');
  if (nItens) resumo.push(nItens === 1 ? '1 item' : nItens + ' itens');
  const receberTudo = () =>
    ask(
      'Marcar como recebido tudo o que ' + p.w + ' deve (' + R(aReceber) + ', ' + (nPend === 1 ? '1 item' : nPend + ' itens') + ')? Entra nas Entradas deste mês.',
      () => {
        pendentes.forEach((g) => receber(g, ym));
        commit();
      }
    );
  const parar = (e) => e.stopPropagation();
  return (
    <>
      <div className="row dvp" role="button" tabIndex={0} aria-expanded={aberto} onClick={alternar} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), alternar())} style={{ cursor: 'pointer' }}>
        <div className="d">
          <b><Seta fechado={!aberto} />{p.w}</b>
          <div className="m">
            <span>{emAtraso > MIN && <span className="atraso">{R(emAtraso)} em atraso</span>}{emAtraso > MIN && resumo.length > 0 && ' · '}{resumo.join(' · ')}</span>
          </div>
        </div>
        <span className="v">{aReceber > MIN ? R(aReceber) : soPrevisto ? <span className="mu">{R(previsto)}</span> : <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>em dia</span>}</span>
        {pendentes.length > 0 && (
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }} onClick={parar}>
            {cobrar && <button className="btn sm" title="Montar a mensagem com tudo o que esta pessoa deve" onClick={() => abrir(<CobrarPessoa w={p.w} />)}>Cobrar</button>}
            <button className="btn sm" title="Marcar tudo o que esta pessoa deve como recebido" onClick={receberTudo}>Receber tudo</button>
            <button className="btn sm" title="Descontar um valor que você deve a esta pessoa" onClick={() => abrir(<Abater w={p.w} grupos={pendentes} />)}>Abater</button>
          </span>
        )}
      </div>
      {aberto && p.grupos.map((g) => (
        <Fragment key={g.key}>
          {(g.aberto > MIN || !g.pgs.length) && <LinhaAberta g={g} ym={ym} vaga={pagos.length > 0} />}
          {pagosAqui(g, ym).slice().reverse().map((x) => <LinhaPaga key={x.id} g={g} p={x} ym={ym} />)}
        </Fragment>
      ))}
      {aberto && p.prev && <LinhaPrevista p={p.prev} vaga={pagos.length > 0} />}
    </>
  );
}

/** A parte da pessoa nos gastos que ainda estão previstos no mês */
function LinhaPrevista({ p, vaga }) {
  return (
    <div className="row dvl">
      <span className="dvl-vaga" aria-hidden="true" />
      <div className="d">
        <div className="m">{p.l.map((x) => <Item key={x.id} x={x}>{x.d}: {R(x.v)}</Item>)}</div>
        <div className="m"><span>previsto: {p.l.length === 1 ? 'entra quando você anotar o gasto' : 'entram quando você anotar os gastos'}</span></div>
      </div>
      <span className="v mu">{R(p.v)}</span>
      {vaga && <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled><Icone n="editar" /></button>}
    </div>
  );
}

const Atrasado = ({ g }) => <span className="bd r">atrasado · {lbl(g.m)}</span>;

function Desfazer({ rotulo, onClick }) {
  return (
    <button className="x" style={{ fontSize: 'var(--t-apoio)', padding: '0 4px' }} aria-label={rotulo} title={rotulo} onClick={onClick}><Icone n="desfazer" tam={14} /></button>
  );
}

const tirarAbat = (chave, id) => {
  tirarAbatimento(chave, id);
  commit();
};

/** Os abatimentos de uma linha, cada um com o seu desfazer */
function Abatidos({ g, l }) {
  return l.map((a) => (
    <span key={a.id}>
      abatido {R(a.v)}{a.d ? ' (' + a.d + ')' : ''}{a.g ? ' · gasto em ' + (a.c || 'Sem categoria') : ''}
      <Desfazer rotulo="Desfazer abatimento" onClick={() => tirarAbat(g.key, a.id)} />
    </span>
  ));
}

const Item = ({ x, children }) => <span className="dvi" style={{ '--c': corDe(x) }}>{children}</span>;

/** O que falta de um grupo: tudo, se a pessoa ainda não pagou nada, ou o que entrou na conta depois. */
function LinhaAberta({ g, ym, vaga }) {
  const l = g.abertos;
  const sit = l.every((a) => a.sit === l[0].sit) ? l[0].sit : ''; // o selo só aparece quando vale para a linha toda
  const era = sit === 'mudou' && l.length === 1;
  const quitado = g.aberto <= MIN;
  const sobra = g.pgs.length ? g.desconto - sum(g.abats) : 0; // o que tinha pago a mais em outro gasto do mesmo mês
  return (
    <div className="row dvl">
      <input
        className="chk"
        type="checkbox"
        aria-label={g.as ? 'Repassou' : 'Recebido'}
        checked={false}
        disabled={quitado}
        onChange={() => {
          receber(g, ym);
          commit();
        }}
      />
      <div className="d">
        <div className="m">
          {g.as ? <Item x={l[0].x}>{g.nomes.join(', ')}</Item> : l.map(({ x, o, v }, i) => (
            <Item key={i} x={x}>{x.d}: {R(v)}{!era && v < o.v - MIN ? ' de ' + R(o.v) : ''}</Item>
          ))}
        </div>
        <div className="m">
          {g.m !== ym ? <Atrasado g={g} /> : sit === 'depois' ? <span className="bd n">anotado depois</span> : sit === 'mudou' && !g.as && <span className="bd n">mudou depois</span>}
          <span>
            {quitado ? (g.abat > MIN ? 'quitado com abatimento' : 'nada a receber')
              : g.as && l[0].v < l[0].o.v - MIN ? 'já repassou ' + R(l[0].o.v - l[0].v) + ' de ' + R(l[0].o.v)
              : era ? 'era ' + R(l[0].era) + ', agora é ' + R(l[0].o.v)
              : 'a receber'}
          </span>
          {sobra > MIN && <span>menos {R(sobra)} que já tinha pago a mais</span>}
          <Abatidos g={g} l={g.abats} />
          {!g.pgs.length && g.aMais > MIN && <span>sobram {R(g.aMais)} para descontar</span>}
        </div>
      </div>
      <span className="v">
        {R(g.aberto)}
        {g.desconto > MIN && <small className="tt">de {R(sum(l))}</small>}
      </span>
      {vaga && <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled><Icone n="editar" /></button>}
    </div>
  );
}

/** Um pagamento: os gastos que ele quitou. O dinheiro é o que chegou: não muda se um gasto mudar. */
function LinhaPaga({ g, p, ym }) {
  const { abrir, mudou, toast } = useUI();
  const daSobra = p === g.daSobra;
  const onde = daSobra && g.aMais > MIN ? ondeDescontar(g) : null;
  const verbo = g.as ? 'repassou' : 'recebido';
  const desmarcar = () => {
    const voltar = desfazerPagamento(g.key, p.id);
    commit();
    mudou('Recebimento de ' + g.w + ' desfeito.', voltar);
  };
  const descontarAqui = () => {
    descontar(g);
    commit();
    toast(R(onde.v) + ' a menos na conta de ' + g.w + ' em ' + mesTexto(onde.m) + '.');
  };
  return (
    <div className="row dvl">
      <input className="chk" type="checkbox" aria-label={g.as ? 'Repassou' : 'Recebido'} checked onChange={desmarcar} />
      <div className="d">
        <div className="m">
          {g.as ? <Item x={g.itens[0].x}>{g.nomes.join(', ')}</Item>
            : p.itens.length ? p.itens.map(({ x, v }, i) => <Item key={i} x={x}>{x.d}: {R(v)}</Item>)
            : <span>o gasto foi apagado ou mudou de mês</span>}
        </div>
        <div className="m">
          {g.m !== ym && <Atrasado g={g} />}
          <span>
            {p.m === ym ? verbo + (p.dt ? ' em ' + br(p.dt) : '') + (onde ? '' : ' (já entra nas Entradas)') : verbo + ' em ' + lbl(p.m) + ' (entra nas Entradas de lá)'}
          </span>
          <Abatidos g={g} l={p.abats} />
          {daSobra && g.descontos.map((d) => (
            <span key={d.a.id}>{R(d.a.v)} descontados em {mesTexto(d.chave.slice(0, 7))}<Desfazer rotulo="Desfazer desconto" onClick={() => tirarAbat(d.chave, d.a.id)} /></span>
          ))}
        </div>
        {onde && (
          <div className="m pg-mais">
            <span>Pagou {R(g.aMais)} a mais</span>
            <button className="btn sm" onClick={descontarAqui}>Descontar em {mesTexto(onde.m)}</button>
          </div>
        )}
      </div>
      <span className="v">
        {R(p.v)}
        {p.abats.length > 0 && <small className="tt">de {R(sum(p.itens))}</small>}
      </span>
      <button className="x ed" aria-label="Corrigir o que foi pago" title="Corrigir o que foi pago" onClick={() => abrir(<QuantoPagou chave={g.key} id={p.id} />)}><Icone n="editar" /></button>
    </div>
  );
}

function corDe(x) {
  return x.pay ? pc(x.pay) : '#94a3b8';
}

function rotuloGrupo(g) {
  return (g.as ? g.nomes.join(', ') : 'Gastos divididos') + ' de ' + lbl(g.m) + ' — ' + R(g.aberto);
}

/** Descontar do que a pessoa deve um valor que você deve a ela */
function Abater({ w, grupos }) {
  const { fechar, toast } = useUI();
  const [chave, setChave] = useState(grupos[0].key);
  const [valor, setValor] = useState('');
  const [desc, setDesc] = useState('');
  const [comoGasto, setComoGasto] = useState(true);
  const [cat, setCat] = useState('');
  const g = grupos.find((x) => x.key === chave) || grupos[0];
  const salvar = () => {
    const v = ev(valor);
    if (!(v > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    if (v > g.aberto + MIN) {
      toast('O abatimento passa do que ' + w + ' deve aqui (' + R(g.aberto) + ').');
      return;
    }
    S.ab = S.ab || {};
    S.ab[g.key] = abatimentos(g.key).concat({ id: uid(), v, d: desc.trim(), dt: hoje(), ...(comoGasto ? { g: 1, c: cat } : {}) });
    commit();
    fechar();
  };
  return (
    <Dialogo titulo={'Abater de ' + w} botoes={[['Abater', salvar]]}>
      <p className="mu">
        Se você também deve algo a {w}, desconte aqui do que {w} te deve. O valor abatido sai do &quot;a receber&quot; e não entra nas Entradas (não é dinheiro que chegou).
      </p>
      {grupos.length > 1 && (
        <label className="fl">
          Abater de
          <select value={chave} onChange={(e) => setChave(e.target.value)}>
            {grupos.map((x) => <option key={x.key} value={x.key}>{rotuloGrupo(x)}</option>)}
          </select>
        </label>
      )}
      <Campo rotulo={'Valor a abater (R$, até ' + R(g.aberto) + ')'} inputMode="text" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus />
      <Campo rotulo="O que você devia (opcional)" placeholder="Ex.: almoço de sábado" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <button type="button" className="btn sm" onClick={() => setValor(String(g.aberto).replace('.', ','))}>Abater tudo ({R(g.aberto)})</button>
      <label className="ck">
        <input type="checkbox" checked={comoGasto} onChange={(e) => setComoGasto(e.target.checked)} /> Contar como gasto meu
      </label>
      {comoGasto && (
        <>
          <label className="fl">
            Categoria / local
            <SelectCategoria value={cat} onChange={setCat} />
          </label>
          <p className="mu">Entra em &quot;Gastos do mês&quot; e em &quot;Gastos por categoria&quot; deste mês. O saldo não muda de novo: o valor que deixou de entrar já está fora dele.</p>
        </>
      )}
    </Dialogo>
  );
}

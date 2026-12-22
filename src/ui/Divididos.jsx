// Seção "Divididos com outras pessoas" da página Mês.
//
// Cada pessoa aparece do mesmo jeito: uma linha com o nome e o resumo (clique para
// abrir) e, aberta, uma linha para cada grupo que ela deve (gastos divididos do mês,
// cada assinatura e os atrasados de meses anteriores), com a caixinha de "recebido".

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { aReceber, abatimentos, pc } from '../lib/calc.js';
import { R, ev, hoje, lbl, sum, uid } from '../lib/util.js';
import { CobrarPessoa } from '../dialogos/Cobrar.jsx';
import { Dialogo, useUI } from './contexto.jsx';
import { Campo, SelectCategoria, Seta } from './comuns.jsx';
import Icone from './Icone.jsx';

const soma = (gs) => sum(gs.map((g) => ({ v: g.v })));

export function Divididos({ c }) {
  const { ym } = useUI();
  const pessoas = [];
  const porNome = {};
  const pessoa = (w) => porNome[w] || (pessoas.push((porNome[w] = { w, grupos: [] })), porNome[w]);
  c.grupos.forEach((g) => pessoa(g.w).grupos.push(g));
  c.atrasados.forEach((g) => pessoa(g.w).grupos.push(g));

  if (!pessoas.length) {
    return null; // só aparece quando alguém te deve
  }
  const cobrar = aReceber(); // sempre o total de hoje, mesmo com outro mês aberto
  const doMes = soma(c.grupos);
  const emAtraso = soma(c.atrasados.filter((g) => !g.recebido));
  return (
    <div className="sec" id="sec-rec">
      <h2>
        Divididos com outras pessoas{' '}
        <span className="mu">{R(doMes)} no mês{emAtraso > 0.004 ? ' · ' + R(emAtraso) + ' em atraso' : ''}</span>
      </h2>
      {pessoas.map((p) => <Pessoa key={p.w} p={p} ym={ym} cobrar={!!cobrar[p.w]} />)}
    </div>
  );
}

// "Está pendente" = ainda não recebido e com valor a receber (depois dos abatimentos)
const pendente = (g) => !g.recebido && g.v > 0.004;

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
  const pendentes = p.grupos.filter(pendente);
  const aReceber = soma(pendentes);
  const emAtraso = soma(pendentes.filter((g) => g.m !== ym));
  const recebido = soma(p.grupos.filter((g) => g.recebido && g.recebidoEm === ym));
  const abatido = sum(p.grupos.map((g) => ({ v: g.abat })));
  const nPend = pendentes.reduce((n, g) => n + g.itens.length, 0);
  const nItens = p.grupos.reduce((n, g) => n + g.itens.length, 0);
  const resumo = [];
  if (aReceber > 0.004) resumo.push(R(aReceber) + ' a receber');
  if (emAtraso > 0.004) resumo.push(R(emAtraso) + ' em atraso');
  if (recebido > 0.004) resumo.push(R(recebido) + ' recebido');
  if (abatido > 0.004) resumo.push(R(abatido) + ' abatido');
  const receberTudo = () =>
    ask(
      'Marcar como recebido tudo o que ' + p.w + ' deve (' + R(aReceber) + ', ' + (nPend === 1 ? '1 item' : nPend + ' itens') + ')? Entra nas Entradas deste mês.',
      () => {
        S.rcMes = S.rcMes || {};
        pendentes.forEach((g) => {
          S.rc[g.key] = hoje();
          if (g.m !== ym) S.rcMes[g.key] = ym;
          else delete S.rcMes[g.key];
        });
        commit();
      }
    );
  const parar = (e) => e.stopPropagation();
  return (
    <>
      <div className="row dvp" role="button" tabIndex={0} aria-expanded={aberto} onClick={alternar} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), alternar())} style={{ cursor: 'pointer' }}>
        <div className="d">
          <b><Seta fechado={!aberto} /> {p.w}</b>
          <div className="m">
            <span style={emAtraso > 0.004 ? { color: 'var(--rd)' } : undefined}>{resumo.join(' · ') || 'nada a receber'}</span>
            <span>{nItens === 1 ? '1 item' : nItens + ' itens'}</span>
          </div>
        </div>
        <span className="v">{aReceber > 0.004 ? R(aReceber) : <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>em dia</span>}</span>
        {pendentes.length > 0 && (
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }} onClick={parar}>
            {cobrar && <button className="btn sm" title="Montar a mensagem com tudo o que esta pessoa deve" onClick={() => abrir(<CobrarPessoa w={p.w} />)}>Cobrar</button>}
            <button className="btn sm" title="Marcar tudo o que esta pessoa deve como recebido" onClick={receberTudo}>Receber tudo</button>
            <button className="btn sm" title="Descontar um valor que você deve a esta pessoa" onClick={() => abrir(<Abater w={p.w} grupos={pendentes} />)}>Abater</button>
          </span>
        )}
      </div>
      {aberto && p.grupos.map((g) => <LinhaGrupo key={g.key} g={g} ym={ym} />)}
    </>
  );
}

function situacao(g, ym) {
  const verbo = g.as ? 'repassou' : 'recebido';
  if (g.recebido) {
    if (g.recebidoEm === ym) return verbo + ' (já entra nas Entradas)';
    return verbo + ' em ' + lbl(g.recebidoEm) + ' (entra nas Entradas de lá)';
  }
  if (g.v <= 0.004) return 'quitado com abatimento';
  return 'a receber';
}

function LinhaGrupo({ g, ym }) {
  const atrasado = g.m !== ym;
  const alternar = () => {
    S.rcMes = S.rcMes || {};
    if (S.rc[g.key]) {
      S.rc[g.key] = false;
      delete S.rcMes[g.key];
    } else {
      S.rc[g.key] = hoje();
      // Recebido num mês depois do original: entra nas Entradas do mês em que foi marcado.
      if (g.m !== ym) S.rcMes[g.key] = ym;
      else delete S.rcMes[g.key];
    }
    commit();
  };
  const desfazerAbatimento = (id) => {
    S.ab[g.key] = abatimentos(g.key).filter((a) => a.id !== id);
    if (!S.ab[g.key].length) delete S.ab[g.key];
    commit();
  };
  const quitado = !g.recebido && g.v <= 0.004;
  return (
    <div className="row" style={{ paddingLeft: 14 }}>
      <input
        className="chk"
        type="checkbox"
        aria-label={g.as ? 'Repassou' : 'Recebido'}
        checked={g.recebido}
        disabled={quitado}
        onChange={alternar}
      />
      <div className="d">
        <div className="m">
          {g.as ? (
            <span className="dvi" style={{ '--c': corDe(g.itens[0].x) }}>{g.nomes.join(', ')}</span>
          ) : (
            g.itens.map((q, i) => (
              <span key={i} className="dvi" style={{ '--c': corDe(q.x) }}>{q.x.d}: {R(q.o.v)}</span>
            ))
          )}
        </div>
        <div className="m">
          {atrasado && <span className="bd r">atrasado · {lbl(g.m)}</span>}
          <span>{situacao(g, ym)}</span>
          {abatimentos(g.key).map((a) => (
            <span key={a.id}>
              abatido {R(a.v)}{a.d ? ' (' + a.d + ')' : ''}{a.g ? ' · gasto em ' + (a.c || 'Sem categoria') : ''}
              <button className="x" style={{ fontSize: 'var(--t-apoio)', padding: '0 4px' }} aria-label="Desfazer abatimento" title="Desfazer abatimento" onClick={() => desfazerAbatimento(a.id)}><Icone n="desfazer" tam={14} /></button>
            </span>
          ))}
        </div>
      </div>
      <span className="v">
        {R(g.v)}
        {g.abat > 0.004 && <small className="tt">de {R(g.bruto)}</small>}
      </span>
    </div>
  );
}

function corDe(x) {
  return x.pay ? pc(x.pay) : '#94a3b8';
}

function rotuloGrupo(g) {
  return (g.as ? g.nomes.join(', ') : 'Gastos divididos') + ' de ' + lbl(g.m) + ' — ' + R(g.v);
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
    if (v > g.v + 0.004) {
      toast('O abatimento passa do que ' + w + ' deve aqui (' + R(g.v) + ').');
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
      <Campo rotulo={'Valor a abater (R$, até ' + R(g.v) + ')'} inputMode="text" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus />
      <Campo rotulo="O que você devia (opcional)" placeholder="Ex.: almoço de sábado" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <button type="button" className="btn sm" onClick={() => setValor(String(g.v).replace('.', ','))}>Abater tudo ({R(g.v)})</button>
      <label className="fl" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <input type="checkbox" style={{ width: 'auto' }} checked={comoGasto} onChange={(e) => setComoGasto(e.target.checked)} /> Contar como gasto meu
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

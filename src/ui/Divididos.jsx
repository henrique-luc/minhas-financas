// Seção "Divididos com outras pessoas" da página Mês.
//
// Cada pessoa aparece do mesmo jeito: uma linha com o nome e o resumo, e embaixo
// uma linha para cada grupo que ela deve (gastos divididos do mês, cada assinatura
// e os atrasados de meses anteriores), com a caixinha de "recebido".

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { abatimentos, pc } from '../lib/calc.js';
import { R, ev, hoje, lbl, sum, uid } from '../lib/util.js';
import { Dialogo, useUI } from './contexto.jsx';
import { Campo } from './comuns.jsx';

const soma = (gs) => sum(gs.map((g) => ({ v: g.v })));

export function Divididos({ c }) {
  const { ym } = useUI();
  const pessoas = [];
  const porNome = {};
  const pessoa = (w) => porNome[w] || (pessoas.push((porNome[w] = { w, grupos: [] })), porNome[w]);
  c.grupos.forEach((g) => pessoa(g.w).grupos.push(g));
  c.atrasados.forEach((g) => pessoa(g.w).grupos.push(g));

  if (!pessoas.length) {
    return <div className="sec" id="sec-rec" style={{ padding: '8px 14px' }}><span className="mu">Divididos com outras pessoas: nada neste mês</span></div>;
  }
  const doMes = soma(c.grupos);
  const emAtraso = soma(c.atrasados.filter((g) => !g.recebido));
  return (
    <div className="sec" id="sec-rec">
      <h2>
        Divididos com outras pessoas{' '}
        <span className="mu">{R(doMes)} no mês{emAtraso > 0.004 ? ' · ' + R(emAtraso) + ' em atraso' : ''}</span>
      </h2>
      {pessoas.map((p) => <Pessoa key={p.w} p={p} ym={ym} />)}
    </div>
  );
}

// "Está pendente" = ainda não recebido e com valor a receber (depois dos abatimentos)
const pendente = (g) => !g.recebido && g.v > 0.004;

function Pessoa({ p, ym }) {
  const { abrir } = useUI();
  const aReceber = soma(p.grupos.filter(pendente));
  const recebido = soma(p.grupos.filter((g) => g.recebido && g.recebidoEm === ym));
  const abatido = sum(p.grupos.map((g) => ({ v: g.abat })));
  const resumo = [];
  if (aReceber > 0.004) resumo.push(R(aReceber) + ' a receber');
  if (recebido > 0.004) resumo.push(R(recebido) + ' recebido');
  if (abatido > 0.004) resumo.push(R(abatido) + ' abatido');
  const podeAbater = p.grupos.some(pendente);
  return (
    <>
      <div className="row">
        <div className="d">
          <b>{p.w}</b>
          <div className="m"><span>{resumo.join(' · ') || 'nada a receber'}</span></div>
        </div>
        <span className="v">{R(soma(p.grupos))}</span>
        {podeAbater && (
          <button className="btn sm" title="Descontar um valor que você deve a esta pessoa" onClick={() => abrir(<Abater w={p.w} grupos={p.grupos.filter(pendente)} />)}>
            Abater
          </button>
        )}
      </div>
      {p.grupos.map((g) => <LinhaGrupo key={g.key} g={g} ym={ym} />)}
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
              abatido {R(a.v)}{a.d ? ' (' + a.d + ')' : ''}
              <button className="x" style={{ fontSize: 14, padding: '0 4px' }} aria-label="Desfazer abatimento" title="Desfazer abatimento" onClick={() => desfazerAbatimento(a.id)}>×</button>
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
    S.ab[g.key] = abatimentos(g.key).concat({ id: uid(), v, d: desc.trim(), dt: hoje() });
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
    </Dialogo>
  );
}

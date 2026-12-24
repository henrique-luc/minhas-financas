// Busca em todos os meses: os resultados separados por mês, do mais novo ao mais antigo.

import { useState } from 'react';
import { R, br, lbl, nomeMes, sum } from '../lib/util.js';
import { useUI } from './contexto.jsx';
import { Vazio } from './comuns.jsx';
import { Linha } from './ListaLancamentos.jsx';
import { LinhaGastoPrevisto, LinhaPrevista } from './Previstos.jsx';
import Icone from './Icone.jsx';
import { IconeCategoria } from './IconeCategoria.jsx';

const LIMITE = 100; // linhas por vez, para uma busca muito aberta não travar a tela

const etiqueta = (t) =>
  t.k === 'in' ? 'entrada' : t.k === 'inv' ? (t.v < 0 ? 'saiu da meta' : 'guardado') : t.k === 'divpag' ? 'dívida' : t.par ? 'parcela ' + t.par : t.k === 'fixo' ? 'fixo' : '';

const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

export function BuscaGeral({ r, total, abrirMes }) {
  const { setTab, setBusca } = useUI();
  const [limite, setLimite] = useState(LIMITE);
  const itens = r.meses.flatMap((x) => x.itens);
  const gastos = sum(itens.filter((x) => x.t && (x.t.k === 'fixo' || x.t.k === 'var')));
  const entradas = sum(itens.filter((x) => (x.t ? x.t.k === 'in' : x.tag === 'recebido')));

  // Meses inteiros até passar do limite
  const ver = [];
  let n = 0;
  for (const x of r.meses) {
    if (n >= limite) break;
    ver.push(x);
    n += x.itens.length;
  }

  if (!total) return <Vazio>Nada encontrado em nenhum mês. Confira a escrita ou tente outra palavra.</Vazio>;
  return (
    <>
      <p className="mu bg-tot">
        {itens.length > 0 && <>{plural(itens.length, 'item', 'itens')} em {plural(r.meses.length, 'mês', 'meses')}</>}
        {gastos > 0.004 && <> · gastos <b>{R(gastos)}</b></>}
        {entradas > 0.004 && <> · entradas <b>{R(entradas)}</b></>}
        {itens.length > 0 && ' · '}
        <button type="button" className="lnk" onClick={() => setBusca('')}>Limpar busca</button>
      </p>
      {r.assin.length > 0 && (
        <>
          <div className="bg-mes"><h3>Assinaturas</h3></div>
          {r.assin.map((x) => (
            <div key={x.a.id} className="row t2 ci">
              <IconeCategoria c="Assinaturas" />
              <span className="n">
                <b>{x.a.n}</b>
                <small>{x.n ? plural(x.n, 'cobrança', 'cobranças') + ' desde ' + lbl(x.a.desde) + ' · ' + R(x.total) + ' no total' : x.anual ? 'ainda não cobrou' : 'começa em ' + lbl(x.a.desde)}</small>
              </span>
              <div className="mt" />
              <span className="v">{R(x.v)}<small className="tt">{x.anual ? 'por ano' : 'por mês'}</small></span>
              <span className="ac"><button className="x ed" aria-label={'Ver ' + x.a.n + ' em Assinaturas'} title="Ver em Assinaturas" onClick={() => setTab('str')}><Icone n="ir" /></button></span>
            </div>
          ))}
        </>
      )}
      {ver.map(({ m, itens: l }) => (
        <section key={m} aria-label={lbl(m)}>
          <div className="bg-mes">
            <h3>{nomeMes(m)} {m.slice(0, 4)}</h3>
            <span className="mu">{plural(l.length, 'item', 'itens')}</span>
            <button type="button" className="lnk" onClick={() => abrirMes(m)}>Abrir mês</button>
          </div>
          {l.map((x) => {
            if (x.t) return <Linha key={x.id} t={x.t} s={2} etiqueta={etiqueta(x.t)} />;
            if (x.gprev) return <LinhaGastoPrevisto key={x.id} p={x.gprev} />;
            if (x.prev) return <LinhaPrevista key={x.id} p={x.prev} icone />;
            return (
              <div key={x.id} className="row t2 ci">
                <IconeCategoria n={x.tag === 'recebido' ? 'entrada' : 'dividas'} />
                <span className="n"><b>{x.d}<span className="tag">{x.tag}</span></b></span>
                <div className="mt"><span className="dt">{x.data ? br(x.data) : '—'}</span></div>
                <span className="v">{R(x.v)}</span>
                <span className="ac" />
              </div>
            );
          })}
        </section>
      ))}
      {ver.length < r.meses.length && (
        <p style={{ margin: '14px 0 0' }}>
          <button type="button" className="btn" onClick={() => setLimite(limite + LIMITE)}>Mostrar meses mais antigos</button>
        </p>
      )}
    </>
  );
}

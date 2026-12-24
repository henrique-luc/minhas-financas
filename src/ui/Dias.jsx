// "Dias", no cartão de categorias do Mês: o calendário de torra. Contas em src/lib/dias.js.
// O calendário tem o mesmo tamanho em todos os meses (com 6 semanas, as linhas ficam mais baixas).

import { useState } from 'react';
import { escalaDias, tomDoDia } from '../lib/dias.js';
import { R, R0, hoje, mesAtual, nomeMes } from '../lib/util.js';

const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const CABEM = 3; // itens do dia que aparecem sem pedir; o espaço deles fica sempre reservado

const nota = (x) =>
  [
    x.est && 'estorno',
    x.c,
    x.par,
    x.fora && (x.cartao ? 'fatura de ' : 'entra em ') + nomeMes(x.fora).toLowerCase(),
    x.outros > 0.004 && 'sua parte ' + R(x.v - x.outros),
  ].filter(Boolean).join(' · ');

/** r = gastosPorDia(ym, tudo). Use key={ym}: cada mês abre no dia de hoje ou no mais caro. */
export function GastosPorDia({ ym, r, tudo, setTudo }) {
  const atual = ym === mesAtual();
  const mes = nomeMes(ym).toLowerCase();
  const [sel, setSel] = useState(atual ? +hoje().slice(8) : r.caro);
  const [todos, setTodos] = useState(false);
  const escala = escalaDias();
  const antes = new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).getDay(); // casas vazias antes do dia 1
  const nomeDia = (d) => SEMANA[(antes + d - 1) % 7];
  const x = r.dias[sel - 1];
  const itens = !x ? [] : todos || x.itens.length <= CABEM ? x.itens : x.itens.slice(0, CABEM - 1);
  const mais = x ? x.itens.length - itens.length : 0;
  const escolher = (d) => {
    setSel(d);
    setTodos(false);
  };

  let fatos;
  if (ym > mesAtual() && !r.caro) fatos = nomeMes(ym) + ' ainda não começou.';
  else if (!r.caro) fatos = tudo ? 'Nenhum gasto neste mês.' : 'Nenhum gasto do dia a dia neste mês.';
  else {
    fatos = (r.zero ? r.zero + (r.zero === 1 ? ' dia' : ' dias') + ' sem gastar nada. ' : 'Teve gasto todos os dias. ') + 'O mais caro foi ' + nomeDia(r.caro).toLowerCase() + ', dia\u00a0' + r.caro + '.';
  }

  return (
    <>
      <p className="mu hd">Quanto mais escuro o dia, mais você gastou.</p>
      <div className="dia-band">
        <div className="dia-sem" aria-hidden="true">{SEMANA.map((s) => <span key={s}>{s[0]}</span>)}</div>
        <div className="dia-cal">
          {r.dias.map((d) => {
            const inicio = d.dia === 1 && antes ? { gridColumnStart: antes + 1 } : undefined;
            if (d.futuro) return <span key={d.dia} className="dia futuro" style={inicio}>{d.dia}</span>;
            return (
              <button
                key={d.dia}
                type="button"
                className={'dia torra' + tomDoDia(d.v, escala) + (d.dia === sel ? ' sel' : '')}
                style={inicio}
                aria-pressed={d.dia === sel}
                aria-label={'Dia ' + d.dia + ', ' + nomeDia(d.dia).toLowerCase() + ': ' + (d.v > 0.004 ? R(d.v) : 'sem gastos')}
                onClick={() => escolher(d.dia)}
              >
                {d.dia}
              </button>
            );
          })}
        </div>
      </div>
      <div className="dia-leg" aria-label="Legenda">
        {escala.map((e, i) => <span key={i}><i className={'torra' + (i + 1)} />até {R0(e)}</span>)}
        <span><i className="torra4" />mais</span>
      </div>
      <div className="dia-det" aria-live="polite">
        {x && !x.futuro && (
          <>
            <div className="dia-l"><b>{atual && sel === +hoje().slice(8) ? 'Hoje' : nomeDia(sel)}, {sel} de {mes}</b><b>{x.v > 0.004 ? R(x.v) : 'nada gasto'}</b></div>
            {itens.map((it) => (
              <div key={it.id} className="dia-l"><span title={it.d + (nota(it) ? ' · ' + nota(it) : '')}>{it.d}{nota(it) && <span className="mu"> · {nota(it)}</span>}</span>{it.est ? <b className="est-v">− {R(-it.v)}</b> : <b>{R(it.v)}</b>}</div>
            ))}
            {mais > 0 && <button type="button" className="lnk" onClick={() => setTodos(true)}>Ver mais {mais} deste dia</button>}
          </>
        )}
      </div>
      <p className="mu dia-pe">{fatos}</p>
      <p className="mu dia-conta">
        {tudo ? 'Com contas fixas e compras parceladas, pelo dia da compra.' : 'Só o dia a dia, sem contas fixas nem parcelas.'}{' '}
        <button type="button" className="lnk" onClick={() => setTudo(!tudo)}>{tudo ? 'Só o dia a dia' : 'Contar tudo'}</button>
      </p>
    </>
  );
}

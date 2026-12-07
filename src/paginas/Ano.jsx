// Página "Ano": resumo dos 12 meses, gráfico e metas de investimento.

import { S, save } from '../lib/store.js';
import { calc } from '../lib/calc.js';
import { MN, R } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';

export default function Ano() {
  const { ym } = useUI();
  const y = ym.slice(0, 4);
  const meses = [];
  let tE = 0;
  let tS = 0;
  let tI = 0;
  let mx = 1;
  const cat = {};
  for (let i = 1; i <= 12; i++) {
    const m = y + '-' + String(i).padStart(2, '0');
    const c = calc(m);
    meses.push({ m, c });
    tE += c.ent;
    tS += c.out;
    tI += c.inv;
    mx = Math.max(mx, c.ent, c.out);
    c.sp.concat(c.abg).forEach((t) => {
      const k = t.c || 'Sem categoria';
      cat[k] = (cat[k] || 0) + t.v;
    });
  }
  const top = Object.keys(cat).map((k) => [k, cat[k]]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const tm = top.length ? top[0][1] : 1;

  return (
    <>
      <div className="hero">
        <small>Resumo de {y}</small>
        <div className="big">{R(tE - tS - tI)}</div>
        <div className="g4">
          <div><b>{R(tE)}</b><span>Entradas</span></div>
          <div><b>{R(tS)}</b><span>Saídas</span></div>
          <div><b>{R(tI)}</b><span>Investido</span></div>
        </div>
      </div>
      <div className="sec">
        <h2>Entradas e saídas por mês</h2>
        <div className="bars">
          {meses.map((x, j) => (
            <div key={x.m} title={MN[j]}>
              <i>
                <u style={{ height: (x.c.ent / mx) * 100 + '%', background: 'var(--ok)' }} />
                <u style={{ height: (x.c.out / mx) * 100 + '%', background: 'var(--rd)' }} />
              </i>
              {MN[j].slice(0, 3)}
            </div>
          ))}
        </div>
        <p className="mu" style={{ margin: '8px 0 0' }}>Verde: entradas. Vermelho: saídas.</p>
      </div>
      <div className="sec">
        <h2>Onde mais gastei no ano</h2>
        {top.length ? (
          top.map((t) => (
            <div key={t[0]} className="row">
              <div className="d"><b>{t[0]}</b><div className="bar"><i style={{ width: (t[1] / tm) * 100 + '%' }} /></div></div>
              <span className="v">{R(t[1])}</span>
            </div>
          ))
        ) : (
          <div className="empty">Lance gastos para ver as categorias que mais pesam.</div>
        )}
      </div>
      <div className="sec">
        <h2>Meta de investimento por mês</h2>
        <div className="gm">
          {meses.map((x, j) => (
            <div key={x.m}>
              <label>
                {MN[j].slice(0, 3)} (investido {R(x.c.inv)})
                <input
                  inputMode="decimal"
                  placeholder="Meta"
                  defaultValue={S.ig[x.m] || ''}
                  onChange={(e) => {
                    S.ig[x.m] = parseFloat(e.target.value.replace(',', '.')) || 0;
                    save();
                  }}
                />
              </label>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

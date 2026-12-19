// Peças das metas usadas em mais de uma tela: etiqueta com a cor da meta,
// escolha "Para qual meta?" e as barras mês a mês.

import { acharMeta, corMeta, guardado, metasAbertas } from '../lib/metas.js';
import { MN, R, lbl } from '../lib/util.js';

/** R$ 1.900 (sem os centavos quando são ,00) */
export const rs = (v) => R(v).replace(/,00$/, '');
/** R$ 367 (arredondado, para valores por mês) */
export const r0 = (v) => rs(Math.round(v));
/** Nome do mês em minúsculas, de "AAAA-MM" ou "AAAA-MM-DD" */
export const mesMin = (m) => MN[+m.slice(5, 7) - 1].toLowerCase();

/** Quadradinho da cor da meta com o nome */
export function TagMeta({ id }) {
  const g = acharMeta(id);
  if (!g) return null;
  return <span className="mt-tag" style={{ '--c': corMeta(g) }}><i />{g.n}</span>;
}

/** "Para qual meta?": uma linha por meta em aberto e "Nenhuma". soma: mostra como a meta fica com esse valor. */
export function EscolherMeta({ valor, onChange, soma = 0, rotulo = 'Para qual meta?' }) {
  const l = metasAbertas(valor);
  if (!l.length) return null;
  const opcao = (id, cor, nome, texto) => (
    <label key={id || 'nenhuma'} className={'mt-op' + (valor === id ? ' on' : '')} style={{ '--c': cor }}>
      <input type="radio" name="meta" checked={valor === id} onChange={() => onChange(id)} />
      <i className={id ? '' : 'sem'} />
      <span>{nome}</span>
      <small>{texto}</small>
    </label>
  );
  return (
    <div className="fl">
      {rotulo}
      <div className="mt-ops" role="radiogroup" aria-label={rotulo}>
        {l.map((g) => {
          const tem = guardado(g);
          return opcao(g.id, corMeta(g), g.n, rs(tem) + (valor === g.id && soma > 0 ? ' → ' + rs(tem + soma) : '') + ' de ' + rs(g.t));
        })}
        {opcao('', 'transparent', 'Nenhuma', 'só guardar')}
      </div>
    </div>
  );
}

/** Barras dos últimos meses. dados: [{m, v}], o último é o mês atual. numeros: mostra o valor em cima. */
export function BarrasMeses({ dados, rotulo, numeros, className = '' }) {
  const max = Math.max(...dados.map((x) => x.v), 0.01);
  return (
    <div className={'mt-barras ' + className} role="img" aria-label={rotulo + ': ' + dados.map((x) => lbl(x.m) + ' ' + R(x.v)).join(', ')}>
      {dados.map((x, i) => (
        <span key={x.m} className={i === dados.length - 1 ? 'hoje' : ''} title={lbl(x.m) + ': ' + R(x.v)}>
          {numeros && <b>{x.v > 0.004 ? r0(x.v).replace('R$', '').trim() : ''}</b>}
          <i className={x.v > 0.004 ? '' : 'zero'} style={x.v > 0.004 ? { height: Math.max(6, (x.v / max) * 100) + '%' } : undefined} />
          <small>{MN[+x.m.slice(5) - 1].slice(0, 3).toLowerCase()}</small>
        </span>
      ))}
    </div>
  );
}

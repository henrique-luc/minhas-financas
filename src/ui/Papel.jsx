// O papel das comandas (do mês e do ano): o desenho e o título em cima, a borda rasgada embaixo.

import { useRef } from 'react';
import { R } from '../lib/util.js';
import { useTecladoDaJanela } from './teclado.js';

export const menos = (v) => (v > 0.004 ? '− ' : '') + R(v);

export function Linha({ nome, sub, valor, classe }) {
  return (
    <div className="coa-l">
      <span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
      <span className={classe}>{valor}</span>
    </div>
  );
}

/** Entrou, voltou, saiu e guardou: iguais em todas as comandas */
export function Movimento({ x }) {
  const partes = x.dividas > 0.004 ? (x.gastos > 0.004 ? 'gastos ' + R(x.gastos) + ' e dívidas ' + R(x.dividas) : 'só dívidas') : '';
  const comNome = (x.metas || []).filter(Boolean);
  const paraOnde = !comNome.length ? '' : x.metas.length === 1 ? 'na meta ' + comNome[0] : comNome.length === 1 ? 'na meta ' + comNome[0] + ' e fora das metas' : 'em ' + comNome.length + ' metas';
  return (
    <>
      <Linha nome="Entrou" valor={R(x.entrou)} classe="ent" />
      {x.voltou > 0.004 && <Linha nome="Voltou das metas" valor={R(x.voltou)} classe="ent" />}
      <Linha nome="Saiu" sub={[x.faturas > 0.004 ? 'com ' + R(x.faturas) + ' de faturas em aberto' : partes, x.vale > 0.004 && 'sem os ' + R(x.vale) + ' do vale'].filter(Boolean).join(', ')} valor={menos(x.saiu)} />
      {x.guardou > 0.004 && <Linha nome="Guardou" sub={paraOnde} valor={menos(x.guardou)} />}
    </>
  );
}

/** A borda rasgada, com a largura da folha em pixels */
function Zigue({ largura, className }) {
  const dentes = Math.round(largura / 20);
  const p = (largura - 2.5) / dentes;
  const linha = 'M1.25 0' + Array.from({ length: dentes }, (_, i) => `L${(1.25 + p * (i + 0.5)).toFixed(1)} 12L${(1.25 + p * (i + 1)).toFixed(1)} 0`).join('');
  return (
    <svg className={'coa-zig' + (className ? ' ' + className : '')} viewBox={'0 0 ' + largura + ' 16'} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={linha + 'V-2H1.25z'} fill="var(--superficie)" />
      <path d={linha} fill="none" stroke="var(--contorno)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** tipo: 'mês' ou 'ano'. larga: em duas colunas quando cabe. sozinha: abriu sem ninguém pedir. Esc fecha. */
export function Papel({ tipo = 'mês', nome, desenho, sub, sozinha, larga, sair, children }) {
  const caixa = useRef(null);
  useTecladoDaJanela(caixa, sair);
  return (
    <div className={'ov coa-ov' + (sozinha ? ' sozinha' : '')}>
      <div className={'coa' + (larga ? ' larga' : '')} role="dialog" aria-modal="true" aria-label={'Comanda: ' + nome} tabIndex={-1} ref={caixa}>
        <div className="coa-pap">
          <div className="coa-top">
            {desenho}
            <div>
              <p>Comanda do {tipo}</p>
              <h2>{nome}</h2>
              <p>{sub}</p>
            </div>
          </div>
          {children}
        </div>
        <Zigue largura={460} />
        {larga && <Zigue largura={860} className="zl" />}
      </div>
    </div>
  );
}

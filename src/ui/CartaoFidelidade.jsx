// Cartão fidelidade, na página Ano: um carimbo por mês fechado no azul. Contas em src/lib/fidelidade.js.
// Embaixo dele fica o prêmio que a pessoa escolheu (Premio.jsx).
// Fica sempre em papel claro, também no tema escuro: a tinta azul sumiria no fundo escuro.

import { useEffect, useState } from 'react';
import { S, save } from '../lib/store.js';
import { cartaoDoAno, verCarimbos } from '../lib/fidelidade.js';
import { comandaAberta } from '../lib/coado.js';
import { MN, R, nomeMes } from '../lib/util.js';
import { Comanda, textoCarimbo } from './Coado.jsx';
import { useUI } from './contexto.jsx';
import { Carimbo } from './Carimbo.jsx';
import Icone, { GraoCofre } from './Icone.jsx';
import { ValeDoPremio } from './Premio.jsx';

const abrev = (m) => nomeMes(m).slice(0, 3).toLowerCase();
const semCentavos = (v) => (v < 0 ? '−' : '+') + ' ' + Math.abs(Math.round(v)).toLocaleString('pt-BR');

const EMBAIXO = { aberto: 'em curso', conferir: 'conferir' };
const DITO = {
  azul: (v) => 'fechou no azul, sobrou ' + R(v),
  vermelho: (v) => 'faltou ' + R(-v),
  conferir: () => 'falta confirmar uma conta prevista',
  aberto: () => 'em andamento',
  vazio: () => 'nada anotado',
  futuro: () => 'ainda não chegou',
};

function Casa({ x, i, bate }) {
  const { abrir } = useUI();
  const { m, estado, v } = x;
  const valor = estado === 'azul' || estado === 'vermelho';
  const abre = valor || estado === 'conferir' || (estado === 'aberto' && !!comandaAberta(m));
  const dito = MN[i] + ': ' + DITO[estado](v) + '.';
  const dentro = (
    <>
      <span className="fid-furo">
        {estado === 'azul' ? <span className={'fid-tinta' + (bate ? ' bate' : '')}><Carimbo i={i} texto={textoCarimbo(m)} /></span> : estado === 'conferir' ? <b>!</b> : estado === 'vazio' ? <i /> : <Icone n="cafe" tam={42} strokeWidth="1.6" />}
      </span>
      <span className="fid-l">
        <b>{abrev(m)}</b> <span className={valor ? (v < 0 ? 'neg' : undefined) : EMBAIXO[estado] ? undefined : 'nada'}>{valor ? semCentavos(v) : EMBAIXO[estado] || '\u200b'}</span>
      </span>
    </>
  );
  const cls = 'fid-c ' + (estado === 'vazio' ? 'nada' : estado); // .vazio já é a classe das listas vazias
  if (!abre) return <div className={cls} role="img" aria-label={dito}>{dentro}</div>;
  return <button type="button" className={cls} aria-label={dito + ' Ver comanda.'} title="Ver comanda" onClick={() => abrir(<Comanda m={m} />)}>{dentro}</button>;
}

/** Use key={y}: cada ano é um cartão */
export function CartaoFidelidade({ y }) {
  const c = cartaoDoAno(y);
  // Os carimbos que ainda não tinham sido vistos caem no cartão quando ele abre.
  const [vistoAte] = useState(() => S.carimbo || '9');
  useEffect(() => {
    if (verCarimbos(y)) save();
  }, [y]);
  return (
    <div className="fid-w" id="sec-fid">
      <section className="fid" aria-label={'Cartão fidelidade de ' + y}>
        <div className="fid-lado">
          <div className="fid-marca"><GraoCofre tam={30} /><span>coffree</span></div>
          <div>
            <h2>Cartão fidelidade</h2>
            <p className="fid-ano">{y}</p>
          </div>
          {c.cheio && <div className="fid-cheio"><Carimbo i={3} junto texto={'ANO NO AZUL • ' + y + ' • ANO NO AZUL •'} /></div>}
          <div className="fid-num">
            <p><b>{c.carimbos}</b> {c.carimbos === 1 ? 'carimbo' : 'carimbos'}</p>
            <p>{c.cheio ? 'o ano inteiro no azul' : c.fechados ? 'em ' + c.fechados + (c.fechados === 1 ? ' mês fechado' : ' meses fechados') : 'nenhum mês fechou ainda'}</p>
            {c.melhor && !c.cheio && <p>Melhor sequência: {c.melhor.n} meses, de {nomeMes(c.melhor.de).toLowerCase()} a {nomeMes(c.melhor.ate).toLowerCase()}</p>}
          </div>
        </div>
        <div className="fid-casas">
          {c.meses.map((x, i) => <Casa key={x.m} x={x} i={i} bate={x.m > vistoAte} />)}
        </div>
      </section>
      <ValeDoPremio y={y} cartao={c} />
    </div>
  );
}

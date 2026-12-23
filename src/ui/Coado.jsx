// A xícara do mês em palavras e a comanda. No mês fechado ("mês coado") ela abre sozinha
// uma vez, quando o mês vira; no mês em aberto mostra o que ainda falta. As contas ficam em
// src/lib/coado.js e os desenhos em Cafe.jsx.

import { useEffect } from 'react';
import { save } from '../lib/store.js';
import { comanda, comandaAberta, pctTexto, verComanda } from '../lib/coado.js';
import { numeroDoCarimbo } from '../lib/fidelidade.js';
import { R, hoje, mesAtual, nomeMes } from '../lib/util.js';
import { Coador, XicaraMes } from './Cafe.jsx';
import { Carimbo } from './Carimbo.jsx';
import { useUI } from './contexto.jsx';

const mesMin = (m) => nomeMes(m).toLowerCase();

/** O que vai escrito em volta do carimbo do mês */
export const textoCarimbo = (m) => 'NO AZUL • ' + nomeMes(m).slice(0, 3).toUpperCase() + ' ' + m.slice(0, 4) + ' • NO AZUL •';
const menos = (v) => (v > 0.004 ? '− ' : '') + R(v);

/** "Restam 38% do que entrou." x = xicaraDoMes(ym). Frases curtas: no Mês cabem em uma linha. */
export function FraseXicara({ x, ym }) {
  const atual = mesAtual();
  if (x.modo === 'espera') {
    if (ym > atual) return <>{nomeMes(ym)} ainda não começou{Math.abs(x.sobra) > 0.004 ? ': aqui está só o que já foi anotado' : ''}.</>;
    if (ym < atual) return <>Nada entrou neste mês.</>;
    if (!x.chega) return <>A xícara enche quando você anotar uma entrada.</>;
    const nome = x.chega.salario ? 'o salário' : x.chega.d;
    const hj = +hoje().slice(8);
    if (x.chega.dia < hj) return <>A xícara enche quando você confirmar {nome}.</>;
    return <>A xícara enche quando {nome} chegar, {x.chega.dia === hj ? 'hoje' : 'dia ' + x.chega.dia}.</>;
  }
  if (x.modo === 'seca') {
    if (x.sobra > -0.004) return <>Saiu tudo o que entrou.</>;
    const passou = ym < atual;
    return (
      <>
        Saiu mais do que entrou
        {!x.banco ? '.' : x.banco.cobre ? ', mas o dinheiro no banco ' + (passou ? 'cobriu.' : 'cobre.') : <> e {passou ? 'faltaram' : 'faltam'} <b>{R(x.banco.falta)}</b> no banco.</>}
      </>
    );
  }
  const um = x.pct < 1.5;
  return (
    <>
      {ym < atual ? (um ? 'Sobrou' : 'Sobraram') : um ? 'Resta' : 'Restam'} <b>{pctTexto(x.pct)}</b> do que {x.base === 'metas' ? 'voltou das metas' : 'entrou'}.
    </>
  );
}

/** Os previstos que ficaram sem resposta: "Internet, Luz e mais 2" */
function nomes(l) {
  const n = l.map((p) => p.d);
  return n.length > 3 ? n.slice(0, 2).join(', ') + ' e mais ' + (n.length - 2) : n.join(', ');
}

/** A frase embaixo do total: comparação com o mês anterior, ou o que pesou quando faltou */
function Fecho({ x }) {
  if (x.sobra < -0.004) {
    return (
      <>
        {!x.banco ? '' : x.banco.cobre ? 'O dinheiro no banco cobriu. ' : <>O dinheiro no banco não cobriu tudo: faltaram <b>{R(x.banco.falta)}</b>. </>}
        {x.pesou && <>O que mais pesou foi <b>{x.pesou.c}</b>, com {R(x.pesou.v)}.</>}
      </>
    );
  }
  const { antes: a } = x;
  const dif = a && (Math.abs(a.dif) < 0.005 ? 'o mesmo que em ' : R(Math.abs(a.dif)) + ' a ' + (a.dif > 0 ? 'mais' : 'menos') + ' que em ') + mesMin(a.m);
  const parte = x.sobra <= 0.004 ? <>Saiu tudo o que entrou</> : <><b>{pctTexto(x.xicara.pct)}</b> do que {x.xicara.base === 'metas' ? 'voltou das metas' : 'entrou'}</>;
  return (
    <>
      {parte}{dif ? ', ' + dif : ''}.{x.selo && x.seguidos > 1 ? ' É o ' + x.seguidos + 'º mês seguido no azul.' : ''}
    </>
  );
}

function Linha({ nome, sub, valor, classe }) {
  return (
    <div className="coa-l">
      <span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
      <span className={classe}>{valor}</span>
    </div>
  );
}

const DENTES = 23;
const ZIGUE = 'M1.25 0' + Array.from({ length: DENTES }, (_, i) => {
  const p = 457.5 / DENTES;
  return `L${(1.25 + p * (i + 0.5)).toFixed(1)} 12L${(1.25 + p * (i + 1)).toFixed(1)} 0`;
}).join('');

/** O papel da comanda: o desenho e o título em cima, a borda rasgada embaixo. Esc fecha. */
function Papel({ nome, desenho, sub, sozinha, sair, children }) {
  useEffect(() => {
    const tecla = (e) => {
      // Durante a abertura do programa, a tecla só pula a animação.
      if (e.key === 'Escape' && !document.querySelector('.abertura:not(.sai)')) sair();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  return (
    <div className={'ov coa-ov' + (sozinha ? ' sozinha' : '')}>
      <div className="coa" role="dialog" aria-modal="true" aria-label={'Comanda: ' + nome}>
        <div className="coa-pap">
          <div className="coa-top">
            {desenho}
            <div>
              <p>Comanda do mês</p>
              <h2>{nome}</h2>
              <p>{sub}</p>
            </div>
          </div>
          {children}
        </div>
        <svg className="coa-zig" viewBox="0 0 460 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d={ZIGUE + 'V-2H1.25z'} fill="var(--superficie)" />
          <path d={ZIGUE} fill="none" stroke="var(--contorno)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </div>
  );
}

/** Entrou, voltou, saiu e guardou: iguais na comanda fechada e na aberta */
function Movimento({ x }) {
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

/** sozinha: abriu sem ninguém pedir, na virada do mês (os botões levam para o mês novo ou para o que fechou) */
export function Comanda({ m, sozinha }) {
  return m < mesAtual() ? <Fechada m={m} sozinha={sozinha} /> : <Aberta m={m} />;
}

/** "Deve sobrar" ou "Deve faltar" no fim do mês (o valor vai sempre sem sinal) */
export const deveSobrar = (v) => (v < -0.004 ? 'Deve faltar' : 'Deve sobrar');

/** O mês em aberto: como está até agora, o que ainda falta e com quanto deve fechar */
function Aberta({ m }) {
  const { fechar } = useUI();
  const x = comandaAberta(m);
  if (!x) return null;
  const mes = mesMin(m);
  const atual = m === mesAtual();
  const tem = x.falta.length > 0;
  const total = (rotulo, v) => <span><b>{rotulo}</b><strong className={v < -0.004 ? 'neg' : undefined}>{R(Math.abs(v))}</strong></span>;
  return (
    <Papel nome={nomeMes(m) + ' em aberto'} desenho={<XicaraMes pct={x.xicara.pct} modo={x.xicara.modo} />} sub={atual ? 'Como o mês está e o que ainda falta.' : 'O que já dá para saber deste mês.'} sair={fechar}>
      <Movimento x={x} />
      {tem && (
        <>
          <div className="coa-l coa-sub"><span><b>{atual ? 'Até agora' : 'Já anotado'}</b></span><span className={x.sobra < -0.004 ? 'neg' : undefined}>{R(x.sobra)}</span></div>
          <div className="coa-prev">
            <p>Ainda falta</p>
            {x.falta.map((f, i) => (
              <div key={i}><span>{f.d}{f.dia ? ', dia ' + f.dia : ''}</span><span className={f.v > 0 ? 'ent' : undefined}>{(f.v < 0 ? '− ' : '+ ') + R(Math.abs(f.v))}</span></div>
            ))}
          </div>
        </>
      )}
      <div className="coa-tot">
        <div>{tem ? total(deveSobrar(x.fim), x.fim) : total(x.sobra < -0.004 ? 'Falta até agora' : 'Sobra até agora', x.sobra)}</div>
        <p>{tem ? 'No fim de ' + mes + ', se tudo sair como previsto.' : 'Nada mais previsto para ' + mes + '.'}</p>
      </div>
      <div className="coa-bt"><button type="button" className="btn" onClick={fechar}>Fechar</button></div>
    </Papel>
  );
}

/** O mês coado: como ele fechou */
function Fechada({ m, sozinha }) {
  const { fechar, irMes, irPara, tab, setTab } = useUI();
  const x = comanda(m);
  if (!x) return null;
  const sair = () => {
    verComanda(m);
    save();
    fechar();
  };
  const azul = x.sobra > -0.004;
  const ir = (alvo, secao) => {
    sair();
    irMes(alvo);
    // Espera o mês novo aparecer na tela
    if (secao) setTimeout(() => document.getElementById(secao)?.scrollIntoView({ block: 'start' }), 60);
  };
  const verCartao = () => {
    sair();
    irPara(m);
    setTab('ano');
    setTimeout(() => document.getElementById('sec-fid')?.scrollIntoView({ block: 'center' }), 60);
  };
  const n = x.selo ? numeroDoCarimbo(m) : 0;
  return (
    <Papel nome={nomeMes(m) + ' coado'} desenho={<Coador pct={x.xicara.pct} modo={x.xicara.modo} />} sub={azul ? 'Veja como o mês fechou.' : 'Mês novo, xícara nova.'} sozinha={sozinha} sair={sair}>
      <Movimento x={x} />
      <div className="coa-tot">
        <div>
          <span><b>{azul ? 'Sobrou' : 'Faltou'}</b><strong className={azul ? undefined : 'neg'}>{R(Math.abs(x.sobra))}</strong></span>
          {x.selo && <span className="coa-selo"><Carimbo i={+m.slice(5) - 1} texto={textoCarimbo(m)} rotulo="Mês no azul" /></span>}
        </div>
        <p><Fecho x={x} /></p>
        {n > 0 && (
          <p className="coa-car">
            {n === 12 ? <b>Cartão de {m.slice(0, 4)} completo!</b> : <><b>{n}º carimbo</b> do cartão de {m.slice(0, 4)}.</>}
            {tab !== 'ano' && <>{' '}<button type="button" className="lnk" onClick={verCartao}>Ver o cartão</button></>}
          </p>
        )}
      </div>
      {x.falta.length > 0 && (
        <div className="coa-falta">
          <span><b>Falta confirmar:</b> {nomes(x.falta)}, {R(x.falta.reduce((s, p) => s + p.v, 0))}. O número ainda pode mudar.</span>
          <button type="button" className="btn sm" onClick={() => ir(m, x.falta.some((p) => p.entra) ? 'sec-in' : 'sec-gas')}>Conferir</button>
        </div>
      )}
      <div className="coa-bt">
        {sozinha ? (
          <>
            <button type="button" className="btn pri" onClick={() => ir(mesAtual())}>Começar {mesMin(mesAtual())}</button>
            <button type="button" className="btn" onClick={() => ir(m)}>Ver {mesMin(m)}</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={sair}>Fechar</button>
        )}
      </div>
    </Papel>
  );
}

// Página "Próximos meses": quanto deve sobrar daqui para a frente, a conta de cada mês,
// o que acaba no período e as dívidas que ficam fora da conta. Valores sem centavos,
// porque são previsão. As contas ficam em src/lib/proximos.js.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { foraDaConta, oQueAcaba, proximosMeses } from '../lib/proximos.js';
import { candidatosARepetir } from '../lib/gastosFixos.js';
import { R0, addM, mesAtual, nomeMes, sum } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { TelaVazia } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';
import BotaoPrincipal from '../ui/BotaoPrincipal.jsx';
import { QuaisRepetem } from '../ui/Previstos.jsx';
import { ContasQueSeRepetem } from '../dialogos/ContasQueSeRepetem.jsx';
import { GastoQueVem } from '../dialogos/GastoQueVem.jsx';
import { FormLembrete } from '../dialogos/Lembrete.jsx';
import { FormDivida } from './Dividas.jsx';

const mesMin = (m) => nomeMes(m).toLowerCase();
const nomeAno = (m) => nomeMes(m) + ' de ' + m.slice(0, 4);

export default function Proximos() {
  const { proxN: n, abrir } = useUI();
  const [escolhido, setEscolhido] = useState(''); // '' = o mais apertado
  const r = proximosMeses(n);
  if (r.vazio) return <Vazia />;
  const mes = r.meses.find((x) => x.m === escolhido) || r.pior;
  const acaba = oQueAcaba(n);
  const fora = foraDaConta();
  return (
    <>
      <Resumo r={r} n={n} acaba={acaba} />
      <div className="px-grade">
        <Grafico r={r} mes={mes} escolher={setEscolhido} />
        <ContaDoMes x={mes} />
        {acaba.length + fora.length > 0 && (
          <div className="px-fim">
            {acaba.length > 0 && <OQueAcaba l={acaba} />}
            {fora.length > 0 && <ForaDaConta l={fora} />}
          </div>
        )}
      </div>
      <BotaoPrincipal aoClicar={() => abrir(<GastoQueVem mes={mes.m} />)}>Gasto que vem</BotaoPrincipal>
    </>
  );
}

/** Sem nada que se repete nem marcado para a frente */
function Vazia() {
  const { abrir } = useUI();
  const temContas = candidatosARepetir().length > 0;
  return (
    <TelaVazia
      sozinha
      titulo="Ainda não dá para ver longe"
      botao={temContas ? 'Escolher o que se repete' : 'Marcar contas que se repetem'}
      aoClicar={() => abrir(temContas ? <QuaisRepetem /> : <ContasQueSeRepetem />)}
    >
      Diga o que se repete todo mês, como salário e aluguel, e a previsão aparece aqui.
    </TelaVazia>
  );
}

function Resumo({ r, n, acaba }) {
  const fim = addM(mesAtual(), n);
  const falta = r.total < -0.5;
  const livre = sum(acaba);
  return (
    <section className="hero heroi" aria-label="Resumo do período">
      <div>
        <small>{falta ? 'Deve faltar até ' : 'Deve sobrar até '}{mesMin(fim)} de {fim.slice(0, 4)}</small>
        <div className="big" style={falta ? { color: 'var(--rd)' } : undefined}>{R0(r.total)}</div>
        {r.semEntrada ? (
          <p className="apoio"><b>Falta o seu salário nesta conta.</b> No Mês, abra o lápis dele em Entradas e marque “Entrada fixa”.</p>
        ) : (
          <p className="apoio">Em média, <b>{R0(r.total / n)}</b> por mês.</p>
        )}
      </div>
      <div className="g3 px-caixas">
        <div className="caixa"><b>{R0(r.pior.sobra)}</b><span>{mesMin(r.pior.m)}, o mês mais apertado</span></div>
        {r.banco !== null && <div className="caixa"><b>{R0(r.banco)}</b><span>no banco no fim de {mesMin(fim)}</span></div>}
        {livre > 0.5 && <div className="caixa"><b>+ {R0(livre)}</b><span>a mais por mês, com o que acaba</span></div>}
      </div>
    </section>
  );
}

const ALTURA = 170; // da barra mais alta de cima até a mais baixa

function Grafico({ r, mes, escolher }) {
  const { toast } = useUI();
  const maior = Math.max(1, ...r.meses.map((x) => x.sobra));
  const menor = Math.min(0, ...r.meses.map((x) => x.sobra));
  const px = (v) => (v * ALTURA) / (maior - menor);
  // Com 12 meses, o número grande não cabe na coluna: vira "12 mil"
  const curto = (v) => (r.meses.length > 6 && Math.abs(v) >= 9999.5 ? (v < 0 ? '−' : '') + Math.round(Math.abs(v) / 1000) + ' mil' : R0(v).replace(/R\$\s?/, '').replace('− ', '−'));
  const trocarDia = () => {
    if (S.semDia) delete S.semDia;
    else S.semDia = 1;
    commit();
    toast(S.semDia ? 'O dia a dia saiu da previsão, aqui e no Mês.' : 'O dia a dia voltou para a previsão, aqui e no Mês.');
  };
  return (
    <section className="sec px-graf" aria-label="Sobra de cada mês">
      <div className="sec-top"><h2>Sobra de cada mês</h2><span className="mu">clique num mês para ver a conta dele</span></div>
      <div className={'px-cols' + (r.meses.length > 6 ? ' muitos' : '')}>
        {r.meses.map((x) => {
          const neg = x.sobra < 0;
          const barra = <i className={x.est} style={{ height: Math.max(4, Math.abs(px(x.sobra))) }} />;
          return (
            <button key={x.m} type="button" className="px-col" aria-pressed={x === mes} aria-label={nomeAno(x.m) + ': ' + (neg ? 'faltam ' : 'sobram ') + R0(Math.abs(x.sobra))} title={nomeAno(x.m) + ': ' + R0(x.sobra)} onClick={() => escolher(x.m)}>
              <span className="px-cima" style={{ height: px(maior) + 24 }}>{!neg && <><b>{curto(x.sobra)}</b>{barra}</>}</span>
              <span className="px-baixo" style={{ height: menor < 0 ? px(-menor) + 26 : 6 }}>{neg && <>{barra}<b>{curto(x.sobra)}</b></>}</span>
              <span className="px-mes">{mesMin(x.m).slice(0, 3)}</span>
            </button>
          );
        })}
      </div>
      <div className="px-leg">
        <span><i className="sobra" />sobra</span>
        <span><i className="aperto" />apertado: sobra menos de 10% do que entra</span>
        <span><i className="falta" />falta</span>
      </div>
      {r.media ? (
        <label className="px-dia">
          <input type="checkbox" className="chk" checked={!S.semDia} onChange={trocarDia} />
          <span>
            Contar o dia a dia: <b>{R0(r.media.v)}</b> por mês
            <small className="mu">{r.media.cats.length > 0 && r.media.cats.join(', ') + (r.media.mais ? ' e outros' : '') + '. '}É a sua média {r.media.n > 1 ? 'dos últimos ' + r.media.n + ' meses' : 'do último mês'}.</small>
          </span>
        </label>
      ) : (
        <p className="mu px-dia">O dia a dia, como mercado e lazer, entra nesta conta depois do seu primeiro mês fechado.</p>
      )}
    </section>
  );
}

const SELO = { falta: ['bd r', 'falta'], aperto: ['bd y', 'apertado'], sobra: ['bd n', 'sobra'] };

/** O que a situação do mês quer dizer, contando o dinheiro do banco (quando a pessoa usa) */
function frase({ sobra, est, banco: b }) {
  if (est !== 'falta') return (est === 'aperto' ? 'Sobra pouco.' : 'Mês tranquilo.') + (b ? ' O banco deve terminar com ' + R0(b.fim) + '.' : '');
  const falta = 'Falta' + (sobra < -1.5 ? 'm ' : ' ') + R0(-sobra);
  if (!b) return falta + ' para fechar o mês.';
  if (b.fim >= 0) return falta + ', mas o dinheiro no banco cobre: o mês termina com ' + R0(b.fim) + '.';
  if (b.ini <= 0.5) return falta + ', e não deve ter dinheiro no banco para cobrir.';
  return falta + ', e o dinheiro no banco cobre ' + R0(b.ini) + '. Para fechar, faltam ' + R0(-b.fim) + '.';
}

function ContaDoMes({ x }) {
  const { abrir, irMes } = useUI();
  const [cls, selo] = SELO[x.est];
  const abrirMes = () => {
    irMes(x.m);
    window.scrollTo(0, 0); // o Mês abre do começo, não na altura em que esta página estava
  };
  const linha = (i, k) => (
    <div key={k} className="px-l">
      <span><b>{i.nome}</b><small className="mu">{i.det}</small></span>
      {(i.id || i.lem) && <button type="button" className="x ed" aria-label={'Mudar ' + i.nome} title="Mudar" onClick={() => abrir(i.lem ? <FormLembrete {...i.lem} /> : <GastoQueVem id={i.id} />)}><Icone n="editar" /></button>}
      <span className="v">{R0(i.v)}</span>
    </div>
  );
  return (
    <section className="sec px-conta" aria-label={'Conta de ' + mesMin(x.m)} aria-live="polite">
      <div className="sec-top">
        <h2>{nomeAno(x.m)}</h2>
        <span className="px-sit"><span className={cls}>{selo}</span><b className={x.est === 'falta' ? 'neg' : undefined}>{R0(x.sobra)}</b></span>
      </div>
      <p className="px-frase">{frase(x)}</p>
      <div className="px-tot"><b>Entra</b><b className="ent">+ {R0(x.totEntra)}</b></div>
      {x.entra.length ? x.entra.map(linha) : <p className="mu px-nada">Nada previsto para entrar.</p>}
      <div className="px-tot"><b>Sai</b><b>− {R0(x.totSai)}</b></div>
      {x.sai.length ? x.sai.map(linha) : <p className="mu px-nada">Nada previsto para sair.</p>}
      {x.vales.map((v) => (
        <div key={v.n} className="px-l px-vale">
          <span><b>{v.n}</b><small className="mu">fora desta conta: só paga comida</small></span>
          <span className="v mu">{R0(v.v)}</span>
        </div>
      ))}
      <div className="px-pe"><button type="button" className="btn sm" onClick={abrirMes}>Abrir {mesMin(x.m)} no Mês</button></div>
    </section>
  );
}

const QUANDO = { parcela: 'última parcela em ', divida: 'quita em ', assin: 'último mês: ' };

function OQueAcaba({ l }) {
  return (
    <section className="sec" aria-label="O que acaba">
      <h2>O que acaba</h2>
      <p className="mu hd">Quando termina, esse dinheiro volta a sobrar todo mês.</p>
      {l.map((f, i) => (
        <div key={i} className="px-l">
          <span><b>{f.nome}</b><small className="mu">{QUANDO[f.tipo] + mesMin(f.m)}</small></span>
          <span className="v ent">+ {R0(f.v)}<small className="mu">por mês</small></span>
        </div>
      ))}
    </section>
  );
}

function ForaDaConta({ l }) {
  const { abrir, setTab } = useUI();
  return (
    <section className="sec" aria-label="Fora da conta">
      <h2>Fora da conta</h2>
      <p className="mu hd">Sem valor por mês, não dá para prever.</p>
      {l.map(({ dv, v, podeCombinar }) => (
        <div key={dv.id} className="px-l">
          <span><b>Dívida com {dv.pessoa}</b><small className="mu">{R0(v)}{podeCombinar ? '' : ', quando puder pagar'}</small></span>
          <button type="button" className="btn sm" onClick={() => (podeCombinar ? abrir(<FormDivida id={dv.id} />) : setTab('mae'))}>{podeCombinar ? 'Combinar valor' : 'Ver em Dívidas'}</button>
        </div>
      ))}
    </section>
  );
}

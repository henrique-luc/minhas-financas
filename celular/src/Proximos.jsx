// Próximos meses no celular: quanto deve sobrar, a barra de cada mês e a conta do mês tocado.
// As contas são as de src/lib/proximos.js; os valores vão sem centavos, porque são previsão.

import { useState } from 'react';
import { S, commit } from '../../src/lib/store.js';
import { candidatosARepetir } from '../../src/lib/gastosFixos.js';
import { foraDaConta, oQueAcaba, proximosMeses } from '../../src/lib/proximos.js';
import { R0, addM, mesAtual, nomeMes, sum } from '../../src/lib/util.js';
import { FormDivida } from '../../src/paginas/Dividas.jsx';
import { QUANDO, SELO, frase } from '../../src/paginas/Proximos.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { TelaVazia } from '../../src/ui/comuns.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { QuaisRepetem } from '../../src/ui/Previstos.jsx';
import { ContasQueSeRepetem } from '../../src/dialogos/ContasQueSeRepetem.jsx';
import { GastoQueVem } from '../../src/dialogos/GastoQueVem.jsx';
import { Bt, Cab, Cartao, Escolher, Laranja, Ln, Rolagem } from './pecas.jsx';

const mesMin = (m) => nomeMes(m).toLowerCase();

export default function Proximos() {
  const { proxN: n, setProxN, abrir } = useUI();
  const [escolhido, setEscolhido] = useState(''); // '' = o mais apertado
  const r = proximosMeses(n);
  const mes = r.vazio ? null : r.meses.find((x) => x.m === escolhido) || r.pior;
  const temContas = r.vazio && candidatosARepetir().length > 0;
  const acaba = oQueAcaba(n);
  const fora = foraDaConta();
  return (
    <>
      <Cab titulo="Próximos meses">
        {!r.vazio && <Bt onClick={() => abrir(<Escolher titulo="Ver quantos meses?" opcoes={[[6, '6 meses'], [12, '12 meses']]} valor={n} aoEscolher={setProxN} />)}>{n} meses <Icone n="abaixo" tam={18} /></Bt>}
      </Cab>
      <Rolagem pagina="prox">
        {r.vazio ? (
          <TelaVazia sozinha titulo="Ainda não dá para ver longe" botao={temContas ? 'Escolher o que se repete' : 'Marcar contas que se repetem'} aoClicar={() => abrir(temContas ? <QuaisRepetem /> : <ContasQueSeRepetem />)}>
            Diga o que se repete todo mês, como salário e aluguel, e a previsão aparece aqui.
          </TelaVazia>
        ) : (
          <>
            <Resumo r={r} n={n} />
            <Grafico r={r} mes={mes} escolher={setEscolhido} />
            <ContaDoMes x={mes} />
            {acaba.length > 0 && (
              <Cartao titulo="O que acaba">
                <p className="c-nota">Quando termina, esse dinheiro volta a sobrar todo mês.</p>
                {acaba.map((f, i) => <Ln key={i} titulo={f.nome} sub={QUANDO[f.tipo] + mesMin(f.m)} v={'+ ' + R0(f.v)} vs="por mês" azul />)}
              </Cartao>
            )}
            {fora.length > 0 && <ForaDaConta l={fora} />}
          </>
        )}
      </Rolagem>
    </>
  );
}

function Resumo({ r, n }) {
  const fim = addM(mesAtual(), n);
  const falta = r.total < -0.5;
  return (
    <Laranja
      rotulo="Resumo do período"
      titulo={(falta ? 'Deve faltar até ' : 'Deve sobrar até ') + mesMin(fim) + ' de ' + fim.slice(0, 4)}
      valor={R0(Math.abs(r.total))}
      falta={falta}
      caixas={[[R0(r.pior.sobra), mesMin(r.pior.m) + ', o mais apertado'], r.banco !== null && [R0(r.banco), 'no banco no fim de ' + mesMin(fim)]]}
    >
      <p>{r.semEntrada ? <><b>Falta o seu salário nesta conta.</b> No Mês, toque nele em Entradas, em Editar e marque “Entrada fixa”.</> : <>Em média, <b>{R0(r.total / n)}</b> por mês.</>}</p>
    </Laranja>
  );
}

const ALTURA = 92;

function Grafico({ r, mes, escolher }) {
  const { toast } = useUI();
  const maior = Math.max(1, ...r.meses.map((x) => x.sobra));
  const menor = Math.min(0, ...r.meses.map((x) => x.sobra));
  const px = (v) => Math.round((v * ALTURA) / (maior - menor));
  const curto = (v) => (Math.abs(v) >= 9999.5 ? (v < 0 ? '−' : '') + Math.round(Math.abs(v) / 1000) + ' mil' : R0(v).replace(/R\$\s?/, '').replace('− ', '−'));
  const trocarDia = () => {
    if (S.semDia) delete S.semDia;
    else S.semDia = 1;
    commit();
    toast(S.semDia ? 'O dia a dia saiu da previsão, aqui e no Mês.' : 'O dia a dia voltou para a previsão, aqui e no Mês.');
  };
  return (
    <Cartao titulo="Sobra de cada mês">
      <p className="c-nota">Toque num mês para ver a conta dele.</p>
      <div className="c-gr" role="group" aria-label="Meses">
        {r.meses.map((x) => {
          const neg = x.sobra < 0;
          const barra = <i className={x.est} style={{ height: Math.max(4, Math.abs(px(x.sobra))) }} />;
          return (
            <button key={x.m} type="button" aria-pressed={x === mes} aria-label={nomeMes(x.m) + ' de ' + x.m.slice(0, 4) + ': ' + (neg ? 'faltam ' : 'sobram ') + R0(Math.abs(x.sobra))} onClick={() => escolher(x.m)}>
              {!neg && <><b>{curto(x.sobra)}</b>{barra}</>}
              {menor < 0 && <span className="c-gr-0" style={{ height: px(-menor) + 20 }}>{neg && <>{barra}<b>{curto(x.sobra)}</b></>}</span>}
              {mesMin(x.m).slice(0, 3)}
            </button>
          );
        })}
      </div>
      {r.media ? (
        <label className="px-dia">
          <input type="checkbox" className="chk" checked={!S.semDia} onChange={trocarDia} />
          <span>Contar o dia a dia: <b>{R0(r.media.v)}</b> por mês<small className="mu">É a sua média {r.media.n > 1 ? 'dos últimos ' + r.media.n + ' meses' : 'do último mês'} com mercado, lazer e outros.</small></span>
        </label>
      ) : (
        <p className="c-nota">O dia a dia, como mercado e lazer, entra nesta conta depois do seu primeiro mês fechado.</p>
      )}
    </Cartao>
  );
}

function ContaDoMes({ x }) {
  const { abrir, irMes } = useUI();
  const [cls, selo] = SELO[x.est];
  const linha = (i, k, sinal) => <Ln key={k} titulo={i.nome} sub={i.det} v={sinal + ' ' + R0(i.v)} azul={sinal === '+'} onClick={i.id ? () => abrir(<GastoQueVem id={i.id} />) : undefined} />;
  return (
    <Cartao titulo={nomeMes(x.m) + ' de ' + x.m.slice(0, 4)} lado={<span className={cls}>{selo}</span>}>
      <p className="c-nota c-frase">{frase(x)}</p>
      <div className="c-grupo"><span>Entra</span><span className="azul">+ {R0(x.totEntra)}</span></div>
      {x.entra.length ? x.entra.map((i, k) => linha(i, k, '+')) : <p className="c-nota">Nada previsto para entrar.</p>}
      <div className="c-grupo"><span>Sai</span><span>− {R0(x.totSai)}</span></div>
      {x.sai.length ? x.sai.map((i, k) => linha(i, k, '−')) : <p className="c-nota">Nada previsto para sair.</p>}
      {x.vales.map((v) => <Ln key={v.n} titulo={v.n} sub="fora desta conta: só paga comida" v={R0(v.v)} apagado />)}
      <div className="c-dois" style={{ marginTop: 10 }}>
        <button type="button" className="btn" onClick={() => abrir(<GastoQueVem mes={x.m} />)}>Gasto que vem</button>
        <button type="button" className="btn" onClick={() => irMes(x.m)}>Abrir {mesMin(x.m)}</button>
      </div>
    </Cartao>
  );
}

function ForaDaConta({ l }) {
  const { abrir, setTab } = useUI();
  return (
    <Cartao titulo="Fora da conta" lado={<span className="mu">{R0(sum(l))}</span>}>
      <p className="c-nota">Sem valor por mês, não dá para prever.</p>
      {l.map(({ dv, v, podeCombinar }) => (
        <Ln key={dv.id} titulo={'Dívida com ' + dv.pessoa} sub={R0(v) + (podeCombinar ? '' : ', quando puder pagar')} botao={<Bt onClick={() => (podeCombinar ? abrir(<FormDivida id={dv.id} />) : setTab('mae'))}>{podeCombinar ? 'Combinar' : 'Ver'}</Bt>} />
      ))}
    </Cartao>
  );
}

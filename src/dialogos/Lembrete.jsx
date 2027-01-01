// Janelas dos lembretes da Agenda: anotar ou mudar, adiar e apagar. Contas em src/lib/lembretes.js.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { acharLembrete, adiar, apagarLembrete, lembretesDoMes, pularVez, salvarLembrete } from '../lib/lembretes.js';
import { diasParaAdiar, seAdiar } from '../lib/agenda.js';
import { R0, addM, arrumarData, diaMes, ev, hoje, mesAtual, mesTexto, nomeMes, valorCampo } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor } from '../ui/comuns.jsx';

const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const diaDaSemana = (dt) => SEMANA[new Date(dt + 'T00:00').getDay()];
/** "terça-feira, 12 de janeiro" */
export const diaPorExtenso = (dt) => diaDaSemana(dt) + ', ' + diaMes(dt);

/** A vez de um lembrete, com a data dela já contando o adiamento */
function acharVez(id, vez) {
  const m = /^\d{4}-\d\d$/.test(vez) ? vez : vez === 'u' ? acharLembrete(id).dt.slice(0, 7) : vez + acharLembrete(id).dt.slice(4, 7);
  for (const i of [0, 1, 2, -1, 3, 12]) {
    const x = lembretesDoMes(addM(m, i)).find((y) => y.id === id && y.vez === vez);
    if (x) return x;
  }
  return null;
}

function Escolha({ rotulo, itens, valor, onChange, children }) {
  return (
    <div className="fl">
      {rotulo}
      <div className="segc" role="group" aria-label={rotulo}>
        {itens.map(([k, nome]) => <button key={k} type="button" className={valor === k ? 'on' : ''} aria-pressed={valor === k} onClick={() => onChange(k)}>{nome}</button>)}
      </div>
      {children}
    </div>
  );
}

/** id e vez: muda um que já existe. dt e d: o dia e o nome que já vêm preenchidos. */
export function FormLembrete({ id, vez, dt, d: nome }) {
  const { abrir, fechar, toast, mudou } = useUI();
  const [x] = useState(() => (id ? acharVez(id, vez) : null));
  const [d, setD] = useState(x ? x.d : nome || '');
  const [dia, setDia] = useState(x ? x.dt : dt || hoje());
  const [v, setV] = useState(x ? valorCampo(x.e.v) : '');
  const [rep, setRep] = useState(x ? x.rep : '');
  const [av, setAv] = useState(x ? x.av : 1);
  const data = arrumarData(dia);
  const valor = ev(v);

  const salvar = () => {
    if (!d.trim()) return toast('Diga o que é, como “Dentista”.');
    if (!data) return toast('Confira a data.');
    if (v.trim() && !(valor > 0)) return toast('Confira o valor, ou deixe em branco.');
    salvarLembrete({ id, vez, d: d.trim(), dt: data, v: valor, rep, av });
    commit();
    fechar();
    toast(x ? 'Lembrete mudado.' : 'Anotado! ' + d.trim() + ' ficou na Agenda, em ' + diaMes(data) + '.');
  };
  const apagar = () => {
    if (x.rep) return abrir(<PararLembrete x={x} />);
    const volta = apagarLembrete(id, vez);
    commit();
    fechar();
    mudou('“' + x.d + '” saiu da Agenda.', volta);
  };
  return (
    <Dialogo titulo={x ? 'Mudar lembrete' : 'Novo lembrete'} botoes={[['Salvar', salvar]]} extra={x ? ['Apagar', apagar] : undefined}>
      <div className="novo">
        <Campo rotulo="O que é" autoFocus placeholder="Ex.: dentista, renovar a CNH" value={d} onChange={(e) => setD(e.target.value)} />
        <div className="dupla">
          <Campo rotulo="Quando" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
          <CampoValor rotulo="Quanto custa (opcional)" valor={v} onChange={setV} />
        </div>
        {valor > 0 && data && <p className="mu agd-dica">{data.slice(0, 7) < mesAtual() ? 'Com valor, ele aparece nos Gastos como lembrete, até você pagar.' : 'Com valor, ele já conta na previsão de ' + mesTexto(data.slice(0, 7)) + ' e no saldo daquele dia.'}</p>}
        <Escolha rotulo="Repete" itens={[['', 'Não'], ['mes', 'Todo mês'], ['ano', 'Todo ano']]} valor={rep} onChange={setRep} />
        <Escolha rotulo="Avisar" itens={[[0, 'No dia'], [1, '1 dia antes'], [3, '3 dias antes']]} valor={av} onChange={setAv}>
          <small className="mu">O aviso aparece no Mês{window.coffree && window.coffree.guardarAgenda ? ' e, ao ligar o computador, no Windows' : ''}.</small>
        </Escolha>
      </div>
    </Dialogo>
  );
}

/** Apagar um que repete: só esta vez, ou parar de vez */
function PararLembrete({ x }) {
  const { fechar, mudou } = useUI();
  const quando = x.rep === 'ano' ? x.vez : mesTexto(x.vez);
  const pular = () => {
    const antes = structuredClone(S.lembretes);
    pularVez(x.id, x.vez);
    commit();
    fechar();
    mudou('“' + x.d + '” saiu de ' + quando + '.', () => {
      S.lembretes = antes;
      return true;
    });
  };
  const parar = () => {
    const volta = apagarLembrete(x.id, x.vez);
    commit();
    fechar();
    mudou('“' + x.d + '” parou de repetir.', volta);
  };
  return (
    <Dialogo titulo={x.d} apaga botoes={[[x.rep === 'ano' ? 'Pular só este ano' : 'Pular só este mês', pular], ['Parar de repetir', parar]]}>
      <p className="mu"><b>Pular</b>: some de {quando} e volta {x.rep === 'ano' ? 'no ano seguinte' : 'no mês seguinte'}.</p>
      <p className="mu"><b>Parar de repetir</b>: some de {quando} em diante. O que já foi feito continua na Agenda.</p>
    </Dialogo>
  );
}

/** Passar para outro dia, vendo como fica o dia mais apertado do mês */
export function AdiarLembrete({ x }) {
  const { fechar, toast } = useUI();
  const [dias] = useState(() => diasParaAdiar(x));
  const [como, setComo] = useState(dias.find((y) => y.por.startsWith('Depois')) ? dias.findIndex((y) => y.por.startsWith('Depois')) : 0);
  const [outro, setOutro] = useState(dias[dias.length - 1].dt);
  const dt = como === 'outro' ? arrumarData(outro) : dias[como].dt;
  const pior = x.v > 0 && dt && dt !== x.dt ? seAdiar(x, dt) : null;
  const mes = nomeMes(x.dt < mesAtual() ? mesAtual() : x.dt).toLowerCase();
  const salvar = () => {
    if (!dt) return toast('Confira a data.');
    adiar(x.id, x.vez, dt);
    commit();
    fechar();
    toast('“' + x.d + '” ficou para ' + diaPorExtenso(dt) + '.');
  };
  return (
    <Dialogo titulo={'Adiar “' + x.d + '”'} botoes={[['Adiar', salvar]]}>
      <div className="mt-ops" role="radiogroup" aria-label="Para quando">
        {dias.map((y, i) => (
          <label key={y.dt} className={'mt-op larga' + (como === i ? ' on' : '')}>
            <input type="radio" name="adiar" autoFocus={como === i} checked={como === i} onChange={() => setComo(i)} />
            <span><b>{y.por}</b><small>{diaPorExtenso(y.dt)}</small></span>
          </label>
        ))}
        <label className={'mt-op larga' + (como === 'outro' ? ' on' : '')}>
          <input type="radio" name="adiar" checked={como === 'outro'} onChange={() => setComo('outro')} />
          <span><b>Escolher o dia</b>{como !== 'outro' && <small>outra data</small>}</span>
        </label>
      </div>
      {como === 'outro' && <Campo rotulo="Novo dia" type="date" value={outro} onChange={(e) => setOutro(e.target.value)} />}
      {pior && <p className="mu agd-dica" role="status">Assim, o dia mais apertado de {mes} {pior.v < 0 ? 'fica em' : 'passa a ter'} <b>{R0(pior.v)}</b>.</p>}
      {x.rep && <p className="mu agd-dica">Muda só desta vez. As próximas continuam no dia {x.e.dia}.</p>}
    </Dialogo>
  );
}

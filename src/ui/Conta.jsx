// Faixa do resumo do Mês com o saldo de verdade da conta (contas em src/lib/conta.js).

import { useState } from 'react';
import { TECLADO_VALOR } from '../config.js';
import { S, commit } from '../lib/store.js';
import { anotarDiferenca, contaHoje, contaNoMes, informarConta } from '../lib/conta.js';
import { R, ev, lbl, nomeMes, resolverConta, valorCampo } from '../lib/util.js';
import { Dialogo, useUI } from './contexto.jsx';

export function Conta() {
  const { ym, abrir, toast } = useUI();
  const [aberta, setAberta] = useState(false);
  if (S.contaOff) return null;
  const c = contaNoMes(ym);
  if (!c) {
    const dispensar = () => {
      S.contaOff = 1;
      commit();
      toast('Tudo bem! Para usar depois, vá em Ajustes.');
    };
    return (
      <div className="conta vazia">
        <span className="conta-t">
          <b>Quer ver aqui quanto você tem no banco?</b>
          <span>Digite uma vez o valor que aparece no app do seu banco. Depois o Coffree soma e desconta o que você anotar.</span>
        </span>
        <span className="conta-bt">
          <button type="button" className="btn sm" onClick={() => abrir(<CorrigirConta />)}>Informar</button>
          <button type="button" className="conta-lk" onClick={dispensar}>Não quero usar</button>
        </span>
      </div>
    );
  }
  if (c.antes) return <p className="conta vazia"><span>O saldo no banco começa a valer em {lbl(c.antes)}, quando você informou.</span></p>;
  const mes = nomeMes(ym).toLowerCase();
  const textos = {
    atual: [['No banco hoje', c.hoje], ['Deve terminar ' + mes + ' com', c.fim]],
    passado: [['Começou com', c.ini], ['Terminou ' + mes + ' com', c.fim]],
    futuro: [['Deve começar com', c.ini], ['Deve terminar ' + mes + ' com', c.fim]],
  }[c.quando];
  return (
    <div className="conta">
      {textos.map(([rotulo, v]) => (
        <span key={rotulo} className="conta-v">
          <span>{rotulo}</span>
          <b className={v < -0.004 ? 'neg' : undefined}>{R(v)}</b>
        </span>
      ))}
      <button type="button" className="btn sm" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>{aberta ? 'Esconder conta' : 'Ver a conta'}</button>
      {aberta && <Linhas c={c} mes={mes} corrigir={() => abrir(<CorrigirConta />)} />}
    </div>
  );
}

/** A conta linha por linha: de quanto partiu, o que entrou e o que saiu */
export function Linhas({ c, mes, corrigir }) {
  const linha = (rotulo, v) => Math.abs(v) > 0.004 && (
    <div key={rotulo}><span>{rotulo}</span><span className={v < 0 ? 'sai' : 'ent'}>{(v < 0 ? '− ' : '+ ') + R(Math.abs(v))}</span></div>
  );
  const metas = (v, guardar) => (v < 0 ? linha('Voltou das metas', -v) : linha(guardar, -v));
  const fim = (rotulo, v) => <div className="conta-tot"><span>{rotulo}</span><span className={v < -0.004 ? 'sai' : undefined}>{R(v)}</span></div>;
  const { partes: p, falta: f } = c;
  const atual = c.quando === 'atual';
  const comecou = atual ? 'Já tinha em 1º de ' + mes : c.quando === 'passado' ? 'Tinha em 1º de ' + mes : 'Deve ter em 1º de ' + mes;
  return (
    <div className="conta-ls">
      <div><span>{comecou}</span><span>{R(c.ini)}</span></div>
      {c.informado && c.ini < -0.004 && <small className="mu">Ficou negativo pelo valor que você informou. Pode faltar anotar algum gasto de {mes}.</small>}
      {p && linha(atual ? 'Entrou até hoje' : 'Entrou', p.entrou)}
      {p && linha(atual ? 'Saiu até hoje' : 'Saiu', -p.saiu)}
      {p && metas(p.guardou, 'Guardou nas metas')}
      {atual && fim('No banco hoje', c.hoje)}
      {f && linha(atual ? 'Ainda deve entrar' : 'Deve entrar', f.entrou)}
      {f && linha('Pessoas te devolvem', f.volta)}
      {f && linha('Faturas para pagar', -f.faturas)}
      {f && linha('Dívidas para pagar', -f.dividas)}
      {f && linha(atual ? 'Outros gastos até o fim do mês' : 'Outros gastos', -f.saiu)}
      {f && linha('Dia a dia, pela sua média (estimativa)', -f.dia)}
      {f && metas(f.guardou, 'Vai para as metas')}
      {fim((c.quando === 'passado' ? 'Terminou ' : 'Deve terminar ') + mes + ' com', c.fim)}
      <p className="conta-dif"><b>Por que é diferente da sobra do mês?</b> A sobra conta só o que entrou e saiu em {mes}. Aqui a conta parte do que você já tinha antes.</p>
      {atual && <div className="conta-cor"><span className="mu">O banco mostra outro valor?</span><button type="button" className="btn sm" onClick={corrigir}>Corrigir</button></div>}
    </div>
  );
}

/** Informar pela primeira vez ou corrigir quando o banco mostra outro valor */
export function CorrigirConta() {
  const { fechar, toast } = useUI();
  const [app] = useState(contaHoje);
  const primeira = app === null;
  const [v, setV] = useState(primeira ? '' : app === 0 ? '0' : valorCampo(app));
  const [como, setComo] = useState('acertar');
  const valor = ev(v);
  const ok = !isNaN(valor);
  const dif = ok && !primeira ? Math.round((valor - app) * 100) / 100 : 0;
  const falta = dif < 0;
  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!ok) return toast('Informe o valor que aparece no banco.');
    if (!primeira && !dif) return fechar();
    if (dif && como === 'anotar') anotarDiferenca(dif);
    else informarConta(valor);
    commit();
    fechar();
    toast(dif && como === 'anotar' ? 'Anotado como “Acerto da conta” ' + (falta ? 'nos Gastos.' : 'nas Entradas.') : 'Pronto! No banco hoje: ' + R(valor) + '.');
  };
  return (
    <Dialogo titulo="Quanto você tem no banco hoje?" botoes={[[primeira ? 'Salvar' : 'Corrigir', salvar]]}>
      <form onSubmit={salvar}>
        <label className="fl">
          Valor que aparece no banco
          <input autoFocus inputMode={TECLADO_VALOR} placeholder="0,00" value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onBlur={(e) => setV(resolverConta(e.target.value))} />
          <small className="mu">Some todas as contas que usa no dia a dia. Não conte o que está guardado nas metas.</small>
        </label>
        {!primeira && (
          <p className="conta-dif" role="status">
            {!ok ? 'Digite um valor, como 3.235,00.' : !dif ? <>Está igual ao do app: <b>{R(app)}</b>.</> : <>Pelo app seriam <b>{R(app)}</b>. {falta ? 'Faltam' : 'Sobram'} <b>{R(Math.abs(dif))}</b>.</>}
          </p>
        )}
        {dif !== 0 && (
          <div role="radiogroup" aria-label="O que fazer com a diferença">
            <label className="conta-op">
              <input type="radio" name="como" checked={como === 'acertar'} onChange={() => setComo('acertar')} />
              <span><b>Só corrigir o saldo</b><small className="mu">Os gastos e as entradas do mês não mudam.</small></span>
            </label>
            <label className="conta-op">
              <input type="radio" name="como" checked={como === 'anotar'} onChange={() => setComo('anotar')} />
              <span>
                <b>Anotar {R(Math.abs(dif))} como {falta ? 'gasto' : 'entrada'}</b>
                <small className="mu">{falta ? 'Use se foi um gasto que você esqueceu de anotar.' : 'Use se foi um dinheiro que entrou e você esqueceu de anotar.'}</small>
              </span>
            </label>
          </div>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

// Janelas dos cartões em Ajustes: cartão novo (de crédito ou vale) e editar um vale.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { dicaFechamento, pagamentoExiste } from '../lib/ajustes.js';
import { R, addM, ev, mesAtual, nomeMes, valorCampo } from '../lib/util.js';
import { criarVale, jaEntrouNoMes, mudarRecarga, renomearVale, saldoDoVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor } from '../ui/comuns.jsx';
import { CorrigirVale } from './Vale.jsx';

const CORES = ['#7A3FC4', '#257DE0', '#F47230', '#00B894', '#E24D8B', '#F2A600', '#008A17', '#2A1A12'];
/** A primeira cor que nenhum cartão ou vale usa ainda, começando pela preferida */
const corLivre = (preferida) => {
  const usadas = S.cards.concat(S.vales || []).map((c) => (c.c || '').toLowerCase());
  return [preferida, ...CORES].find((c) => !usadas.includes(c.toLowerCase())) || preferida;
};

export function Paleta({ cor, mudar, rotulo = 'Cor do cartão' }) {
  return (
    <div className="aj-cores" role="radiogroup" aria-label={rotulo}>
      {CORES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c.toLowerCase() === (cor || '').toLowerCase()}
          aria-label={'Cor ' + c}
          className={c.toLowerCase() === (cor || '').toLowerCase() ? 'on' : ''}
          style={{ background: c }}
          onClick={() => mudar(c)}
        />
      ))}
      <label className="bd aj-outra">
        Outra cor…
        <input type="color" value={cor || '#7A3FC4'} onChange={(e) => mudar(e.target.value)} />
      </label>
    </div>
  );
}

export const lerDia = (x) => {
  const n = parseInt(x);
  return n >= 1 && n <= 31 ? n : null;
};

/** Duas opções lado a lado: [[valor, rótulo], [valor, rótulo]] */
function Dois({ rotulo, itens, valor, mudar }) {
  return (
    <div className="segc q2" role="group" aria-label={rotulo}>
      {itens.map(([k, nome]) => (
        <button key={nome} type="button" className={valor === k ? 'on' : ''} aria-pressed={valor === k} onClick={() => mudar(k)}>{nome}</button>
      ))}
    </div>
  );
}

/** Nome, quanto entra, o que sobra e cor: iguais ao criar e ao editar. children = o saldo de hoje */
function CamposVale({ f, mudar, aviso, children }) {
  return (
    <>
      <Campo rotulo="Nome" autoFocus placeholder="Ex.: Vale alimentação" value={f.n} onChange={(e) => mudar({ n: e.target.value })} />
      <div className="dupla">
        <CampoValor rotulo="Quanto entra por mês" valor={f.v} onChange={(v) => mudar({ v })} />
        <Campo rotulo="Dia em que entra" type="number" min="1" max="31" inputMode="numeric" placeholder="Ex.: 1" value={f.dia} onChange={(e) => mudar({ dia: e.target.value })} />
      </div>
      {aviso && <p className="mu">{aviso}</p>}
      {children}
      <div className="fl vale-sobra">
        O que sobra no fim do mês
        <Dois rotulo="O que sobra no fim do mês" itens={[[false, 'Acumula'], [true, 'Zera']]} valor={f.z} mudar={(z) => mudar({ z })} />
        <small>{f.z ? 'O que sobrar se perde quando entra o valor novo.' : 'O que sobrar soma com o valor novo.'}</small>
      </div>
      <div className="fl">
        Cor
        <Paleta cor={f.c} mudar={(c) => mudar({ c })} rotulo="Cor do vale" />
      </div>
    </>
  );
}

/** O que falta preencher no vale ('' = tudo certo). atual = nome que ele já tem */
function erroDoVale(f, atual) {
  const n = f.n.trim();
  if (!n) return 'Digite o nome do vale.';
  if (pagamentoExiste(n, atual)) return 'Já existe um cartão ou pagamento com esse nome.';
  if (!(ev(f.v) >= 0)) return 'Digite quanto entra por mês.';
  if (!lerDia(f.dia)) return 'Digite o dia em que entra, de 1 a 31.';
  return '';
}

export function NovoCartao() {
  const { fechar, toast } = useUI();
  const [vale, setVale] = useState(false);
  const [f, setF] = useState({ n: '', c: '', cl: '', vc: '', v: '', dia: '', s: '', z: false });
  const mudar = (x) => setF((a) => ({ ...a, ...x }));
  const cor = f.c || corLivre(vale ? '#257DE0' : CORES[0]);
  const dias = { cl: lerDia(f.cl), vc: lerDia(f.vc) };

  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const n = f.n.trim();
    if (vale) {
      const erro = erroDoVale(f) || (ev(f.s) >= 0 ? '' : 'Digite quanto o vale tem hoje.');
      if (erro) return toast(erro);
      criarVale({ n, c: cor, s: ev(f.s), v: ev(f.v), dia: lerDia(f.dia), z: f.z });
    } else {
      if (!n) return toast('Digite o nome do cartão.');
      if (pagamentoExiste(n)) return toast('Já existe um cartão ou pagamento com esse nome.');
      S.cards.push({ n, c: cor, ...(dias.cl ? { cl: dias.cl } : {}), ...(dias.vc ? { vc: dias.vc } : {}) });
      if (!S.defCard) S.defCard = n;
    }
    commit();
    fechar();
    toast(n + (vale ? ' cadastrado. Ao anotar uma compra, ele aparece no pagamento.' : ' cadastrado.'));
  };

  return (
    <Dialogo titulo="Novo cartão" botoes={[['Salvar', salvar]]}>
      <form className="novo" onSubmit={salvar}>
        <Dois rotulo="Tipo do cartão" itens={[[false, 'Crédito'], [true, 'Vale']]} valor={vale} mudar={setVale} />
        <p className="mu vale-p">{vale ? 'Vale: tem um saldo que diminui a cada compra. Não tem fatura.' : 'Crédito: as compras se juntam numa fatura, que você paga no vencimento.'}</p>
        {vale ? (
          <CamposVale f={{ ...f, c: cor }} mudar={mudar}>
            <CampoValor rotulo="Quanto tem hoje" valor={f.s} onChange={(s) => mudar({ s })} ajuda="Veja no aplicativo do vale. Cada compra anotada desconta daqui." />
          </CamposVale>
        ) : (
          <>
            <Campo rotulo="Nome" autoFocus placeholder="Ex.: Nubank" value={f.n} onChange={(e) => mudar({ n: e.target.value })} />
            <div className="dupla">
              <Campo rotulo="Dia em que fecha" type="number" min="1" max="31" inputMode="numeric" placeholder="Ex.: 21" value={f.cl} onChange={(e) => mudar({ cl: e.target.value })} />
              <Campo rotulo="Dia em que vence" type="number" min="1" max="31" inputMode="numeric" placeholder="Ex.: 28" value={f.vc} onChange={(e) => mudar({ vc: e.target.value })} />
            </div>
            <p className="mu vale-p">{dicaFechamento(dias)}</p>
            <div className="fl">
              Cor
              <Paleta cor={cor} mudar={(c) => mudar({ c })} />
            </div>
          </>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

/** ja = o que estava preenchido antes de ir em "Corrigir saldo" */
export function EditarVale({ id, ja }) {
  const { abrir, fechar, toast } = useUI();
  const vale = S.vales.find((v) => v.id === id);
  const r = vale.rec[vale.rec.length - 1];
  const [f, setF] = useState(ja || { n: vale.n, c: vale.c, v: valorCampo(r.v) || '0', dia: String(r.dia), z: !!r.z });
  const mudou = Math.abs((ev(f.v) || 0) - r.v) > 0.004 || lerDia(f.dia) !== r.dia || f.z !== !!r.z;
  const cur = mesAtual();

  const salvar = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const erro = erroDoVale(f, vale.n);
    if (erro) return toast(erro);
    if (f.n.trim() !== vale.n) renomearVale(vale, f.n.trim());
    vale.c = f.c;
    mudarRecarga(vale, { v: ev(f.v), dia: lerDia(f.dia), z: f.z });
    commit();
    fechar();
    toast(vale.n + ' alterado. Hoje tem ' + R(saldoDoVale(vale)) + '.');
  };

  return (
    <Dialogo titulo="Editar vale" botoes={[['Salvar', salvar]]}>
      <form className="novo" onSubmit={salvar}>
        <CamposVale
          f={f}
          mudar={(x) => setF((a) => ({ ...a, ...x }))}
          aviso={mudou && jaEntrouNoMes(vale) && 'O que entrou em ' + nomeMes(cur).toLowerCase() + ' não muda. A mudança vale a partir de ' + nomeMes(addM(cur, 1)).toLowerCase() + '.'}
        >
          <p className="vale-dica">
            Hoje tem <b>{R(saldoDoVale(vale))}</b>. O valor está diferente?{' '}
            <button type="button" className="lnk" onClick={() => abrir(<CorrigirVale id={id} voltar={() => abrir(<EditarVale id={id} ja={f} />)} />)}>Corrigir saldo</button>
          </p>
        </CamposVale>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

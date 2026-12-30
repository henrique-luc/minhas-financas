// Um lançamento no celular: a linha da lista e a folha que sobe quando se toca nela, com os
// detalhes e o que dá para fazer. Editar, dividir e estornar abrem as janelas do computador.

import { S, commit, useDados } from '../../src/lib/store.js';
import { ofs, ovs, pc } from '../../src/lib/calc.js';
import { apagarLancamento } from '../../src/lib/lixeira.js';
import { acharMeta } from '../../src/lib/metas.js';
import { desfazerPagamento } from '../../src/lib/recebidos.js';
import { entradaFixa } from '../../src/lib/entradasFixas.js';
import { gastoFixo } from '../../src/lib/gastosFixos.js';
import { ehVale } from '../../src/lib/vales.js';
import { R, br, hoje, lbl, uid } from '../../src/lib/util.js';
import { useUI } from '../../src/ui/contexto.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { IconeCategoria } from '../../src/ui/IconeCategoria.jsx';
import { PagarPrevisto, Pular } from '../../src/ui/Previstos.jsx';
import { DividirGasto, EditarLancamento, SomarValor } from '../../src/dialogos/Lancamentos.jsx';
import { Estorno } from '../../src/dialogos/Estorno.jsx';
import { GastoQueVem } from '../../src/dialogos/GastoQueVem.jsx';
import { QuantoPagou } from '../../src/dialogos/Recebidos.jsx';
import { Bt, Folha, Ln } from './pecas.jsx';
import { diaFalado, porExtenso } from './dias.js';

const TIPO = { in: 'Entrada', inv: 'Guardado', divpag: 'Pagamento de dívida', fixo: 'Fixo', var: 'Dia a dia' };
const ICONE = { in: 'entrada', inv: 'guardado', divpag: 'dividas' };
const nomes = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);
const tirou = (t) => t.k === 'inv' && t.v < 0; // saiu de uma meta e voltou para o saldo
const junta = (l) => l.filter(Boolean).join(' · ');

/** "R$ 48,00", "− R$ 20,00" no estorno, "+ R$ 300,00" no que voltou da meta */
const valor = (t) => (tirou(t) ? '+ ' : t.v < 0 ? '− ' : '') + R(Math.abs(t.v));

export function LinhaLancamento({ t, comData }) {
  const { abrir } = useUI();
  const outros = ofs(t);
  const gasto = t.k === 'var' || t.k === 'fixo';
  const meta = t.k === 'inv' && acharMeta(t.meta);
  const sub = gasto
    ? junta([t.c, t.par && 'parcela ' + t.par, t.pay, !t.est && outros.length && 'com ' + nomes(outros.map((o) => o.w))])
    : junta([meta && meta.n !== t.d && (tirou(t) ? 'voltou de ' : 'para ') + meta.n, t.par && 'parcela ' + t.par]);
  return (
    <Ln
      icone={<IconeCategoria c={t.c} n={ICONE[t.k]} />}
      titulo={<>{t.d}{t.est && <span className="tag az">estorno</span>}</>}
      sub={junta([comData && t.date && (gasto ? br(t.date).slice(0, t.date.slice(0, 4) === hoje().slice(0, 4) ? 5 : 10) : porExtenso(t.date)), sub])}
      v={valor(t)}
      azul={t.k === 'in' || t.v < 0}
      vs={!t.est && outros.length > 0 && 'sua parte ' + R(t.v - ovs(t))}
      onClick={() => abrir(<Lancamento t={t} />)}
    />
  );
}

/** A folha do lançamento */
export function Lancamento({ t: era }) {
  useDados();
  const { abrir, fechar, setTab, apagou, mudou } = useUI();
  const t = era.as ? era : S.tx.find((x) => x.id === era.id);
  if (!t) return null;
  const gasto = t.k === 'var' || t.k === 'fixo';
  const outros = ofs(t);
  const meta = t.k === 'inv' && acharMeta(t.meta);
  const mes = t.m || t.date.slice(0, 7);
  const apagar = () => {
    const desfazer = apagarLancamento(t.id);
    fechar();
    if (!desfazer) return;
    commit();
    if (desfazer.estornos) mudou('“' + t.d + '” e o estorno dele foram apagados.', desfazer);
    else apagou(t.d || 'Lançamento', desfazer);
  };
  const linhas = [
    ['Quando', diaFalado(t.date).replace(/^H/, 'h').replace(/^O/, 'o')],
    mes !== t.date.slice(0, 7) && [S.cards.some((c) => c.n === t.pay) ? 'Fatura de' : 'Conta em', lbl(mes)],
    gasto && t.pay && [t.est ? 'Voltou em' : 'Pagou com', t.pay],
    ['Tipo', t.est ? 'Estorno' : t.as ? 'Assinatura' : tirou(t) ? 'Voltou da meta' : TIPO[t.k]],
    t.par && ['Parcela', t.par.replace('/', ' de ')],
    meta && ['Meta', meta.n],
    !t.est && outros.length > 0 && ['Dividido', outros.map((o) => o.w + ' ' + R(o.v)).join(', ')],
    !t.est && outros.length > 0 && ['Sua parte', R(t.v - ovs(t))],
    t.x && t.x.length > 0 && ['Somado depois', t.x.map((v) => R(v)).join(', ')],
  ].filter(Boolean);
  return (
    <Folha titulo={t.d} sub={gasto ? t.c || 'Sem categoria' : ''} icone={<IconeCategoria c={t.c} n={ICONE[t.k]} />}>
      <p className="c-vg">{valor(t)}</p>
      <dl className="c-dl">{linhas.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + 'v'}>{v}</dd>])}</dl>
      {t.as ? (
        <button type="button" className="btn c-g" onClick={() => { fechar(); setTab('str'); }}>Ver em Assinaturas</button>
      ) : (
        <div className="c-dois">
          <button type="button" className="btn" onClick={() => abrir(<EditarLancamento id={t.id} />)}><Icone n="editar" />Editar</button>
          {gasto && !t.est && <button type="button" className="btn" onClick={() => abrir(<DividirGasto id={t.id} />)}><Icone n="pessoas" />Dividir</button>}
          {gasto && !t.est && t.v > 0 && <button type="button" className="btn" onClick={() => abrir(<Estorno compra={t.id} />)}><Icone n="desfazer" />Estornar</button>}
          {t.k === 'in' && <button type="button" className="btn" onClick={() => abrir(<SomarValor id={t.id} />)}><Icone n="mais" />Somar</button>}
          <button type="button" className="btn c-apaga" onClick={apagar}><Icone n="excluir" />Apagar</button>
        </div>
      )}
    </Folha>
  );
}

/** Gasto que se repete e ainda não foi anotado neste mês */
export function LinhaPrevisto({ p, icone = true }) {
  const { abrir } = useUI();
  const outros = ovs(p);
  return (
    <div className="c-previsto">
      <Ln
        icone={icone && <IconeCategoria c={p.c} />}
        titulo={p.d}
        sub={junta([p.so ? 'só neste mês' : 'dia ' + p.dia, p.pay, ehVale(p.pay) && 'sai do vale', outros > 0.004 && 'sua parte ' + R(p.v - outros)])}
        v={R(p.v)}
        apagado
      />
      <div className="c-lado">
        <Bt onClick={() => abrir(<PagarPrevisto p={p} />)}><Icone n="ok" />Paguei</Bt>
        {p.so ? <Bt onClick={() => abrir(<GastoQueVem id={p.id} />)}>Mudar</Bt> : <Bt onClick={() => abrir(<Pular p={p} m={p.m} fixo={gastoFixo(p.id)} gasto />)}>Pular</Bt>}
      </div>
    </div>
  );
}

/** Entrada que se repete e ainda não chegou */
export function LinhaEntradaPrevista({ p }) {
  const { abrir, toast } = useUI();
  const chegou = () => {
    S.tx.push({ id: uid(), k: 'in', date: p.date, m: p.date.slice(0, 7), d: p.d, c: '', pay: '', par: '', v: p.v, paid: false, ef: p.id });
    commit();
    toast(p.d + ' confirmado nas Entradas. Se o valor veio diferente, toque nele para editar.');
  };
  return (
    <div className="c-previsto">
      <Ln titulo={p.d} sub={'dia ' + p.dia + ', ainda não chegou'} v={R(p.v)} apagado />
      <div className="c-lado">
        <Bt onClick={chegou}><Icone n="ok" />Chegou</Bt>
        <Bt onClick={() => abrir(<Pular p={p} m={p.date.slice(0, 7)} fixo={entradaFixa(p.id)} />)}>Pular</Bt>
      </div>
    </div>
  );
}

/** O que uma pessoa pagou: entra nas Entradas do mês */
export function Recebido({ g, nome }) {
  const { abrir, fechar, mudou } = useUI();
  const desfazer = () => {
    const voltar = desfazerPagamento(g.key, g.pg);
    commit();
    fechar();
    mudou('Recebimento de ' + g.w + ' desfeito.', voltar);
  };
  return (
    <Folha titulo={nome} sub={g.as ? g.nomes.join(', ') + ' (' + g.w + ')' : 'divisão de gastos'}>
      <p className="c-vg">{R(g.v)}</p>
      <dl className="c-dl">
        <dt>Quando</dt><dd>{g.date ? br(g.date) : 'sem data'}</dd>
        {g.atrasoDe && <><dt>Era de</dt><dd>{lbl(g.atrasoDe)}</dd></>}
      </dl>
      <div className="c-dois">
        <button type="button" className="btn" onClick={() => abrir(<QuantoPagou chave={g.key} id={g.pg} />)}><Icone n="editar" />Corrigir</button>
        <button type="button" className="btn" onClick={desfazer}><Icone n="desfazer" />Desfazer</button>
      </div>
    </Folha>
  );
}

/** A cor do cartão antes do nome dele */
export const Bolinha = ({ n }) => <i className="c-cor" style={{ '--c': pc(n) }} />;

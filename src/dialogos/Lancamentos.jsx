// Janelas ligadas aos lançamentos: editar, dividir com pessoas e somar valor.

import { useState } from 'react';
import { CELULAR, DICA_CONTA, TECLADO_VALOR } from '../config.js';
import { S, commit } from '../lib/store.js';
import { ofs, ovs, formasPagamento, proximasParcelas } from '../lib/calc.js';
import { R, addM, arrumarData, ev, lbl, mIdx, norm, sum, uid, valorCampo } from '../lib/util.js';
import { nomesPessoas } from '../lib/ajustes.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, CampoValor, SelectCategoria } from '../ui/comuns.jsx';
import { acharMeta, guardado, metasAbertas } from '../lib/metas.js';
import { definirRepeticao, repeteTodoMes } from '../lib/entradasFixas.js';
import { gastoRepete, repetirGasto } from '../lib/gastosFixos.js';
import { mesAoEditar } from '../lib/faturas.js';
import { MesDestino } from '../ui/MesDestino.jsx';
import { ehVale, vdDaCompra } from '../lib/vales.js';
import { acertarEstornos, compraDe, estornosDe } from '../lib/estornos.js';
import { Estorno } from './Estorno.jsx';
import { DicaVale } from './Vale.jsx';
import { AvisoJaPagou } from './Recebidos.jsx';
import { incluirNoPagamento } from '../lib/recebidos.js';
import Icone from '../ui/Icone.jsx';

function acharLancamento(id) {
  return S.tx.find((x) => x.id === id);
}

/** voltar: a janela que abriu esta (a da fatura), para onde ir ao salvar ou cancelar */
export function EditarLancamento({ id, voltar }) {
  const { fechar, toast, abrir } = useUI();
  const t = acharLancamento(id);
  const [d, setD] = useState(t ? t.d : '');
  const [dt, setDt] = useState(t ? t.date : '');
  const [v, setV] = useState(t ? Math.abs(t.v).toFixed(2).replace('.', ',') : '');
  const [meta, setMeta] = useState(t && acharMeta(t.meta) ? t.meta : '');
  const [k, setK] = useState(t ? t.k : '');
  const [c, setC] = useState(t ? t.c || '' : '');
  const pays = formasPagamento().filter((n) => !(t && t.par && ehVale(n))); // no vale não dá para parcelar
  if (t && t.pay && pays.indexOf(t.pay) < 0) pays.push(t.pay);
  const [pay, setPay] = useState(t ? (pays.includes(t.pay) ? t.pay : pays[0]) : '');
  const [repetir, setRepetir] = useState(t ? repeteTodoMes(t) || gastoRepete(t) : false);
  const [mes, setMes] = useState(''); // mês escolhido à mão ('' = segue a data e o cartão)
  const [desconta, setDesconta] = useState(); // compra de antes do saldo informado do vale
  if (!t) return null;
  if (t.est) return <Estorno id={id} voltar={voltar} />;
  const prox = t.par ? proximasParcelas(t) : [];

  const gasto = t.k === 'fixo' || t.k === 'var';
  const antes = mesDe(t);
  const dataNova = dt && dt !== t.date ? arrumarData(dt) : t.date;
  const sugerido = dataNova ? mesAoEditar(t, { date: dataNova, pay: gasto ? pay : t.pay, k }) : antes;
  const destino = mes || sugerido;
  const tirou = t.k === 'inv' && t.v < 0; // dinheiro tirado de uma meta: valor negativo
  const invOuDivida = !tirou && (t.k === 'inv' || t.k === 'divpag');

  // Passa o que está nos campos para o lançamento. Devolve false se algo estiver errado.
  const aplicarCampos = () => {
    const valor = ev(v) || 0;
    if (!d.trim() || !(valor > 0)) {
      toast('Preencha a descrição e um valor maior que zero.');
      return false;
    }
    const data = dataNova;
    if (!data) {
      toast('Confira o ano da data.');
      return false;
    }
    const daMeta = tirou && acharMeta(t.meta);
    if (daMeta && valor + t.v > guardado(daMeta) + 0.004) {
      toast('A meta ' + daMeta.n + ' não tem tudo isso. Dá para tirar até ' + R(guardado(daMeta) - t.v) + '.');
      return false;
    }
    if (ovs(t) > valor + 0.004) {
      toast('A soma das partes das outras pessoas passa do novo valor. Ajuste primeiro a divisão.');
      return false;
    }
    const mudouData = data !== t.date;
    t.d = d.trim();
    if (t.m || destino !== data.slice(0, 7)) t.m = destino;
    t.date = data;
    t.v = tirou ? -valor : valor;
    if (invOuDivida) {
      t.k = k;
      if (k === 'inv' && meta) t.meta = meta;
      else delete t.meta;
    }
    if (gasto) {
      const eraPay = t.pay;
      t.k = k;
      t.c = c;
      t.pay = pay;
      t.vd = vdDaCompra(pay, data, { t, desconta });
      if (t.vd === undefined) delete t.vd;
      acertarEstornos(t, eraPay);
    }
    if (t.k === 'in' && (repetir || t.ef)) definirRepeticao(t, repetir);
    if (gasto && !t.par) {
      const repete = repetir && k === 'fixo'; // virou gasto do dia a dia: para de repetir
      if (repete || t.ef) repetirGasto(t, repete, mudouData);
    }
    return true;
  };

  const salvar = (aplicar) => {
    const eraData = t.date;
    if (!aplicarCampos()) return;
    aplicar = aplicar === true && prox.length > 0;
    if (aplicar) {
      copiarParaProximas(t, prox, { dados: true, divisao: true });
      const passo = mIdx(destino) - mIdx(antes);
      prox.forEach((x) => {
        if (passo) x.m = addM(mesDe(x), passo);
        if (t.date !== eraData && x.date === eraData) x.date = t.date; // a data da compra é a mesma em todas
      });
      acertarEstornos(t);
    }
    commit();
    (voltar || fechar)();
    if (aplicar) avisoParcelas(toast, prox.length);
    else toast(destino === antes ? 'Anotado!' : 'Anotado! Foi para ' + lbl(destino) + '.');
  };

  // Dividir e estornar abrem outra janela: o que foi mudado aqui é salvo antes
  const abrirDepois = (janela) => {
    if (!aplicarCampos()) return;
    commit();
    abrir(janela);
  };
  const compra = gasto ? compraDe(t) : null;
  const tipos = gasto ? [['var', 'Dia a dia'], ['fixo', 'Fixo']] : invOuDivida ? [['inv', 'Guardar'], ['divpag', 'Dívida']] : null;

  return (
    <Dialogo
      titulo="Editar lançamento"
      botoes={[['Salvar', () => salvar(false)]]}
      extra={prox.length ? ['Aplicar às próximas', () => salvar(true)] : null}
      aoCancelar={voltar}
    >
      <div className="novo">
        {tipos && (
          <div className="segc q2" role="group" aria-label="Tipo">
            {tipos.map(([x, rotulo]) => (
              <button key={x} type="button" className={k === x ? 'on' : ''} aria-pressed={k === x} onClick={() => setK(x)}>{rotulo}</button>
            ))}
          </div>
        )}
        <Campo rotulo="Descrição" value={d} onChange={(e) => setD(e.target.value)} />
        <div className="dupla">
          <CampoValor rotulo="Valor" valor={v} onChange={setV} ajuda={DICA_CONTA} />
          <Campo rotulo="Data" type="date" value={dt} onChange={(e) => { setDt(e.target.value); setMes(''); }} />
          {gasto && (
            <>
              <label className="fl">
                Categoria
                <SelectCategoria value={c} onChange={setC} />
              </label>
              <label className="fl">
                Pagamento
                <select value={pay} onChange={(e) => setPay(e.target.value)}>
                  {pays.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
        {gasto && <DicaVale pay={pay} data={dataNova} valor={ev(v)} t={t} desconta={desconta} onDesconta={setDesconta} />}
        {t.k !== 'divpag' && dataNova && <MesDestino gasto={gasto} pay={pay} sugerido={sugerido} valor={destino} antes={antes} onChange={setMes} />}
        {invOuDivida && k === 'inv' && metasAbertas(meta).length > 0 && (
          <label className="fl">
            Meta
            <select value={meta} onChange={(e) => setMeta(e.target.value)}>
              <option value="">Nenhuma, só guardar</option>
              {metasAbertas(meta).map((g) => <option key={g.id} value={g.id}>{g.n}</option>)}
            </select>
          </label>
        )}
        {tirou && <p className="mu">Dinheiro que saiu {acharMeta(t.meta) ? 'da meta ' + acharMeta(t.meta).n : 'de uma meta'} e voltou para o saldo do mês.</p>}
        {(t.k === 'in' || (gasto && k === 'fixo' && !t.par)) && (
          <label className="vale-desc">
            <input type="checkbox" className="chk" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} />
            <span>
              <b>{t.k === 'in' ? 'Entrada fixa, repete todo mês' : 'Repete todo mês'}</b>
              <small>
                {t.k === 'in'
                  ? (repetir ? 'Nos próximos meses aparece como prevista até você confirmar, com este valor e este dia.' : 'Marque para as que se repetem, como o salário.')
                  : (repetir ? 'Nos próximos meses aparece como previsto até você anotar, com este valor.' : 'Marque para contas como aluguel, luz e internet.')}
              </small>
            </span>
          </label>
        )}
        {gasto && (
          <div className="mais ed-mais">
            <button type="button" className="btn sm" title="O que você mudou acima é salvo antes" onClick={() => abrirDepois(<DividirGasto id={t.id} voltar={voltar} />)}>
              {ofs(t).length ? 'Mudar divisão…' : 'Dividir com alguém…'}
            </button>
            {compra && (
              <span className="mu">
                {compra.voltou > 0.004 ? 'Voltaram ' + R(compra.voltou) + '. ' : 'O dinheiro voltou? '}
                {compra.resta > 0.004 ? (
                  <button type="button" className="lnk" title="O que você mudou acima é salvo antes" onClick={() => abrirDepois(<Estorno compra={compra.id} voltar={voltar} />)}>{compra.voltou > 0.004 ? 'Lançar outro estorno' : 'Lançar estorno'}</button>
                ) : (
                  <button type="button" className="lnk" onClick={() => abrirDepois(<Estorno id={estornosDe(compra).pop().id} voltar={voltar} />)}>Ver estorno</button>
                )}
              </span>
            )}
            {ofs(t).length > 0 && <p className="mu">Com {ofs(t).map((q) => q.w + ' ' + R(q.v)).join(', ')} (sua parte {R(t.v - ovs(t))}).</p>}
          </div>
        )}
        {prox.length > 0 && <NotaParcelas t={t} prox={prox} oQue="descrição, valor, tipo, categoria, pagamento e divisão" />}
      </div>
    </Dialogo>
  );
}

export function SomarValor({ id }) {
  const { fechar, toast } = useUI();
  const [x, setX] = useState('');
  const t = acharLancamento(id);
  if (!t) return null;
  const somar = () => {
    const v = ev(x) || 0;
    if (!(v > 0)) {
      toast('Informe um valor maior que zero.');
      return;
    }
    t.v = Math.round((t.v + v) * 100) / 100;
    t.x = (t.x || []).concat(v);
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Somar ao valor" botoes={[['Somar', somar]]}>
      <p className="mu">{t.d}: {R(t.v)}. Informe o valor extra que você recebeu (pode somar, ex.: 50+30).</p>
      <Campo rotulo="Valor a somar (R$)" inputMode={TECLADO_VALOR} value={x} onChange={(e) => setX(e.target.value)} autoFocus />
    </Dialogo>
  );
}

/** Dividir um gasto já lançado. voltar: para onde ir depois, se não for só fechar */
export function DividirGasto({ id, voltar }) {
  const { toast } = useUI();
  const t = acharLancamento(id);
  if (!t) return null;
  const atuais = ofs(t);
  const prox = t.par ? proximasParcelas(t) : [];
  const levar = (aplicar) => {
    if (!aplicar || !prox.length) return;
    const pequena = prox.find((x) => x.v + 0.004 < ovs(t));
    if (pequena) {
      toast('A divisão passa do valor da parcela ' + pequena.par + '. Só esta parcela foi alterada.');
      return;
    }
    copiarParaProximas(t, prox, { divisao: true });
    avisoParcelas(toast, prox.length);
  };
  return (
    <DividirComPessoas
      titulo="Dividir gasto"
      total={t.v}
      lista={atuais}
      mes={mesDe(t)}
      id={t.id}
      voltar={voltar}
      aoSalvar={(l, aplicar, pagos) => {
        delete t.o;
        if (l.length) t.os = l;
        else delete t.os;
        pagos.forEach((w) => incluirNoPagamento(t, w));
        levar(aplicar);
        acertarEstornos(t);
        commit();
      }}
      aoRemover={
        atuais.length
          ? () => {
              delete t.o;
              delete t.os;
              acertarEstornos(t);
              commit();
            }
          : null
      }
      aoAplicarNasProximas={prox.length > 0}
    >
      {prox.length > 0 && <NotaParcelas t={t} prox={prox} oQue="a divisão" />}
    </DividirComPessoas>
  );
}

/**
 * Janela "Dividir com pessoas": cada linha é uma pessoa e quanto ela paga.
 * mes e id (vazio = novo) são do gasto: quem já pagou esse mês ganha um aviso, e o que já foi marcado nele vem em jaPagou.
 * aoSalvar recebe [{w: nome, v: valor}], se é para as próximas parcelas e os nomes de quem já pagou esta parte também.
 * voltar: a janela que abriu esta, para onde ir ao salvar ou cancelar (sem ela, só fecha).
 */
export function DividirComPessoas({ titulo, total, lista, mes, id, jaPagou = [], aoSalvar, aoRemover, aoAplicarNasProximas, voltar, children }) {
  const { fechar, toast } = useUI();
  const sair = voltar || fechar;
  const [linhas, setLinhas] = useState(() => {
    const l = (lista || []).map((q) => ({ w: q.w, t: valorCampo(q.v) }));
    return l.length ? l : [{ w: '', t: '' }];
  });
  const [incluirVoce, setIncluirVoce] = useState(true);
  const [ja, setJa] = useState(jaPagou);

  const comNome = linhas.filter((r) => r.w.trim());
  // Se só uma pessoa tem nome e o valor está vazio, ela paga o total.
  const valorDe = (r) => {
    const v = ev(r.t);
    if (!(v > 0) && !r.t.trim() && r.w.trim() && comNome.length === 1) return total;
    return v;
  };
  const soma = linhas.reduce((s, r) => {
    const v = valorDe(r);
    return v > 0 ? s + v : s;
  }, 0);
  const sua = total - soma;

  const mudar = (i, campo, valor) => setLinhas((ls) => ls.map((r, j) => (j === i ? { ...r, [campo]: valor } : r)));
  const remover = (i) =>
    setLinhas((ls) => {
      const n = ls.filter((_, j) => j !== i);
      return n.length ? n : [{ w: '', t: '' }];
    });

  // No celular, os nomes já usados viram botões (a lista do computador não aparece em todo celular)
  const sugestoes = CELULAR ? nomesPessoas().filter((w) => !linhas.some((r) => norm(r.w) === norm(w))).slice(0, 6) : [];
  const porNome = (w) =>
    setLinhas((ls) => {
      const i = ls.findIndex((r) => !r.w.trim());
      return i < 0 ? ls.concat({ w, t: '' }) : ls.map((r, j) => (j === i ? { ...r, w } : r));
    });

  const dividirIgual = () => {
    const ns = linhas.filter((r) => r.w.trim());
    if (!ns.length) {
      toast('Escreva o nome de pelo menos uma pessoa.');
      return;
    }
    const n = ns.length + (incluirVoce ? 1 : 0);
    const parte = valorCampo(Math.round((total / n) * 100) / 100);
    setLinhas(ns.map((r) => ({ ...r, t: parte })).concat(linhas.filter((r) => !r.w.trim())));
  };

  const salvar = (aplicar) => {
    const l = [];
    const visto = {};
    for (const r of linhas) {
      const w = r.w.trim();
      if (!w && !r.t.trim()) continue;
      const v = valorDe(r);
      if (!w) {
        toast('Falta o nome de uma pessoa.');
        return;
      }
      if (!(v > 0)) {
        toast('Informe o valor de ' + w + ' (ou use o botão Total).');
        return;
      }
      const k = w.toLowerCase();
      if (visto[k]) {
        toast(w + ' aparece mais de uma vez. Junte os valores numa linha só.');
        return;
      }
      visto[k] = 1;
      l.push({ w, v: Math.round(v * 100) / 100 });
    }
    if (sum(l) > total + 0.004) {
      toast('A soma das partes passa do valor do gasto (' + R(total) + ').');
      return;
    }
    aoSalvar(l, aplicar === true, ja.filter((w) => l.some((q) => q.w === w)));
    sair();
  };

  const botoes = [['Salvar', () => salvar(false)]];

  return (
    <Dialogo titulo={titulo} botoes={botoes} extra={aoAplicarNasProximas ? ['Aplicar às próximas', () => salvar(true)] : null} aoCancelar={sair}>
      <p className="mu">
        Valor do gasto: {R(total)}. Informe cada pessoa e quanto ela paga. Para a pessoa pagar o valor todo, use o botão Total (ou deixe o valor vazio, se for só uma pessoa).
      </p>
      {linhas.map((r, i) => (
        <div key={i} className="row dv-quem" style={{ gap: 6, borderTop: 0, padding: '4px 0' }}>
          <input list="ppl" placeholder="Nome" aria-label="Nome" value={r.w} style={{ flex: 1.4 }} onChange={(e) => mudar(i, 'w', e.target.value)} />
          <input inputMode={TECLADO_VALOR} placeholder={CELULAR ? 'R$ 0,00' : 'R$ (aceita somas)'} aria-label="Valor" value={r.t} style={{ flex: 1 }} onChange={(e) => mudar(i, 't', e.target.value)} />
          <button type="button" className="btn sm" title="A pessoa paga o valor todo" onClick={() => mudar(i, 't', valorCampo(total))}>Total</button>
          <button className="x" aria-label="Remover pessoa" onClick={() => remover(i)}><Icone n="fechar" /></button>
        </div>
      ))}
      {CELULAR && sugestoes.length > 0 && (
        <div className="c-chs" role="group" aria-label="Quem costuma dividir com você">
          {sugestoes.map((w) => <button key={w} type="button" onClick={() => porNome(w)}>{w}</button>)}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '6px 0' }}>
        <button className="btn sm" onClick={() => setLinhas((ls) => ls.concat({ w: '', t: '' }))}>+ Pessoa</button>
        <button className="btn sm" onClick={dividirIgual}>Dividir igual</button>
        {aoRemover && <button className="btn sm" onClick={() => { aoRemover(); sair(); }}>Tirar divisão</button>}
      </div>
      <label className="ck">
        <input type="checkbox" checked={incluirVoce} onChange={(e) => setIncluirVoce(e.target.checked)} /> Contar você na divisão igual
      </label>
      <AvisoJaPagou m={mes} id={id} partes={comNome.map((r) => ({ w: r.w.trim(), v: Math.round(valorDe(r) * 100) / 100 })).filter((q) => q.v > 0)} ja={ja} onJa={setJa} />
      <b style={{ color: sua < -0.004 ? 'var(--rd)' : 'var(--tx)' }}>{sua < -0.004 ? 'Passou do valor em ' + R(-sua) : 'Sua parte: ' + R(sua)}</b>
      {children}
    </Dialogo>
  );
}

const mesDe = (x) => x.m || x.date.slice(0, 7);

/** Liga a parcela às seguintes (grp) e copia para elas os campos pedidos. */
function copiarParaProximas(t, prox, { dados, divisao }) {
  const grp = t.grp || uid();
  t.grp = grp;
  const partes = ofs(t);
  prox.forEach((x) => {
    x.grp = grp;
    if (dados) {
      x.d = t.d;
      x.v = t.v;
      x.c = t.c;
      x.pay = t.pay;
      x.k = t.k;
    }
    if (divisao) {
      delete x.o;
      if (partes.length) x.os = partes.map((q) => ({ w: q.w, v: q.v }));
      else delete x.os;
    }
  });
}

/** Explica a diferença entre Salvar e "Aplicar às próximas parcelas" */
function NotaParcelas({ t, prox, oQue }) {
  const quais = prox.map((x) => x.par + ' em ' + lbl(mesDe(x))).join(', ');
  return (
    <p className="mu">
      Parcela {t.par}. <b>Salvar</b> muda só esta parcela. <b>Aplicar às próximas</b> salva e copia também {oQue} para {prox.length === 1 ? 'a parcela seguinte' : 'as ' + prox.length + ' seguintes'} ({quais}). Se você mudar a data, elas andam junto.
    </p>
  );
}

function avisoParcelas(toast, n) {
  toast(n === 1 ? 'Parcela seguinte atualizada também.' : n + ' parcelas seguintes atualizadas também.');
}

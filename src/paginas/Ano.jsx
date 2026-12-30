// Página "Ano": o ano inteiro de uma vez (design system Coffree, versão B).
// Topo com quanto sobrou; resumo (para onde foi o que entrou + 4 cartões);
// o cartão fidelidade (meses no azul); mês a mês; guardar e investir; cartões; onde mais gastou;
// divididos; e o que já está comprometido para o ano que vem.
// As contas ficam em painelAno() (src/lib/ano.js) e resumoAno() (calc.js).

import { useLayoutEffect, useRef, useState } from 'react';
import { CELULAR } from '../config.js';
import { S, commit } from '../lib/store.js';
import { painelAno, variacao } from '../lib/ano.js';
import { temComandaDoAno } from '../lib/comandaAno.js';
import { MN, R, ev, lbl, letraSobre, mesAtual, valorCampo } from '../lib/util.js';
import { useUI } from '../ui/contexto.jsx';
import { TelaVazia, Vazio } from '../ui/comuns.jsx';
import { CartaoFidelidade } from '../ui/CartaoFidelidade.jsx';
import { ComandaAno } from '../ui/ComandaAno.jsx';
import Icone from '../ui/Icone.jsx';
import { IconeCategoria } from '../ui/IconeCategoria.jsx';

const abrev = (m) => MN[+m.split('-')[1] - 1].slice(0, 3).toLowerCase();
const nome = (m) => MN[+m.split('-')[1] - 1];
const plural = (n, um, varios) => (n === 1 ? '1 ' + um : n + ' ' + varios);
/** Valor sem centavos: "R$ 5.200" */
export const Rc = (v) => R(Math.round(v)).replace(/,00$/, '');
/** Porcentagem com uma casa: "79,5%" */
const pct1 = (v) => (Math.round(v * 1000) / 10).toLocaleString('pt-BR') + '%';
const pct0 = (v) => Math.round(v * 100) + '%';
const lista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);

export default function Ano() {
  const { ym, setTab } = useUI();
  const y = ym.slice(0, 4);
  const p = painelAno(y, !!S.anoMeu);
  const anoFuturo = y > mesAtual().slice(0, 4);

  if (!p.comDados) {
    return (
      <TelaVazia
        sozinha
        rotulo={'Resumo de ' + y}
        titulo={anoFuturo ? y + ' ainda não começou.' : 'Nada lançado em ' + y + '.'}
        botao={anoFuturo ? null : 'Anotar no Mês'}
        aoClicar={() => setTab('mes')}
      >
        {anoFuturo
          ? 'Quando o ano chegar, o resumo aparece aqui conforme você lança no Mês.'
          : 'O resumo do ano (médias, cartões, categorias e comparação com o ano anterior) aparece conforme você lança entradas e gastos no Mês. Use as setas lá em cima para ver outro ano.'}
      </TelaVazia>
    );
  }

  return (
    <>
      <Heroi p={p} y={y} />
      <Resumo p={p} y={y} />
      {!anoFuturo && <CartaoFidelidade key={y} y={y} />}
      <div className="ano-duas">
        <div className="ano-col">
          <MesAMes p={p} />
          <Guardar p={p} />
          <Cartoes p={p} />
        </div>
        <div className="ano-col">
          <Categorias p={p} y={y} />
          <Divididos p={p} />
        </div>
      </div>
      <Comprometido c={p.proximo} />
    </>
  );
}

/** ▲ 8% / ▼ 3% / igual, comparando com o ano anterior. bomSubir: subir é bom (entradas, sobra). */
function Var({ agora, antes, bomSubir }) {
  const v = variacao(agora, antes);
  if (v === null) return null;
  if (v === 0) return <span className="v-igual">igual</span>;
  const bom = v > 0 === !!bomSubir;
  return (
    <span className={bom ? 'v-menos' : 'v-mais'}>
      {v > 0 ? '▲' : '▼'} {Math.abs(v)}%<span className="sr">{v > 0 ? ' a mais' : ' a menos'}</span>
    </span>
  );
}

/** Topo laranja: quanto sobrou, a média por mês e, no ano que já fechou, a comanda */
function Heroi({ p, y }) {
  const { abrir } = useUI();
  const anoAtual = y === mesAtual().slice(0, 4);
  const ficou = p.sobra + p.inv - p.ret; // o que foi tirado das metas já está na sobra
  return (
    <section className="hero heroi ano-heroi" aria-label="Resumo do ano">
      <div>
        <small>{anoAtual ? 'Sobrou em ' + y + ' até agora' : 'Sobrou em ' + y}</small>
        <div className="big" style={p.sobra < -0.004 ? { color: 'var(--rd)' } : undefined}>{R(p.sobra)}</div>
        {p.ent > 0.004 && (
          <p className="apoio">
            {ficou > 0.004 ? (
              <>Somando o que sobrou e o que guardou, você ficou com <b>{pct0(ficou / p.ent)} do que entrou</b>.</>
            ) : (
              <>Saiu mais do que entrou{anoAtual ? ' até agora' : ''}, já contando as faturas.</>
            )}
          </p>
        )}
      </div>
      {p.nMed > 0 && (
        <div className="ano-media">
          <div><b className="ano-media-n">{Rc(p.med.res)}</b> por mês, em média</div>
          {p.medAnt && (
            <div>
              em {+y - 1}: {Rc(p.medAnt.res)} por mês <Var agora={p.med.res} antes={p.medAnt.res} bomSubir />
            </div>
          )}
          {temComandaDoAno(y) && <button type="button" className="btn sm" onClick={() => abrir(<ComandaAno y={y} />)}>Ver comanda</button>}
        </div>
      )}
    </section>
  );
}

/** Título do resumo, com "Tudo" ou "Só a minha parte" (S.anoMeu) quando algum gasto do ano foi dividido */
function TituloResumo({ p, y }) {
  if (!p.dividiu) return <h2>Resumo de {y}</h2>;
  const escolher = (meu) => {
    if (meu) S.anoMeu = 1;
    else delete S.anoMeu;
    commit();
  };
  const { v, pessoas } = p.deles;
  const nomes = pessoas.length > 3 ? pessoas.slice(0, 2).concat('mais ' + (pessoas.length - 2)) : pessoas;
  return (
    <div className="ano-titulo">
      <div>
        <h2>Resumo de {y}</h2>
        <p className="mu" role="status">
          {!p.meu ? 'Tudo o que passou por você, com a parte das outras pessoas.' : (v > 0.004 && nomes.length ? 'Sem os ' + R(v) + ' que eram de ' + lista(nomes) : 'Só a sua parte de cada gasto') + '. O que sobrou não muda.'}
        </p>
      </div>
      <div className="segc q2" role="group" aria-label="Quais gastos mostrar">
        <button type="button" className={p.meu ? '' : 'on'} aria-pressed={!p.meu} onClick={() => escolher(false)}>Tudo</button>
        <button type="button" className={p.meu ? 'on' : ''} aria-pressed={p.meu} onClick={() => escolher(true)}>Só a minha parte</button>
      </div>
    </div>
  );
}

/** Barra de 100% (para onde foi o que entrou) com os 4 cartões, que servem de legenda */
function Resumo({ p, y }) {
  const sobra = Math.max(0, p.sobra);
  const falta = p.meu ? p.div.falta : 0; // saiu do seu dinheiro, mas não era seu gasto
  const total = Math.max(p.meu ? 0 : p.ent, p.gastos + p.dvOut + p.inv + falta + sobra) || 1;
  const w = (v) => (v / total) * 100;
  const de = (v) => (p.ent > 0.004 && v > 0.004 ? pct1(v / p.ent) : '');
  const t = p.tipos;
  const tg = p.gastos || 1;
  const dv = p.dividas;
  const vsAnt = (k, bomSubir) =>
    p.medAnt && variacao(p.med[k], p.medAnt[k]) !== null ? (
      <> · <Var agora={p.med[k]} antes={p.medAnt[k]} bomSubir={bomSubir} /> vs {+y - 1}</>
    ) : null;
  const linha = (rot, v, extra, pt) => ({ rot, v, extra, pt });

  return (
    <section className="ano-resumo" aria-label={'Resumo de ' + y}>
      <TituloResumo p={p} y={y} />
      {p.ent > 0.004 && (
        <div
          className="ano-comp"
          role="img"
          aria-label={'Do que entrou: ' + [['gastos', p.gastos], ['dívidas', p.dvOut], ['guardou', p.inv], ['falta devolverem', falta], ['sobrou', sobra]].filter((x) => x[1] > 0.004).map((x) => x[0] + ' ' + de(x[1])).join(', ')}
        >
          {p.gastos > 0.004 && <i className="c-gas" style={{ width: w(p.gastos) + '%' }} />}
          {p.dvOut > 0.004 && <i className="c-div" style={{ width: w(p.dvOut) + '%' }} />}
          {p.inv > 0.004 && <i className="c-gua" style={{ width: w(p.inv) + '%' }} />}
          {falta > 0.004 && <i className="c-fal" style={{ width: w(falta) + '%' }} />}
          {sobra > 0.004 && (
            <i className="c-sob" style={{ width: w(sobra) + '%' }}>
              {w(sobra) >= 9 && <span>Sobrou {de(sobra)}</span>}
            </i>
          )}
        </div>
      )}
      <div className="ano-kpis">
        <Kpi
          cls="c-ent"
          nome="Entrou"
          pct={p.ent > 0.004 ? '100%' : ''}
          valor={p.ent}
          azul
          sub={<>{Rc(p.med.ent)}/mês{vsAnt('ent', true)}</>}
          linhas={[linha('Fixas (salário)', p.entDe.fixas), linha('Avulsas', p.entDe.avulsas), p.meu ? linha('Falta devolverem', falta, '', 'c-fal') : linha('Recebido de pessoas', p.entDe.rec)]}
        />
        <Kpi
          cls="c-gas"
          nome="Gastou"
          pct={de(p.gastos)}
          valor={p.gastos}
          sub={<>{Rc(p.med.gastos)}/mês{p.meu && ', a sua parte'}{vsAnt('gastos', false)}</>}
          linhas={[
            linha('Fixos', t.fixos, pct0(t.fixos / tg)),
            linha('Dia a dia', t.dia, pct0(t.dia / tg)),
            linha('Parcelados', t.parcelados, pct0(t.parcelados / tg)),
            linha('Assinaturas', t.assinaturas, pct0(t.assinaturas / tg)),
            linha('À parte, no vale', p.vale),
          ]}
        />
        <Kpi
          cls="c-div"
          nome="Pagou de dívidas"
          pct={de(p.dvOut)}
          valor={p.dvOut}
          sub={
            dv.quitadas.length
              ? plural(dv.quitadas.length, 'dívida quitada', 'dívidas quitadas') + ' no ano'
              : p.dvOut <= 0.004
                ? 'nenhum pagamento no ano'
                : dv.aindaDeve > 0.004
                ? 'pago no ano'
                : 'nenhuma dívida em aberto'
          }
          linhas={[
            linha('Ainda deve', dv.aindaDeve),
            dv.aindaDeve > 0.004 && (dv.livre || dv.semPrevisao) ? linha('Fica livre', dv.semPrevisao ? 'sem previsão' : lbl(dv.livre)) : null,
            dv.quitadas.length ? linha(dv.quitadas.length > 1 ? 'Quitadas' : 'Quitada', dv.quitadas.map((q) => q.pessoa + ' (' + abrev(q.m) + ')').join(', ')) : null,
          ]}
        />
        <Kpi
          cls="c-gua"
          nome="Guardou"
          pct={de(p.inv)}
          valor={p.inv}
          sub={<>{Rc(p.med.inv)}/mês</>}
          linhas={[
            p.metaAno > 0.004 ? linha('Meta do ano', Rc(p.metaAno) + ' (' + pct0(p.inv / p.metaAno) + ')') : null,
            linha('Meta batida', p.batidas ? plural(p.batidas, 'mês', 'meses') : 'nenhum mês'),
            linha('Tirou das metas', p.ret),
            p.melhorGuardar ? linha('Melhor mês', abrev(p.melhorGuardar.m) + ' · ' + Rc(p.melhorGuardar.inv)) : null,
          ]}
        />
      </div>
    </section>
  );
}

function Kpi({ cls, nome: n, pct, valor, azul, sub, linhas }) {
  const vis = linhas.filter((l) => l && (typeof l.v === 'string' || l.v > 0.004));
  return (
    <div className="sec ano-kpi">
      <span className="ak-rot">
        <i className={'ak-pt ' + cls} aria-hidden="true" />
        {n}
        {pct && <span className="ak-pct">{pct}</span>}
      </span>
      <b className="ak-v" style={azul ? { color: 'var(--entrada)' } : undefined}>{R(valor)}</b>
      <span className="ak-sub">{sub}</span>
      {vis.length > 0 && (
        <dl>
          {vis.map((l) => (
            <div key={l.rot}>
              <dt>{l.pt && <i className={'ak-pt ' + l.pt} aria-hidden="true" />}{l.rot}</dt>
              <dd>
                {typeof l.v === 'string' ? l.v : R(l.v)}
                {l.extra && <em> {l.extra}</em>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

const ESTADOS = {
  azul: 'no azul',
  vermelho: 'no vermelho',
  aberto: 'em andamento',
  vazio: 'sem lançamentos',
  futuro: 'ainda não chegou',
};

/** Escala do eixo: passos "redondos" (1, 2, 2,5 ou 5 vezes 10^n) */
function escala(maior) {
  const bruto = maior / 3;
  const pot = Math.pow(10, Math.floor(Math.log10(bruto || 1)));
  const passo = [1, 2, 2.5, 5, 10].map((f) => f * pot).find((s) => s >= bruto) || pot * 10;
  const topo = Math.max(passo, Math.ceil(maior / passo) * passo);
  const marcas = [];
  for (let v = 0; v <= topo + 0.001; v += passo) marcas.push(v);
  return { topo, marcas };
}
const rotEixo = (v) => (v >= 1000 ? (v / 1000).toLocaleString('pt-BR') + ' mil' : String(v));

/** Gasto de cada mês (cor = como o mês fechou) e a linha do que entrou */
function MesAMes({ p }) {
  const { irMes } = useUI();
  const atual = mesAtual();
  const padrao = p.meses.find((x) => x.m === atual) || [...p.meses].reverse().find((x) => x.tem) || p.meses[0];
  const [sel, setSel] = useState(null);
  const x = p.meses.find((q) => q.m === sel) || padrao;
  const { topo, marcas } = escala(Math.max(1, ...p.meses.map((q) => Math.max(q.ent, q.gastos))));
  const alt = (v) => (v / topo) * 100 + '%';

  return (
    <section className="sec ano-mam" aria-label="Mês a mês">
      <div className="sec-top">
        <h2>Mês a mês</h2>
        <div className="ano-lg">
          <span><i className="ln" />entrou</span>
          <span><i className="azul" />gastou · fechou no azul</span>
          <span><i className="vermelho" />no vermelho</span>
          <span><i className="aberto" />em andamento</span>
        </div>
      </div>
      <div className="ano-graf" onMouseLeave={() => setSel(null)}>
        <div className="ag-eixo" aria-hidden="true">
          {marcas.map((v) => (
            <span key={v} style={{ bottom: (v / topo) * 100 + '%' }}>{rotEixo(v)}</span>
          ))}
        </div>
        {marcas.slice(1).map((v) => (
          <i key={v} className="ag-grade" style={{ bottom: (v / topo) * 100 + '%' }} aria-hidden="true" />
        ))}
        {p.meses.map((q) => {
          const txt = ESTADOS[q.estado];
          return (
            <button
              key={q.m}
              type="button"
              className={'ag-col ' + q.estado + (q.m === x.m ? ' sel' : '')}
              aria-label={
                nome(q.m) + (q.tem ? ': gastou ' + R(q.gastos) + ', entrou ' + R(q.ent) + ', ' + txt : ': ' + txt) + '. Abrir no Mês.'
              }
              onMouseEnter={() => setSel(q.m)}
              onFocus={() => setSel(q.m)}
              onBlur={() => setSel(null)}
              onClick={() => irMes(q.m)}
            >
              {q.tem && q.ent > 0.004 && <span className="ag-ent" style={{ bottom: alt(q.ent) }} />}
              {q.gastos > 0.004 && <span className="ag-bar" style={{ height: alt(q.gastos) }} />}
            </button>
          );
        })}
      </div>
      <div className="ag-nomes" aria-hidden="true">
        <span />
        {p.meses.map((q) => <span key={q.m} className={q.m === x.m ? 'sel' : undefined}>{abrev(q.m)}</span>)}
      </div>
      <p className="ag-det" aria-live="polite">
        <b>{nome(x.m)}</b>
        {x.estado === 'futuro' ? (
          <span>ainda não chegou.</span>
        ) : !x.tem ? (
          <span>nada lançado.</span>
        ) : (
          <>
            <span>entrou <b style={{ color: 'var(--entrada)' }}>{R(x.ent)}</b></span>
            <span>gastou <b>{R(x.gastos)}</b></span>
            {x.inv > 0.004 && <span>guardou <b>{R(x.inv)}</b></span>}
            <span>
              {x.estado === 'aberto' ? 'sobra até agora' : 'sobrou'}{' '}
              <b style={x.res < -0.004 ? { color: 'var(--rd)' } : undefined}>{R(x.res)}</b>
            </span>
          </>
        )}
        <button type="button" className="lnk" onClick={() => irMes(x.m)}>abrir no Mês</button>
      </p>
    </section>
  );
}

/** Guardar e investir: barra do ano, uma bolinha por mês e as metas */
function Guardar({ p }) {
  const atual = mesAtual();
  const [editar, setEditar] = useState(false);
  const nao = p.ate.filter((x) => x.estado !== 'aberto' && x.inv <= 0.004).length;
  const pctAno = p.metaAno > 0.004 ? Math.min(100, (p.inv / p.metaAno) * 100) : p.inv > 0.004 ? 100 : 0;
  const bolinha = (x) => {
    const batida = x.meta > 0.004 && x.inv >= x.meta - 0.004;
    if (x.estado === 'futuro') return ['futuro', 'ainda não chegou'];
    if (batida) return ['cheia', 'meta batida'];
    if (x.estado === 'aberto') return ['aberto', 'em andamento'];
    if (x.inv > 0.004) return ['meia', 'guardou uma parte'];
    return ['vazia', 'não guardou'];
  };

  return (
    <section className="sec ano-gua" aria-label="Guardar e investir">
      <div className="sec-top">
        <h2>Guardar e investir</h2>
        <button type="button" className="btn sm" onClick={() => setEditar(!editar)} aria-pressed={editar}>
          {editar ? 'Pronto' : 'Mudar metas'}
        </button>
      </div>
      <div className="ag-ano">
        <div className="bar" aria-hidden="true"><i style={{ width: pctAno + '%' }} /></div>
        <span>
          <b>{Rc(p.inv)}</b>
          {p.metaAno > 0.004 && <span className="mu"> de {Rc(p.metaAno)} ({pct0(p.inv / p.metaAno)})</span>}
        </span>
      </div>
      <ol className="ano-dots" aria-label="Meta de cada mês">
        {p.meses.map((x) => {
          const [cls, txt] = bolinha(x);
          return (
            <li key={x.m} className={x.m === atual ? 'atual' : undefined}>
              <i className={cls} aria-hidden="true" />
              {abrev(x.m)}
              <span className="sr">: {txt}{x.inv > 0.004 ? ', ' + R(x.inv) : ''}</span>
            </li>
          );
        })}
      </ol>
      <div className="ano-lg" style={{ marginTop: 12 }}>
        <span><i className="d-cheia" />meta batida ({p.batidas})</span>
        <span><i className="d-meia" />guardou uma parte ({p.parte})</span>
        <span><i className="d-vazia" />não guardou ({nao})</span>
      </div>
      <p className="mu ag-nota">
        Meta de cada mês: 10% do que entrou{CELULAR ? '' : ', a mesma da Jornada'}.
        {editar ? ' Escreva um valor para usar outra meta naquele mês; apague para voltar aos 10%.' : ' Em "Mudar metas" dá para usar outro valor em um mês.'}
      </p>
      {editar && (
        <div className="ano-metas">
          {p.meses.map((x) => {
            const pct = x.meta > 0.004 ? Math.min(100, (x.inv / x.meta) * 100) : x.inv > 0.004 ? 100 : 0;
            const batida = x.meta > 0.004 && x.inv >= x.meta - 0.004;
            return (
              <div key={x.m} className={'am-linha' + (x.m === atual ? ' atual' : '')}>
                <b className="am-mes">{abrev(x.m)}</b>
                <div className="bar cb" aria-hidden="true"><i style={{ width: pct + '%' }} /></div>
                <span className="am-txt">
                  {batida && <Icone n="ok" tam={14} />}
                  {R(x.inv)}
                  {x.meta > 0.004 && <span className="mu"> de {R(x.meta)}{x.metaPropria ? '' : ' (10%)'}</span>}
                </span>
                <input
                  className="am-campo"
                  inputMode="decimal"
                  aria-label={'Meta de ' + nome(x.m)}
                  placeholder="10%"
                  defaultValue={valorCampo(S.ig[x.m])}
                  onChange={(e) => {
                    const v = ev(e.target.value);
                    if (v > 0) S.ig[x.m] = v;
                    else delete S.ig[x.m];
                    commit();
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Quanto passou em cada cartão no ano */
export function Cartoes({ p }) {
  if (!p.cartoes.length) return null;
  const maior = p.cartoes[0].v || 1;
  const f = p.fatMax;
  return (
    <section className="sec" aria-label="Cartões no ano">
      <h2>Cartões no ano</h2>
      <div className="ano-carts">
        {p.cartoes.map((c) => (
          <div key={c.n} className="ano-cart">
            <span className="bd" style={{ background: c.c, color: letraSobre(c.c), borderColor: '#2A1A12' }}>{c.n}</span>
            <div className="bar" aria-hidden="true"><i style={{ width: (c.v / maior) * 100 + '%', background: c.c }} /></div>
            <b>{R(c.v)}</b>
          </div>
        ))}
      </div>
      <p className="mu ag-nota">
        {p.gastosTudo > 0.004 && <>{pct0(p.noCartao / p.gastosTudo)} dos gastos passaram no cartão. </>}
        {f && <>Fatura mais alta: {f.n} em {nome(f.m).toLowerCase()} ({R(f.v)}).</>}
      </p>
    </section>
  );
}

/** Onde mais gastou: média por mês, comparação com o ano anterior e a categoria mês a mês */
export function Categorias({ p, y }) {
  const [todas, setTodas] = useState(false);
  const [aberta, setAberta] = useState(null);
  // Quando a outra coluna é mais alta, este cartão estica: em vez de deixar um
  // buraco entre a lista e o rodapé, mostra mais categorias que caibam ali.
  const [extra, setExtra] = useState(0);
  const [largura, setLargura] = useState(0);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const aoMudar = () => setLargura(window.innerWidth);
    window.addEventListener('resize', aoMudar);
    return () => window.removeEventListener('resize', aoMudar);
  }, []);
  useLayoutEffect(() => { setExtra(0); }, [p, todas, aberta, largura]);
  useLayoutEffect(() => {
    if (extra !== 0 || todas || !ref.current) return;
    const itens = ref.current.querySelectorAll('.ac-item:not(.ab)');
    const pe = ref.current.querySelector('.ac-pe');
    if (itens.length < 2 || !pe) return;
    const ult = itens[itens.length - 1].getBoundingClientRect();
    const passo = ult.top - itens[itens.length - 2].getBoundingClientRect().top || ult.height;
    const livre = pe.getBoundingClientRect().top - ult.bottom;
    const cabem = Math.floor(livre / passo);
    if (cabem > 0) setExtra(cabem);
  });
  const lista = todas ? p.cats : p.cats.slice(0, 6 + extra);
  const maior = (p.cats[0] && p.cats[0].v) || 1;
  const ant = +y - 1;
  return (
    <section ref={ref} className={'sec ano-cats' + (todas ? ' todas' : '')} aria-label="Onde mais gastou">
      <div className="sec-top">
        <h2>Onde mais gastou</h2>
        {p.cats.length > 0 && <span className="mu" style={{ fontSize: 'var(--t-apoio)' }}>média por mês</span>}
      </div>
      {!p.cats.length ? (
        <Vazio>Ainda não há gastos neste ano.</Vazio>
      ) : (
        <>
          {p.vale > 0.004 && <p className="mu hd">Conta também os {R(p.vale)} pagos com o vale.</p>}
          {lista.map((c) => {
            const ab = aberta === c.k;
            const topo = Math.max(...c.meses) || 1;
            const iMax = c.meses.indexOf(Math.max(...c.meses));
            return (
              <div key={c.k} className={'ac-item' + (ab ? ' ab' : '')}>
                <button type="button" className="ac-btn" aria-expanded={ab} onClick={() => setAberta(ab ? null : c.k)}>
                  <IconeCategoria c={c.k} />
                  <b>{c.k}</b>
                  <span className="ac-v">{R(c.v)}</span>
                  <span className="ac-sub">
                    {Rc(c.med)}/mês
                    {c.cheio - c.v > 0.004 && <> · de {R(c.cheio)}</>}
                    {c.medAnt > 0.004 && <> · <Var agora={c.med} antes={c.medAnt} /> vs {ant}</>}
                  </span>
                  <span className="bar cb" aria-hidden="true"><i style={{ width: Math.max(1, (c.v / maior) * 100) + '%' }} /></span>
                </button>
                {ab && (
                  <>
                    <div className="ac-meses" aria-label={c.k + ' mês a mês'}>
                      {c.meses.map((v, i) => (
                        <span key={i} title={MN[i] + ': ' + R(v)}>
                          <i className={i === iMax && v > 0.004 ? 'max' : undefined} style={{ height: (Math.max(0, v) / topo) * 100 + '%' }} />
                          {MN[i][0]}
                        </span>
                      ))}
                    </div>
                    <p className="ac-nota">
                      Mês mais alto: <b>{MN[iMax].toLowerCase()}, {R(c.meses[iMax])}</b>.
                      {c.medAnt > 0.004 && <> Média de {ant}: {Rc(c.medAnt)}/mês.</>}
                    </p>
                  </>
                )}
              </div>
            );
          })}
          <div className="ac-pe">
          {p.cats.length > 6 + extra && (
            <button type="button" className="btn sm" onClick={() => setTodas(!todas)}>
              {todas ? 'Ver só as maiores' : 'Ver todas (' + p.cats.length + ')'}
            </button>
          )}
          <p className="mu ag-nota">
            {CELULAR ? 'Toque' : 'Clique'} numa categoria para ver quanto ela custou em cada mês.
            {p.medAnt ? ' A comparação usa a média por mês, para ser justa com ' + ant + (p.medAnt.n < 12 ? ' (que só tem ' + plural(p.medAnt.n, 'mês', 'meses') + ')' : '') + '.' : ''}
          </p>
          </div>
        </>
      )}
    </section>
  );
}

/** Divididos com outras pessoas no ano */
export function Divididos({ p }) {
  const d = p.div;
  if (d.pagou <= 0.004) return null;
  const top = d.pessoas.slice(0, 2);
  return (
    <section className="sec" aria-label="Divididos com outras pessoas">
      <h2>Divididos com outras pessoas</h2>
      <div className="ano-tri">
        <div><small>Pagou por outros</small><b>{R(d.pagou)}</b></div>
        <div><small>Já recebeu</small><b style={{ color: 'var(--entrada)' }}>{R(d.recebeu)}</b></div>
        <div><small>Falta receber</small><b style={d.falta > 0.004 ? { color: 'var(--saida)' } : undefined}>{R(d.falta)}</b></div>
      </div>
      <p className="mu ag-nota">
        Quem mais dividiu com você:{' '}
        {top.map((x, i) => (
          <span key={x.w}>
            {i > 0 && ' e '}
            <b className="tx">{x.w}</b> ({Rc(x.v)})
          </span>
        ))}
        .{d.faltaDe.length > 0 && <> Falta receber de {lista(d.faltaDe)}.</>}
      </p>
    </section>
  );
}

/** O que já vai sair no ano que vem */
export function Comprometido({ c }) {
  if (!c || c.total <= 0.004) return null;
  const meses = (de, ate) => (de === ate ? abrev(de) : abrev(de) + ' a ' + abrev(ate));
  const pc = c.parc[0];
  const dv = c.dvs[0];
  const mais = (l) => (l.length > 1 ? ' e mais ' + (l.length - 1) : '');
  return (
    <section className="sec ano-fut" aria-label={'Já comprometido para ' + c.y}>
      <div className="af-top">
        <div>
          <h2>Já comprometido para {c.y}</h2>
          <span className="mu">O que já vai sair no ano que vem, antes de qualquer gasto novo.</span>
        </div>
        <span><b className="af-tot">{R(c.total)}</b> <span className="mu">≈ {Rc(c.total / 12)}/mês</span></span>
      </div>
      <div className="af-caixas">
        {pc && (
          <div>
            <small>Parcelas</small>
            <b>{R(c.parc.reduce((s, x) => s + x.v, 0))}</b>
            <span>{pc.d}: {plural(pc.n, 'parcela', 'parcelas')} ({meses(pc.de, pc.ate)}){mais(c.parc)}</span>
          </div>
        )}
        {dv && (
          <div>
            <small>Dívidas</small>
            <b>{R(c.dvs.reduce((s, x) => s + x.v, 0))}</b>
            <span>{dv.pessoa}: {plural(dv.n, 'parcela', 'parcelas')}{dv.ate ? ', até ' + lbl(dv.ate) : ''}{mais(c.dvs)}</span>
          </div>
        )}
        {c.assin > 0.004 && (
          <div>
            <small>Assinaturas</small>
            <b>{R(c.assin)}</b>
            <span>{plural(c.ativas, 'ativa', 'ativas')}, sua parte no ano</span>
          </div>
        )}
      </div>
    </section>
  );
}

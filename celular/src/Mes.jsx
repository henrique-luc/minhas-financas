// O Mês no celular. As contas são as mesmas do computador (src/lib); aqui muda o desenho: uma
// coluna, os gastos separados por dia e uma folha para cada coisa que se toca.

import { useState } from 'react';
import { S, commit, useDados } from '../../src/lib/store.js';
import { aReceber, calc } from '../../src/lib/calc.js';
import { sobraDoMes, xicaraDoMes } from '../../src/lib/coado.js';
import { fatura, vencimento } from '../../src/lib/comprasFatura.js';
import { contaNoMes } from '../../src/lib/conta.js';
import { pagar } from '../../src/lib/dividas.js';
import { buscarTudo } from '../../src/lib/busca.js';
import { dividasAPagar } from '../../src/lib/previsao.js';
import { receber } from '../../src/lib/recebidos.js';
import { emPassos } from '../../src/lib/tutorial.js';
import { doBolso, semResposta, valeHoje, valeNoMes, valesDoMes } from '../../src/lib/vales.js';
import { MN, R, br, hoje, lbl, mesAtual, nomeMes, norm, sum } from '../../src/lib/util.js';
import { PorCategoria, filtrarMes, gastosDoMes, juntarBusca, nomeRecebido } from '../../src/paginas/Mes.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { Chip, Vazio } from '../../src/ui/comuns.jsx';
import { Avisos } from '../../src/ui/Avisos.jsx';
import { Saco, XicaraMes } from '../../src/ui/Cafe.jsx';
import { Comanda, FraseXicara } from '../../src/ui/Coado.jsx';
import { CorrigirConta, Linhas } from '../../src/ui/Conta.jsx';
import { Abater, LinhaAberta, LinhaPaga, pagosAqui } from '../../src/ui/Divididos.jsx';
import { IconeCategoria } from '../../src/ui/IconeCategoria.jsx';
import { ordenar } from '../../src/ui/ListaLancamentos.jsx';
import { NovoLancamento } from '../../src/ui/NovoLancamento.jsx';
import { PrimeirosPassos } from '../../src/ui/Tutorial.jsx';
import { Extrato, Pergunta, deAntes, textosFechado, textosHoje } from '../../src/ui/Vales.jsx';
import { CobrarPessoa } from '../../src/dialogos/Cobrar.jsx';
import { Fatura, venceTexto } from '../../src/dialogos/Fatura.jsx';
import { BotaoIcone, Bt, Cartao, Escolher, Folha, Ln, LnDupla, Laranja, Rolagem, Total, Traco, irAte } from './pecas.jsx';
import { porDia, porExtenso } from './dias.js';
import { LinhaEntradaPrevista, LinhaLancamento, LinhaPrevisto, Recebido } from './Lancamento.jsx';
import { useVoltar } from './voltar.js';

const mesMin = (m) => nomeMes(m).toLowerCase();
const comSinal = (v) => (v < -0.004 ? '− ' : '') + R(Math.abs(v));
const MIN = 0.004;

export default function Mes() {
  const { ym, mv, abrir, setBusca } = useUI();
  const [buscando, setBuscando] = useState(false);
  const sair = () => {
    setBuscando(false);
    setBusca('');
  };
  if (buscando) return <Busca sair={sair} />;
  return (
    <>
      <header className="c-cab" style={{ paddingLeft: 12 }}>
        <BotaoIcone n="anterior" rotulo="Mês anterior" onClick={() => mv(-1)} />
        <button type="button" className="c-mes" aria-label={nomeMes(ym) + ' de ' + ym.slice(0, 4) + ', escolher outro mês'} onClick={() => abrir(<EscolherMes />)}>{nomeMes(ym)} {ym.slice(0, 4)}</button>
        <BotaoIcone n="proximo" rotulo="Próximo mês" onClick={() => mv(1)} />
        <BotaoIcone n="buscar" rotulo="Buscar" onClick={() => setBuscando(true)} />
      </header>
      <Rolagem key={ym} pagina="mes"><OMes ym={ym} /></Rolagem>
    </>
  );
}

function OMes({ ym }) {
  const c = calc(ym);
  return (
    <>
      {emPassos() && <PrimeirosPassos />}
      <Resumo c={c} ym={ym} />
      <Banco ym={ym} />
      {ym === mesAtual() && <Avisos />}
      <Faturas c={c} ym={ym} />
      <Gastos c={c} ym={ym} />
      <Entradas c={c} />
      <OsVales ym={ym} />
      <Guardado c={c} />
      <Dividas c={c} ym={ym} />
      <Divididos c={c} ym={ym} />
      <PorCategoria c={c} />
    </>
  );
}

function EscolherMes() {
  const { ym, irPara, fechar } = useUI();
  const [ano, setAno] = useState(+ym.slice(0, 4));
  const cur = mesAtual();
  const ir = (m) => {
    irPara(m);
    fechar();
  };
  return (
    <Folha titulo="Ver qual mês?">
      <div className="c-ano">
        <BotaoIcone n="anterior" rotulo="Ano anterior" onClick={() => setAno(ano - 1)} />
        <span aria-live="polite">{ano}</span>
        <BotaoIcone n="proximo" rotulo="Próximo ano" onClick={() => setAno(ano + 1)} />
      </div>
      <div className="c-meses">
        {MN.map((n, i) => {
          const m = ano + '-' + String(i + 1).padStart(2, '0');
          return <button key={m} type="button" className={m === cur ? 'hoje' : undefined} aria-pressed={m === ym} aria-label={n + ' de ' + ano} onClick={() => ir(m)}>{n.slice(0, 3)}</button>;
        })}
      </div>
      {ym !== cur && <button type="button" className="btn c-g" onClick={() => ir(cur)}>Voltar para {mesMin(cur)}</button>}
    </Folha>
  );
}

function Resumo({ c, ym }) {
  const { abrir, setTab } = useUI();
  const sobra = sobraDoMes(c);
  const x = xicaraDoMes(ym, c);
  const temDividas = c.dvOut > MIN || (S.dividas || []).length > 0;
  return (
    <Laranja
      rotulo="Resumo do mês"
      titulo="Sobra do mês"
      valor={R(sobra)}
      falta={sobra < -MIN}
      desenho={
        <button type="button" className="c-xic" aria-label="Ver a comanda do mês" onClick={() => abrir(<Comanda m={ym} />)}>
          <XicaraMes pct={x.pct} modo={x.modo} />
        </button>
      }
      caixas={[
        [R(c.ent), 'Entrou', () => irAte('sec-in'), true],
        [R(gastosDoMes(c)), c.vale > MIN ? 'Gastou, sem vale' : 'Gastou', () => irAte('sec-gas')],
        [R(c.inv), 'Guardou', () => (c.inv + c.ret > MIN ? irAte('sec-inv') : abrir(<NovoLancamento tipo="inv" />))],
        temDividas && [R(c.dvOut), 'Dívidas', () => (document.getElementById('sec-dv') ? irAte('sec-dv') : setTab('mae'))],
      ]}
    >
      <p><FraseXicara x={x} ym={ym} /></p>
    </Laranja>
  );
}

function Banco({ ym }) {
  const { abrir, toast } = useUI();
  if (S.contaOff) return null;
  const c = contaNoMes(ym);
  if (!c) {
    if (emPassos() || ym !== mesAtual()) return null; // uma coisa de cada vez para quem está começando
    const dispensar = () => {
      S.contaOff = 1;
      commit();
      toast('Tudo bem! Dá para ligar de novo em Mais, Ajustes.');
    };
    return (
      <Cartao rotulo="No banco">
        <b>Quer ver aqui quanto você tem no banco?</b>
        <p className="c-nota">Digite uma vez o valor que aparece no app do seu banco. Depois o Coffree soma e desconta o que você anotar.</p>
        <div className="c-lado" style={{ padding: '10px 0 0' }}>
          <Bt onClick={() => abrir(<CorrigirConta />)}>Informar</Bt>
          <Bt onClick={dispensar}>Não quero usar</Bt>
        </div>
      </Cartao>
    );
  }
  if (c.antes) return null;
  const [nome, valor, sub] = {
    atual: ['No banco hoje', c.hoje, 'no fim do mês: ' + comSinal(c.fim)],
    passado: ['No banco, no fim do mês', c.fim, 'começou com ' + comSinal(c.ini)],
    futuro: ['No banco, no fim do mês', c.fim, 'previsão; começa com ' + comSinal(c.ini)],
  }[c.quando];
  return (
    <section className="sec c-nivel" aria-label="No banco">
      <Ln titulo={nome} sub={sub} v={<span className={valor < -MIN ? 'c-urg' : undefined}>{comSinal(valor)}</span>} onClick={() => abrir(<ContaDoBanco ym={ym} />)} style={{ minHeight: 44, padding: 0 }} />
    </section>
  );
}

function ContaDoBanco({ ym }) {
  const { abrir } = useUI();
  return (
    <Folha titulo="A conta do banco">
      <Linhas c={contaNoMes(ym)} mes={mesMin(ym)} corrigir={() => abrir(<CorrigirConta />)} />
    </Folha>
  );
}

function Faturas({ c, ym }) {
  const { abrir } = useUI();
  const atual = ym === mesAtual();
  const l = S.cards.map((cd) => ({ cd, f: fatura(cd.n, ym, c.sp), v: vencimento(cd, ym) })).filter((x) => Math.abs(x.f.total) > MIN);
  if (!l.length) return null;
  const falta = sum(l.filter((x) => !x.f.paga && x.f.total > 0).map((x) => ({ v: x.f.total })));
  return (
    <Cartao id="sec-fat" titulo="Faturas" lado={falta > MIN ? <Total>{R(falta)}</Total> : <span className="mu">tudo pago</span>}>
      {l.map(({ cd, f, v }) => {
        const credito = f.total < 0;
        const urgente = !f.paga && !credito && atual && v && v.dias <= 3;
        const quando = credito ? 'crédito, nada a pagar' : f.paga ? 'paga' : !v ? 'sem dia de vencimento' : atual ? venceTexto(v.dias) + (v.dias ? ', dia ' + v.dia : '') : 'vence dia ' + v.dia;
        return (
          <Ln
            key={cd.n}
            titulo={<Chip n={cd.n} />}
            sub={<><span className={urgente ? 'c-urg' : undefined}>{quando}</span>{f.outros > MIN && <><br />sua parte {R(f.total - f.outros)}</>}</>}
            v={comSinal(f.total)}
            vs="Ver compras"
            apagado={f.paga}
            onClick={() => abrir(<Fatura n={cd.n} mes={ym} />)}
          />
        );
      })}
    </Cartao>
  );
}

// ---------- Gastos ----------

const ORDENS = [
  ['data', 'Data', 'do mais novo ao mais antigo'],
  ['antigo', 'Data, começando do dia 1º', 'do mais antigo ao mais novo'],
  ['v', 'Valor', 'do maior ao menor'],
  ['d', 'Nome', 'de A a Z'],
  ['c', 'Categoria', 'de A a Z'],
  ['pay', 'Forma de pagamento', 'de A a Z'],
];
const REGRA = { data: { k: 'date', d: -1 }, antigo: { k: 'date', d: 1 }, v: { k: 'v', d: -1 }, d: { k: 'd', d: 1 }, c: { k: 'c', d: 1 }, pay: { k: 'pay', d: 1 } };
const VAZIO = {
  todos: 'Nenhum gasto neste mês. Xícara cheia! Toque no + para anotar um.',
  fixo: 'Nenhum gasto fixo neste mês ainda.',
  var: 'Nenhum gasto do dia a dia neste mês ainda.',
};
const CURTA = 8;
const lembra = { filtro: 'todos', ordem: 'data', todos: {} }; // enquanto o app está aberto

function Gastos({ c, ym }) {
  const { abrir } = useUI();
  const [, redesenhar] = useState(0);
  const mudar = (x) => {
    Object.assign(lembra, x);
    redesenhar((n) => n + 1);
  };
  const gastos = c.t.filter((x) => x.k === 'fixo' || x.k === 'var');
  const vales = [...new Set(gastos.filter((x) => !doBolso(x)).map((x) => x.pay))];
  const FILTROS = [['todos', 'Todos'], ['fixo', 'Fixos'], ['var', 'Dia a dia'], ['parc', 'Parcelas'], ...vales.map((n) => ['vale|' + n, n])];
  const passa = (f, t) => f === 'todos' || (f === 'parc' ? !!t.par : f.startsWith('vale|') ? t.pay === f.slice(5) : t.k === f && !t.par);
  const filtro = FILTROS.some(([k]) => k === lembra.filtro) && (lembra.filtro !== 'parc' || gastos.some((t) => t.par)) ? lembra.filtro : 'todos';
  const lista = ordenar(gastos.filter((t) => passa(filtro, t)), REGRA[lembra.ordem]);
  const previstos = c.gprevLst.filter((p) => ['todos', 'fixo', 'vale|' + p.pay].includes(filtro));
  const tudo = lista.length <= CURTA + 2 || lembra.todos[ym] === filtro;
  const mostra = tudo ? lista : lista.slice(0, CURTA);
  const porData = lembra.ordem === 'data' || lembra.ordem === 'antigo';
  const total = sum(lista);
  return (
    <Cartao id="sec-gas" titulo="Gastos" lado={<Total>{comSinal(sum(gastos))}</Total>}>
      <div className="c-fil" role="group" aria-label="Mostrar">
        {FILTROS.map(([k, n]) => <button key={k} type="button" aria-pressed={k === filtro} disabled={k === 'parc' && !gastos.some((t) => t.par)} onClick={() => mudar({ filtro: k })}>{n}</button>)}
      </div>
      {lista.length > 0 && (
        <div className="c-linha">
          <button type="button" className="c-ord" onClick={() => abrir(<Escolher titulo="Ordenar por" opcoes={ORDENS} valor={lembra.ordem} aoEscolher={(ordem) => mudar({ ordem })} />)}>
            <Traco n="ordenar" tam={18} /><span>Ordenar por <b>{ORDENS.find(([k]) => k === lembra.ordem)[1].split(',')[0].toLowerCase()}</b></span>
          </button>
          {filtro !== 'todos' && <Total>{comSinal(total)}</Total>}
        </div>
      )}
      {porData
        ? porDia(mostra, ym).map((g) => (
            <section key={g.titulo} aria-label={g.titulo}>
              <h3 className="c-dia">{g.titulo}</h3>
              {g.itens.map((t) => <LinhaLancamento key={t.id} t={t} />)}
            </section>
          ))
        : <section className="c-risco">{mostra.map((t) => <LinhaLancamento key={t.id} t={t} comData />)}</section>}
      {!lista.length && !previstos.length && <Vazio>{VAZIO[filtro] || 'Nada aqui neste mês.'}</Vazio>}
      {!tudo && <button type="button" className="btn c-cheio" onClick={() => mudar({ todos: { [ym]: filtro } })}>Ver os {lista.length} gastos</button>}
      {tudo && lista.length > CURTA + 2 && <button type="button" className="btn c-cheio" onClick={() => { mudar({ todos: {} }); irAte('sec-gas'); }}>Ver menos</button>}
      {previstos.length > 0 && (
        <section className="c-prev" aria-label="Previstos">
          <h3 className="c-dia">Previstos, ainda não anotados <span>{R(sum(previstos))}</span></h3>
          {previstos.map((p) => <LinhaPrevisto key={p.id} p={p} />)}
        </section>
      )}
    </Cartao>
  );
}

// ---------- Entradas, vale, guardado, dívidas ----------

const POUCAS = 6;

function Entradas({ c }) {
  const { abrir } = useUI();
  const [todas, setTodas] = useState(false);
  const itens = ordenar(
    c.t.filter((t) => t.k === 'in').map((t) => ({ id: t.id, t, date: t.date, v: t.v }))
      .concat(c.recLst.map((g) => ({ id: g.key + g.pg, g, date: g.date || '', v: g.v }))),
    REGRA.data
  );
  const muitas = itens.length > POUCAS + 2;
  const mostra = muitas && !todas ? itens.slice(0, POUCAS) : itens;
  return (
    <Cartao id="sec-in" titulo="Entradas" lado={<Total azul>{R(c.ent)}</Total>}>
      {c.prevLst.map((p) => <LinhaEntradaPrevista key={p.id} p={p} />)}
      {mostra.map(({ id, t, g }) =>
        t ? <LinhaLancamento key={id} t={t} comData /> : (
          <Ln key={id} icone={<IconeCategoria n="pessoas" />} titulo={nomeRecebido(g)} sub={[g.date && porExtenso(g.date), g.atrasoDe && 'atrasado de ' + lbl(g.atrasoDe)].filter(Boolean).join(' · ')} v={R(g.v)} azul onClick={() => abrir(<Recebido g={g} nome={nomeRecebido(g)} />)} />
        )
      )}
      {!itens.length && !c.prevLst.length && <Vazio>Nada entrou neste mês ainda. Toque no + e escolha Entrada.</Vazio>}
      {muitas && <button type="button" className="btn c-cheio" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : 'Ver as ' + itens.length + ' entradas'}</button>}
    </Cartao>
  );
}

function OsVales({ ym }) {
  const { abrir } = useUI();
  const atual = ym === mesAtual();
  return valesDoMes(ym).map((vale) => {
    const x = atual ? valeHoje(vale) : valeNoMes(vale, ym);
    const perg = atual ? semResposta(vale) : [];
    const t = perg.length ? { de: 'sem contar ' + deAntes(perg.length) } : atual ? textosHoje(x) : textosFechado(x, vale, ym);
    return (
      <section key={vale.id} className="sec c-nivel" aria-label={vale.n}>
        <Ln
          icone={<Saco pct={x.pct} cor={vale.c} tam={58} />}
          titulo={vale.n}
          sub={t.curta || t.de}
          v={<span className={x.est === 'passou' ? 'c-urg' : undefined}>{comSinal(x.saldo)}</span>}
          onClick={() => abrir(<Extrato id={vale.id} mes={ym} />)}
        />
        {perg.length > 0 && <Pergunta vale={vale} l={perg} />}
      </section>
    );
  });
}

function Guardado({ c }) {
  const l = ordenar(c.t.filter((t) => t.k === 'inv'), REGRA.data);
  if (!l.length) return null;
  return <Cartao id="sec-inv" titulo="Guardado" lado={<Total>{R(c.inv)}</Total>}>{l.map((t) => <LinhaLancamento key={t.id} t={t} comData />)}</Cartao>;
}

function Dividas({ c, ym }) {
  const { setTab, toast } = useUI();
  const aPagar = dividasAPagar(ym);
  if (!c.dpx.length && !c.dvPag.length && !aPagar.length) return null;
  const atual = ym === mesAtual();
  const hj = +hoje().slice(8);
  const paguei = (it) => {
    pagar(it, ym);
    commit();
    toast('Pagamento de ' + R(it.v) + ' anotado.');
  };
  return (
    <Cartao id="sec-dv" titulo="Dívidas" lado={<Total>{R(c.dvOut)}</Total>}>
      {aPagar.map((it) => {
        const n = it.dia - hj;
        const quando = !it.dia ? 'sem dia combinado' : !atual ? 'dia ' + it.dia : it.atrasado ? 'venceu dia ' + it.dia : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : 'vence em ' + n + ' dias';
        return (
          <Ln
            key={it.dv.id}
            titulo={it.dv.pessoa}
            sub={<><span className={it.atrasado || (atual && it.dia && n <= 1) ? 'c-urg' : undefined}>{quando}</span>{it.parcela ? ' · ' + it.parcela + ' de ' + it.dv.parc.n : ''}</>}
            v={R(it.v)}
            apagado
            botao={<Bt onClick={() => paguei(it)}>Paguei</Bt>}
          />
        );
      })}
      {c.dpx.map((t) => <LinhaLancamento key={t.id} t={t} comData />)}
      {c.dvPag.map((x) => <Ln key={x.id} titulo={x.pessoa} sub={[x.dt && porExtenso(x.dt), x.auto ? 'lançada sozinha' : 'pago'].filter(Boolean).join(' · ')} v={R(x.v)} onClick={() => setTab('mae')} />)}
    </Cartao>
  );
}

// ---------- Divididos ----------

/** Cada pessoa com o que deve no mês e o que ficou para trás */
function pessoasDoMes(c) {
  const l = [];
  c.grupos.concat(c.atrasados).forEach((g) => {
    let p = l.find((x) => x.w === g.w);
    if (!p) l.push((p = { w: g.w, grupos: [] }));
    p.grupos.push(g);
  });
  return l;
}

const doQue = (p, ym) => {
  const n = [...new Set(p.grupos.flatMap((g) => (g.as ? g.nomes : g.abertos.concat(...pagosAqui(g, ym).map((x) => x.itens)).map((a) => a.x.d))))];
  return n.length > 3 ? n.slice(0, 2).join(', ') + ' e mais\u00a0' + (n.length - 2) : n.join(', ');
};

function Divididos({ c, ym }) {
  const { abrir } = useUI();
  const l = pessoasDoMes(c).map((p) => ({ ...p, falta: p.grupos.reduce((s, g) => s + g.aberto, 0) }));
  if (!l.length) return null;
  const cobrar = aReceber();
  const falta = l.reduce((s, p) => s + p.falta, 0);
  return (
    <Cartao id="sec-rec" titulo="Divididos" lado={falta > MIN ? <Total>{R(falta)}</Total> : <span className="mu">em dia</span>}>
      {l.map((p) => (
        <LnDupla
          curta
          key={p.w}
          titulo={p.w}
          sub={doQue(p, ym)}
          v={p.falta > MIN ? R(p.falta) : <span className="mu">em dia</span>}
          rotulo={'Ver o que ' + p.w + ' deve'}
          onClick={() => abrir(<Pessoa w={p.w} />)}
          botao={p.falta > MIN && cobrar[p.w] && <Bt onClick={() => abrir(<CobrarPessoa w={p.w} />)}>Cobrar</Bt>}
        />
      ))}
    </Cartao>
  );
}

function Pessoa({ w }) {
  useDados();
  const { ym, abrir, ask } = useUI();
  const p = pessoasDoMes(calc(ym)).find((x) => x.w === w);
  if (!p) return <Folha titulo={w}><p className="c-nota">Nada em aberto com {w} neste mês.</p></Folha>;
  const pendentes = p.grupos.filter((g) => g.aberto > MIN);
  const falta = pendentes.reduce((s, g) => s + g.aberto, 0);
  const tudo = () => ask('Marcar como recebido tudo o que ' + w + ' deve (' + R(falta) + ')? Entra nas Entradas de ' + mesMin(ym) + '.', () => {
    pendentes.forEach((g) => receber(g, ym));
    commit();
  });
  return (
    <Folha titulo={w} sub={falta > MIN ? 'deve ' + R(falta) : 'em dia'}>
      {pendentes.length > 0 && (
        <div className="c-dois" style={{ marginBottom: 14 }}>
          <button type="button" className="btn" onClick={tudo}>Recebi tudo</button>
          <button type="button" className="btn" onClick={() => abrir(<Abater w={w} grupos={pendentes} />)}>Abater</button>
          {aReceber()[w] && <button type="button" className="btn" onClick={() => abrir(<CobrarPessoa w={w} />)}>Cobrar</button>}
        </div>
      )}
      {p.grupos.map((g) => (
        <div key={g.key}>
          {(g.aberto > MIN || !g.pgs.length) && <LinhaAberta g={g} ym={ym} />}
          {pagosAqui(g, ym).slice().reverse().map((x) => <LinhaPaga key={x.id} g={g} p={x} ym={ym} />)}
        </div>
      ))}
    </Folha>
  );
}

// ---------- Busca ----------

const LIMITE = 60;

function Busca({ sair }) {
  const { ym, busca, setBusca, irPara, setTab } = useUI();
  const [limite, setLimite] = useState(LIMITE);
  useVoltar(sair);
  const tem = !!norm(busca);
  const r = tem ? juntarBusca(buscarTudo(busca, ym), filtrarMes(calc(ym), busca), ym) : null;
  const itens = r ? r.meses.flatMap((x) => x.itens) : [];
  const gastos = sum(itens.filter((x) => x.t && (x.t.k === 'fixo' || x.t.k === 'var')));
  const ver = [];
  let n = 0;
  for (const x of r ? r.meses : []) {
    if (n >= limite) break;
    ver.push(x);
    n += x.itens.length;
  }
  const verMes = (m) => {
    irPara(m);
    sair();
  };
  return (
    <>
      <header className="c-cab com-volta">
        <BotaoIcone n="anterior" rotulo="Voltar" onClick={sair} />
        <div className="c-busca"><input type="search" autoFocus enterKeyHint="search" aria-label="Buscar" placeholder="Nome, pessoa ou valor" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(LIMITE); }} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} /></div>
        {busca && <BotaoIcone n="fechar" rotulo="Limpar" onClick={() => setBusca('')} />}
      </header>
      <Rolagem>
        {!tem && <p className="c-nota">Procura em todos os meses. Escreva um pedaço do nome, uma pessoa, uma categoria ou um valor, como 89,90.</p>}
        {tem && !r.total && <Vazio cartao titulo="Nada encontrado">Confira a escrita ou tente outra palavra.</Vazio>}
        {tem && itens.length > 0 && <p className="c-nota">{itens.length === 1 ? '1 lançamento' : itens.length + ' lançamentos'}{gastos > MIN && <> · gastos <b>{R(gastos)}</b></>}</p>}
        {tem && r.assin.length > 0 && (
          <Cartao titulo="Assinaturas">
            {r.assin.map((x) => <Ln key={x.a.id} icone={<IconeCategoria c="Assinaturas" />} titulo={x.a.n} sub={x.n ? R(x.total) + ' desde ' + lbl(x.a.desde) : 'ainda não cobrou'} v={R(x.v)} vs={x.anual ? 'por ano' : 'por mês'} onClick={() => { sair(); setTab('str'); }} />)}
          </Cartao>
        )}
        {ver.map(({ m, itens: l }) => (
          <Cartao key={m} titulo={nomeMes(m) + ' ' + m.slice(0, 4)} lado={<Bt onClick={() => verMes(m)}>Abrir mês</Bt>}>
            {l.map((x) => {
              if (x.t) return <LinhaLancamento key={x.id} t={x.t} comData />;
              if (x.gprev) return <LinhaPrevisto key={x.id} p={x.gprev} />;
              if (x.prev) return <LinhaEntradaPrevista key={x.id} p={x.prev} />;
              return <Ln key={x.id} icone={<IconeCategoria n={x.tag === 'recebido' ? 'pessoas' : 'dividas'} />} titulo={x.d} sub={[x.data && br(x.data), x.tag].filter(Boolean).join(' · ')} v={R(x.v)} azul={x.tag === 'recebido'} />;
            })}
          </Cartao>
        ))}
        {tem && ver.length < r.meses.length && <button type="button" className="btn" onClick={() => setLimite(limite + LIMITE)}>Mostrar meses mais antigos</button>}
      </Rolagem>
    </>
  );
}

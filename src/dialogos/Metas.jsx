// Janelas da página Metas: detalhe, criar/editar, tirar dinheiro, excluir,
// marcar um item como comprado e editar um item de "Quero comprar".

import { useState } from 'react';
import { S, commit, useDados } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import {
  CORES_META, acharMeta, apagarAnotacao, apagarGuardado, comprarItem, corMeta, corSugerida, criarMeta, excluirMeta, graosDoPote, guardado, guardadoAntes,
  historico, metaDoItem, metasAbertas, mudarGuardadoAntes, precisaPorMes, situacao, tirarDaMeta,
} from '../lib/metas.js';
import { mesDaCompra } from '../lib/faturas.js';
import { R, addM, arrumarData, br, ev, hoje, lbl, mesAtual, resolverConta, sum, valorCampo } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, SelectCategoria } from '../ui/comuns.jsx';
import { Pote } from '../ui/Cafe.jsx';
import { BarrasMeses, mesMin, r0, rs } from '../ui/MetaPecas.jsx';
import { NovoLancamento } from '../ui/NovoLancamento.jsx';
import Icone from '../ui/Icone.jsx';

export const ESTADOS = {
  ok: ['no ritmo', 'ok'],
  baixo: ['abaixo do ritmo', 'baixo'],
  livre: ['sem prazo', 'livre'],
  nova: ['começou agora', 'livre'],
  parada: ['parada', 'baixo'],
  passou: ['prazo passou', 'baixo'],
  chegou: ['chegou', 'ok'],
  usada: ['concluída', 'ok'],
};

export function ChipMeta({ s }) {
  const [nome, cls] = s.estado === 'parada' && s.nuncaGuardou ? ['ainda sem ritmo', 'livre'] : ESTADOS[s.estado];
  return <span className={'mt-chip ' + cls}>{nome}</span>;
}

function CampoValor({ rotulo, valor, onChange, ajuda, ...props }) {
  return (
    <label className="fl">
      {rotulo}
      <input inputMode="text" placeholder="R$ 0,00" value={valor} onChange={(e) => onChange(e.target.value)} onBlur={(e) => onChange(resolverConta(e.target.value))} {...props} />
      {ajuda && <small className="mu">{ajuda}</small>}
    </label>
  );
}

/** Opção com título e explicação, uma embaixo da outra */
function Opcoes({ rotulo, nome, valor, onChange, itens }) {
  return (
    <div className="fl">
      {rotulo}
      <div className="mt-ops" role="radiogroup" aria-label={rotulo}>
        {itens.map(([k, titulo, texto]) => (
          <label key={k} className={'mt-op larga' + (valor === k ? ' on' : '')}>
            <input type="radio" name={nome} checked={valor === k} onChange={() => onChange(k)} />
            <span><b>{titulo}</b><small>{texto}</small></span>
          </label>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detalhe
// ---------------------------------------------------------------------------

const LINHAS_HISTORICO = 5;
const POTE = 20; // grãos no pote grande

function deOnde(x) {
  const outra = x.tr && acharMeta(x.tr);
  switch (x.tipo) {
    case 'guardou': return [x.d, 'Guardar e investir no Mês'];
    case 'tirou': return ['Tirou para usar', 'voltou para o saldo de ' + mesMin(x.m)];
    case 'passou': return [(x.v < 0 ? 'Passou para ' : 'Veio de ') + (outra ? outra.n : 'outra meta'), 'continua guardado'];
    case 'semmeta': return ['Saiu da meta', 'continua guardado, sem meta'];
    case 'antes': return ['Já tinha guardado', 'fora do Coffree'];
    default: return ['Já tinha guardado', 'anotado na meta'];
  }
}

/** antes: quanto tinha antes de "Guardar agora", para os grãos novos caírem no pote */
export function DetalheMeta({ id, antes }) {
  useDados();
  const { abrir, ask } = useUI();
  const [todos, setTodos] = useState(false);
  const g = acharMeta(id);
  if (!g) return null;
  const s = situacao(g);
  const cur = mesAtual();
  const usada = s.estado === 'usada';
  const n = graosDoPote(s.juntou, g, POTE);
  const volta = () => abrir(<DetalheMeta id={id} />);
  const hist = historico(g).reverse();
  const vis = todos ? hist : hist.slice(0, LINHAS_HISTORICO);
  const meses = [];
  for (let i = 5; i >= 0; i--) meses.push({ m: addM(cur, -i), v: s.meses[addM(cur, -i)] || 0 });

  const excluir = (x) => {
    const doMes = x.tipo === 'guardou' || x.tipo === 'tirou';
    ask('Excluir ' + R(Math.abs(x.v)) + ' de ' + (x.dt ? br(x.dt) : 'antes') + '?' + (doMes ? ' Sai do Mês também.' : x.tipo === 'passou' ? ' O dinheiro volta para a meta de antes.' : ''), () => {
      if (doMes) apagarGuardado(x.id);
      else apagarAnotacao(x.id);
      commit();
      volta();
    });
  };

  const tirar = [s.estado === 'chegou' ? 'Usar o dinheiro' : 'Tirar dinheiro', () => abrir(<TirarDinheiro id={id} volta={volta} tudo={s.estado === 'chegou'} />)];
  const botoes = [];
  if (s.estado !== 'usada' && s.estado !== 'chegou') botoes.push(['Guardar agora', () => abrir(<NovoLancamento tipo="inv" meta={id} volta={() => abrir(<DetalheMeta id={id} antes={s.guardado} />)} />)]);
  if (s.guardado > 0.004) botoes.push(tirar);

  return (
    <Dialogo titulo={g.n} cancelar="Fechar" botoes={botoes} extra={['Editar meta', () => abrir(<FormMeta id={id} volta={volta} />)]}>
      <div className="dv-det mt-det" style={{ '--c': corMeta(g) }}>
        <div className="mt-pote">
          <Pote n={n} total={POTE} tam={168} tampa={usada || s.estado === 'chegou' ? corMeta(g) : undefined} de={antes === undefined ? n : graosDoPote(antes, g, POTE)} />
          <div>
            <b>{R(s.juntou)}</b>
            <span className="mu">{usada ? 'juntados para esta meta' + (s.usou ? ', já usados' : '') : 'de ' + R(g.t) + ' · ' + s.pct + '%'}</span>
            {!usada && <p>{s.estado === 'chegou' ? 'O pote encheu!' : <>Cada grão vale {rs(g.t / POTE)}. {POTE - n === 1 ? 'Falta 1' : 'Faltam ' + (POTE - n)} para encher o pote.</>}</p>}
          </div>
        </div>
        {s.falta > 0.004 && s.estado !== 'usada' && (
          <div className="mt-kpi">
            <div><b>{rs(s.falta)}</b><small>falta</small></div>
            <div><b>{s.precisa ? r0(s.precisa) : '—'}</b><small>{s.precisa ? 'por mês até ' + lbl(g.pz) : 'sem prazo'}</small></div>
            <div><b>{s.ritmo > 0.004 ? r0(s.ritmo) : '—'}</b><small>você guarda por mês</small></div>
          </div>
        )}
        <p className="mt-frase"><ChipMeta s={s} /> <span>{frase(s)}</span></p>
        <div>
          <b className="mt-sub">Guardado por mês</b>
          <BarrasMeses dados={meses} rotulo="Guardado por mês" className="cor" />
        </div>
        <div>
          <div className="mt-h th"><span>Data</span><span>De onde veio</span><span className="v">Valor</span><span /></div>
          {vis.map((x) => {
            const [a, b] = deOnde(x);
            return (
              <div key={x.id + x.tipo} className="mt-h">
                <span>{x.dt ? br(x.dt) : '—'}{x.dt && x.dt.slice(0, 4) !== cur.slice(0, 4) && <small>{x.dt.slice(0, 4)}</small>}</span>
                <span className="mt-h-d">{a}<small>{b}</small></span>
                <span className="v">{x.v < 0 ? '− ' : ''}{R(Math.abs(x.v))}</span>
                <button className="x del" aria-label={'Excluir ' + a} title="Excluir" onClick={() => excluir(x)}><Icone n="excluir" tam={16} /></button>
              </div>
            );
          })}
          {!hist.length && <div className="empty">Nada guardado ainda. Use "Guardar agora" para começar.</div>}
          {hist.length > vis.length && <button type="button" className="lnk" onClick={() => setTodos(true)}>Ver {hist.length - vis.length === 1 ? 'mais um' : 'os outros ' + (hist.length - vis.length)}</button>}
        </div>
      </div>
    </Dialogo>
  );
}

function frase(s) {
  const { g } = s;
  switch (s.estado) {
    case 'usada': return <>O dinheiro desta meta já foi usado. Para voltar atrás, exclua a saída no histórico abaixo.</>;
    case 'chegou': return <>Juntou tudo{s.chegouEm ? <> em <b>{lbl(s.chegouEm)}</b></> : ''}. O dinheiro continua guardado até você usar.</>;
    case 'nova': return <>A previsão aparece depois do primeiro mês guardando.</>;
    case 'parada': return s.nuncaGuardou ? <>Guarde pelo Coffree para ver quando ela chega.</> : <>Nada guardado nos últimos 3 meses, então não dá para prever quando chega.</>;
    case 'ok': return <>Nesse ritmo chega em <b>{lbl(s.chega)}</b>, dentro do prazo.</>;
    case 'baixo': return <>Nesse ritmo chega em <b>{lbl(s.chega)}</b>. Para chegar em {lbl(g.pz)}, guarde mais {r0(s.precisa - s.ritmo)} por mês.</>;
    case 'passou': return <>O prazo era {lbl(g.pz)}.{s.chega ? <> Nesse ritmo chega em <b>{lbl(s.chega)}</b>.</> : ''} Em "Editar meta" dá para mudar o prazo.</>;
    default: return <>Nesse ritmo chega em <b>{lbl(s.chega)}</b>.</>;
  }
}

// ---------------------------------------------------------------------------
// Criar e editar
// ---------------------------------------------------------------------------

/** id: edita a meta. item: item de "Quero comprar" que vai virar meta. */
export function FormMeta({ id, item, volta }) {
  const { abrir, fechar, toast } = useUI();
  const g = acharMeta(id);
  const cur = mesAtual();
  const [n, setN] = useState(g ? g.n : item ? item.n : '');
  const [t, setT] = useState(g ? valorCampo(g.t) : item && item.c > 0 ? valorCampo(item.c) : '');
  const [pz, setPz] = useState(g ? g.pz || '' : item && item.dt && item.dt.slice(0, 7) >= cur ? item.dt.slice(0, 7) : '');
  const [cor, setCor] = useState(() => (g ? corMeta(g) : corSugerida()));
  const [antes, setAntes] = useState(g && guardadoAntes(g) > 0 ? valorCampo(guardadoAntes(g)) : '');

  const total = ev(t) || 0;
  const jaTem = ev(antes) || 0;
  const falta = total - (g ? guardado(g) - guardadoAntes(g) : 0) - jaTem;
  const porMes = total > 0 && falta > 0.004 && pz >= cur ? precisaPorMes(falta, pz) : 0;

  const salvar = () => {
    if (!n.trim() || !(total > 0)) {
      toast('Preencha o nome e quanto quer juntar.');
      return;
    }
    const prazo = pz ? arrumarData(pz + '-01').slice(0, 7) : '';
    if (pz && !prazo) {
      toast('Confira o ano do prazo.');
      return;
    }
    if (!g && prazo && prazo < cur) {
      toast('O prazo já passou. Escolha ' + lbl(cur) + ' ou depois.');
      return;
    }
    if (g) {
      g.n = n.trim();
      g.t = total;
      g.cor = cor;
      if (prazo) g.pz = prazo;
      else delete g.pz;
      if (Math.abs(jaTem - guardadoAntes(g)) > 0.004) mudarGuardadoAntes(g, jaTem);
    } else criarMeta({ n: n.trim(), t: total, pz: prazo, cor, antes: jaTem, item });
    commit();
    if (volta) volta();
    else fechar();
    toast(g ? 'Meta salva.' : 'Meta criada!');
  };

  return (
    <Dialogo
      titulo={g ? 'Editar meta' : 'Nova meta'}
      botoes={[[g ? 'Salvar' : 'Criar meta', salvar]]}
      extra={g ? ['Excluir meta', () => abrir(<ExcluirMeta id={id} />)] : null}
    >
      <form className="novo mt-form" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="Nome" placeholder="Ex.: viagem, reserva, notebook" value={n} onChange={(e) => setN(e.target.value)} autoFocus={!item} />
        <div className="dupla">
          <CampoValor rotulo="Quanto quer juntar" valor={t} onChange={setT} autoFocus={!!item && !t} />
          <Campo rotulo="Até quando (opcional)" type="month" value={pz} onChange={(e) => setPz(e.target.value)} />
        </div>
        <div className="fl">
          Cor
          <div className="mt-cores" role="group" aria-label="Cor">
            {CORES_META.map(([c, nome]) => (
              <button key={c} type="button" className={c === cor ? 'on' : ''} style={{ '--c': c }} aria-label={nome} title={nome} aria-pressed={c === cor} onClick={() => setCor(c)} />
            ))}
          </div>
        </div>
        <CampoValor rotulo="Já tinha guardado antes, fora do Coffree (opcional)" valor={antes} onChange={setAntes} ajuda="Conta para a meta, mas não entra em nenhum mês." />
        <div className="mt-aviso">
          {porMes > 0 ? (
            <>Para chegar em {lbl(pz)}, guarde <b>{R(porMes)} por mês</b>.</>
          ) : (
            'Com prazo, a meta diz quanto você precisa guardar por mês e avisa se o ritmo cair. Sem prazo, mostra quando chega no ritmo atual.'
          )}
        </div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

export function ExcluirMeta({ id }) {
  const { fechar, toast } = useUI();
  const g = acharMeta(id);
  if (!g) return null;
  const h = historico(g);
  const noMes = sum(h.filter((x) => x.tipo === 'guardou' || x.tipo === 'tirou'));
  const anotado = sum(h.filter((x) => x.tipo !== 'guardou' && x.tipo !== 'tirou'));
  return (
    <Dialogo
      titulo={'Excluir ' + g.n + '?'}
      botoes={[]}
      extra={['Excluir meta', () => {
        excluirMeta(g);
        commit();
        fechar();
        toast('Meta excluída.');
      }]}
    >
      <p>
        {noMes > 0.004 ? (
          <>O dinheiro não some: <b>{R(noMes)}</b> continuam em Guardar e investir, nos meses em que você guardou, só que sem meta.</>
        ) : (
          'A meta sai da lista. Os lançamentos do Mês não mudam.'
        )}
      </p>
      {anotado > 0.004 && <p className="mu">Os {R(anotado)} de "já tinha guardado" são só uma anotação desta meta e saem junto com ela.</p>}
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Tirar dinheiro
// ---------------------------------------------------------------------------

export function TirarDinheiro({ id, volta, tudo }) {
  const { fechar, toast } = useUI();
  const g = acharMeta(id);
  const tem = g ? guardado(g) : 0;
  const outras = g ? metasAbertas().filter((x) => x !== g) : [];
  const [v, setV] = useState(tudo ? valorCampo(tem) : '');
  const [dt, setDt] = useState(hoje);
  const [para, setPara] = useState('usar');
  const [outra, setOutra] = useState(outras.length ? outras[0].id : '');
  if (!g) return null;
  const valor = ev(v) || 0;
  const mes = mesMin(dt || hoje());

  const tirar = () => {
    const data = arrumarData(dt);
    if (!(valor > 0)) return toast('Informe quanto vai tirar.');
    if (valor > tem + 0.004) return toast('A meta tem ' + R(tem) + '. Escolha um valor até esse.');
    if (!data) return toast('Confira a data.');
    if (data > hoje()) return toast('Escolha uma data até hoje.');
    tirarDaMeta(g, valor, data, para === 'outra' ? outra : para);
    commit();
    if (volta && acharMeta(id)) volta();
    else fechar();
    toast(para === 'usar' ? R(valor) + ' voltaram para o saldo de ' + mesMin(data) + '.' : para === 'sem' ? 'O dinheiro continua guardado, sem meta.' : 'Passou para ' + acharMeta(outra).n + '.');
  };

  const itens = [['usar', 'Vou usar agora', 'volta para o saldo de ' + mes]];
  if (outras.length) itens.push(['outra', 'Passar para outra meta', 'continua guardado; você escolhe a meta']);
  itens.push(['sem', 'Deixar guardado, sem meta', 'o saldo não muda']);

  return (
    <Dialogo titulo="Tirar dinheiro da meta" botoes={[['Tirar da meta', tirar]]}>
      <div className="novo mt-form">
        <p>{g.n}: <b>{R(tem)}</b> guardados</p>
        <div className="dupla">
          <CampoValor rotulo="Quanto" valor={v} onChange={setV} autoFocus />
          <Campo rotulo="Data" type="date" max={hoje()} value={dt} onChange={(e) => setDt(e.target.value)} />
        </div>
        <Opcoes rotulo="Para onde vai?" nome="destino" valor={para} onChange={setPara} itens={itens} />
        {para === 'outra' && (
          <label className="fl">
            Qual meta
            <select value={outra} onChange={(e) => setOutra(e.target.value)}>
              {outras.map((x) => <option key={x.id} value={x.id}>{x.n} ({rs(guardado(x))} de {rs(x.t)})</option>)}
            </select>
          </label>
        )}
        <div className="mt-conta">
          <span>A meta fica com</span><b>{R(Math.max(0, tem - valor))}</b>
          <span>Saldo de {mes}</span>{para === 'usar' ? <b className="bom">+ {R(valor)}</b> : <b>não muda</b>}
        </div>
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Quero comprar
// ---------------------------------------------------------------------------

const nomePrio = { Alta: 'Alta', 'Média': 'Média', Baixa: 'Baixa' };

export function ComprouItem({ id }) {
  const { fechar, toast } = useUI();
  const x = S.lista.find((i) => i.id === id);
  const pays = formasPagamento();
  const [v, setV] = useState(x && x.c > 0 ? valorCampo(x.c) : '');
  const [dt, setDt] = useState(hoje);
  const [c, setC] = useState('');
  const [pay, setPay] = useState(pays.includes(S.defCard) ? S.defCard : pays[0] || '');
  const [np, setNp] = useState('');
  const [de, setDe] = useState('meta');
  if (!x) return null;
  const g = metaDoItem(x);
  const aberta = g && !g.fim;
  const tem = aberta ? guardado(g) : 0;
  const valor = ev(v) || 0;
  const n = Math.max(1, Math.min(60, parseInt(np) || 1));
  const daMeta = tem > 0.004 && de === 'meta';
  const usa = daMeta ? Math.min(tem, valor) : 0;
  const data = arrumarData(dt);
  const m = data ? mesDaCompra(pay, data) : mesAtual();
  const cartao = S.cards.some((k) => k.n === pay);

  const lancar = () => {
    if (!(valor > 0)) return toast('Informe quanto pagou.');
    if (!data) return toast('Confira a data.');
    comprarItem(x, { v: valor, dt: data, m, c, pay, n, daMeta });
    commit();
    fechar();
    toast('Compra lançada em Gastos de ' + mesMin(m) + (n > 1 ? ', em ' + n + ' parcelas' : '') + '.');
  };
  const soMarcar = () => {
    x.ok = true;
    x.cdt = data || hoje();
    commit();
    fechar();
    toast(x.n + ' foi para os comprados. Nada foi lançado no Mês.');
  };

  return (
    <Dialogo titulo={'Comprou: ' + x.n} botoes={[['Lançar a compra', lancar], ['Só marcar como comprado', soMarcar]]}>
      <div className="novo mt-form">
        <div className="dupla">
          <CampoValor rotulo="Quanto pagou" valor={v} onChange={setV} autoFocus={!v} />
          <Campo rotulo="Data" type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
          <label className="fl">
            Categoria
            <SelectCategoria vazio="Escolha" value={c} onChange={setC} />
          </label>
          <label className="fl">
            Pagamento
            <select value={pay} onChange={(e) => setPay(e.target.value)}>{pays.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <Campo rotulo="Parcelas" inputMode="numeric" placeholder="1 = à vista" value={np} onChange={(e) => setNp(e.target.value)} />
        </div>
        {tem > 0.004 && (
          <>
            <Opcoes
              rotulo="De onde saiu o dinheiro?"
              nome="origem"
              valor={de}
              onChange={setDe}
              itens={[
                ['meta', 'Da meta ' + g.n, 'tem ' + R(tem) + ' guardados'],
                ['mes', 'Do dinheiro do mês', 'os ' + R(tem) + ' continuam guardados, sem meta'],
              ]}
            />
            <div className="mt-conta">
              <span>Compra, em Gastos</span><b>{R(valor)}</b>
              <span>Vem da meta</span><b className={usa ? 'bom' : ''}>{usa ? '− ' : ''}{R(usa)}</b>
              <span className="fim">{n > 1 ? 'Sai do seu dinheiro, nas parcelas' : 'Sai do saldo de ' + mesMin(m)}</span><b className="fim">{R(valor - usa)}</b>
              {daMeta && tem - usa > 0.004 && <><span>Sobra, guardado sem meta</span><b>{R(tem - usa)}</b></>}
            </div>
          </>
        )}
        {(n > 1 || cartao || aberta) && (
          <p className="mu">
            {n > 1 && valor > 0 && <>{n} parcelas de {R(valor / n)}, de {lbl(m)} até {lbl(addM(m, n - 1))}. </>}
            {cartao && <>Entra na fatura {pay} de {mesMin(m)}. </>}
            {aberta && 'A meta vai para Concluídas.'}
          </p>
        )}
      </div>
    </Dialogo>
  );
}

export function EditarItem({ id }) {
  const { fechar, toast } = useUI();
  const x = S.lista.find((i) => i.id === id);
  const [n, setN] = useState(x ? x.n : '');
  const [c, setC] = useState(x && x.c > 0 ? valorCampo(x.c) : '');
  const [q, setQ] = useState(x && x.dt ? x.dt.slice(0, 7) : '');
  const [p, setP] = useState(x ? nomePrio[x.p] || 'Média' : 'Média');
  if (!x) return null;
  const salvar = () => {
    if (!n.trim()) return toast('Escreva o que quer comprar.');
    const dia = q && q !== (x.dt || '').slice(0, 7) ? arrumarData(q + '-01') : q ? x.dt : '';
    if (q && !dia) return toast('Confira o ano.');
    Object.assign(x, { n: n.trim(), c: ev(c) || 0, dt: dia, p });
    commit();
    fechar();
  };
  return (
    <Dialogo
      titulo="Editar item"
      botoes={[['Salvar', salvar]]}
      extra={['Excluir item', () => {
        S.lista = S.lista.filter((i) => i !== x);
        commit();
        fechar();
        toast(x.n + ' saiu da lista.');
      }]}
    >
      <form className="novo mt-form" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="O que quer comprar" value={n} onChange={(e) => setN(e.target.value)} autoFocus />
        <div className="dupla">
          <CampoValor rotulo="Quanto" valor={c} onChange={setC} />
          <Campo rotulo="Quando (opcional)" type="month" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="fl">
          Prioridade
          <div className="tipos mt-prio" role="group" aria-label="Prioridade">
            {Object.keys(nomePrio).map((k) => <button key={k} type="button" className={'seg' + (p === k ? ' on' : '')} aria-pressed={p === k} onClick={() => setP(k)}>{k}</button>)}
          </div>
        </div>
        {metaDoItem(x) && <p className="mu">Este item virou meta. Para mudar quanto quer juntar, edite a meta.</p>}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialogo>
  );
}

// Metas no celular: o que já foi guardado, os potes e a lista "Quero comprar". As janelas de
// detalhe, tirar dinheiro e comprar são as do computador.

import { useState } from 'react';
import { S, commit } from '../../src/lib/store.js';
import { corMeta, desfazerCompra, graosDoPote, listaCompras, metaDoItem, painelMetas, situacao } from '../../src/lib/metas.js';
import { R, addM, ev, lbl, mesAtual, resolverConta, uid } from '../../src/lib/util.js';
import { Pote } from '../../src/ui/Cafe.jsx';
import { Dialogo, useUI } from '../../src/ui/contexto.jsx';
import { TelaVazia, Vazio } from '../../src/ui/comuns.jsx';
import { mesMin, r0, rs } from '../../src/ui/MetaPecas.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { NovoLancamento } from '../../src/ui/NovoLancamento.jsx';
import { ComprouItem, DetalheMeta, EditarItem, FormMeta, TirarDinheiro } from '../../src/dialogos/Metas.jsx';
import { LinhaLancamento } from './Lancamento.jsx';
import { Barrinha, Bt, Cab, Cartao, Folha, Laranja, Ln, LnDupla, Rolagem, Total } from './pecas.jsx';

export default function Metas() {
  const { abrir } = useUI();
  const p = painelMetas();
  const nova = () => abrir(<FormMeta />);
  const pct = p.total > 0 ? Math.min(100, Math.round((p.guardado / p.total) * 100)) : 0;
  const n = p.abertas.length;
  return (
    <>
      <Cab titulo="Metas">{S.goals.length > 0 && <Bt onClick={nova}>Nova meta</Bt>}</Cab>
      <Rolagem pagina="metas">
        {!S.goals.length && (
          <TelaVazia rotulo="Minhas metas" titulo="Nenhuma meta ainda. Bora encher o pote?" botao="Criar a primeira meta" aoClicar={nova}>
            Crie uma meta para juntar dinheiro: uma viagem, uma reserva, um notebook. O Coffree mostra quanto falta e quando você chega lá.
          </TelaVazia>
        )}
        {n > 0 && (
          <Laranja rotulo="Resumo das metas" titulo="Guardado para as suas metas" valor={R(p.guardado)}>
            <Barrinha pct={pct} />
            <p><b>{pct}%</b> de {R(p.total)} {n === 1 ? 'em 1 meta' : 'em ' + n + ' metas'}.</p>
          </Laranja>
        )}
        {S.goals.length > 0 && (
          <Cartao titulo="Minhas metas">
            {n > 0 && <p className="c-nota">Cada grão no pote vale 10%.</p>}
            {p.abertas.map((s) => <LinhaMeta key={s.g.id} s={s} />)}
            {!n && <Vazio titulo="Todas as metas chegaram lá. Um brinde com café!">Crie outra em Nova meta quando quiser juntar para mais alguma coisa.</Vazio>}
          </Cartao>
        )}
        {p.depositos.length > 0 && (
          <Cartao titulo={'Guardado em ' + mesMin(mesAtual())} lado={<Total>{R(p.comMeta + p.semMeta)}</Total>}>
            {p.depositos.map((t) => <LinhaLancamento key={t.id} t={t} comData />)}
          </Cartao>
        )}
        {p.concluidas.length > 0 && (
          <Cartao titulo="Concluídas">
            {p.concluidas.map((s) => (
              <LnDupla
                key={s.g.id}
                icone={<Pote n={graosDoPote(s.juntou, s.g, 10)} tam={44} tampa={corMeta(s.g)} />}
                titulo={s.g.n}
                sub={[s.chegouEm && 'chegou em ' + lbl(s.chegouEm), s.estado === 'usada' ? s.usou && 'já usado' : 'dinheiro guardado'].filter(Boolean).join(' · ')}
                v={s.estado === 'chegou' ? undefined : R(s.g.t)}
                rotulo={'Ver ' + s.g.n}
                onClick={() => abrir(<DetalheMeta id={s.g.id} />)}
                botao={s.estado === 'chegou' && <Bt onClick={() => abrir(<TirarDinheiro id={s.g.id} tudo />)}>Usar</Bt>}
              />
            ))}
          </Cartao>
        )}
        <QueroComprar />
      </Rolagem>
    </>
  );
}

function LinhaMeta({ s }) {
  const { abrir } = useUI();
  const { g } = s;
  return (
    <LnDupla
      icone={<Pote n={graosDoPote(s.guardado, g, 10)} tam={50} />}
      titulo={g.n}
      sub={<><b>{rs(s.guardado)}</b> de {rs(g.t)}<br />{g.pz ? (s.estado === 'passou' ? 'era até ' : 'até ') + lbl(g.pz) : 'sem prazo'}{s.precisa > 0.004 ? ', ' + r0(s.precisa) + ' por mês' : ''}</>}
      rotulo={'Ver ' + g.n}
      onClick={() => abrir(<DetalheMeta id={g.id} />)}
      botao={<Bt onClick={() => abrir(<NovoLancamento tipo="inv" meta={g.id} />)}>Guardar</Bt>}
    />
  );
}

// ---------- Quero comprar ----------

function QueroComprar() {
  const { abrir } = useUI();
  const [ver, setVer] = useState(false);
  const { pend, feitos, total } = listaCompras();
  const linha = (x) => {
    const g = metaDoItem(x);
    const quando = x.ok ? 'comprado' + (x.cdt ? ' em ' + lbl(x.cdt.slice(0, 7)) : '') : 'prioridade ' + (x.p || 'Média').toLowerCase() + (x.dt ? ' · ' + lbl(x.dt.slice(0, 7)) : '');
    return <Ln key={x.id} titulo={x.n} sub={<>{quando}{!x.ok && g && ' · virou meta (' + (g.fim ? 'já usada' : situacao(g).pct + '%') + ')'}</>} v={x.c ? R(x.c) : ''} apagado={x.ok} onClick={() => abrir(<Item id={x.id} />)} />;
  };
  return (
    <Cartao titulo="Quero comprar" lado={<Bt onClick={() => abrir(<NovoItem />)}>Novo item</Bt>}>
      {total > 0.004 && <p className="c-nota">A lista soma <b>{R(total)}</b>.</p>}
      {pend.map(linha)}
      {!pend.length && <Vazio>{feitos.length ? 'Tudo comprado! Anote a próxima coisa que você quer comprar.' : 'Anote o que você quer comprar. O que for caro pode virar uma meta.'}</Vazio>}
      {feitos.length > 0 && <button type="button" className="btn c-cheio" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? 'Esconder comprados' : 'Ver comprados (' + feitos.length + ')'}</button>}
      {ver && feitos.slice().sort((a, b) => ((a.cdt || '') > (b.cdt || '') ? -1 : 1)).map(linha)}
    </Cartao>
  );
}

function Item({ id }) {
  const { abrir, fechar, ask, toast } = useUI();
  const x = S.lista.find((i) => i.id === id);
  if (!x) return null;
  const g = metaDoItem(x);
  const desfazer = () => {
    const voltar = () => {
      desfazerCompra(x);
      commit();
      toast(x.n + ' voltou para a lista.');
    };
    if (x.lan) ask('Desfazer a compra de "' + x.n + '"? O gasto lançado sai do Mês' + (g ? ' e o dinheiro volta para a meta' : '') + '.', voltar);
    else {
      fechar();
      voltar();
    }
  };
  const tirar = () => ask('Tirar "' + x.n + '" da lista?' + (g && !x.ok ? ' A meta continua.' : x.lan ? ' O gasto continua no Mês.' : ''), () => {
    S.lista = S.lista.filter((i) => i !== x);
    commit();
  });
  return (
    <Folha titulo={x.n} sub={x.ok ? 'comprado' : 'prioridade ' + (x.p || 'Média').toLowerCase()}>
      {x.c > 0 && <p className="c-vg">{R(x.c)}</p>}
      <div className="c-dois">
        {x.ok ? <button type="button" className="btn" onClick={desfazer}><Icone n="desfazer" />Não comprei</button> : <button type="button" className="btn" onClick={() => abrir(<ComprouItem id={x.id} />)}><Icone n="ok" />Comprei</button>}
        {!x.ok && <button type="button" className="btn" onClick={() => abrir(<EditarItem id={x.id} />)}><Icone n="editar" />Editar</button>}
        {!x.ok && <button type="button" className="btn" onClick={() => abrir(g ? <DetalheMeta id={g.id} /> : <FormMeta item={x} />)}><Icone n="metas" />{g ? 'Ver a meta' : 'Virar meta'}</button>}
        <button type="button" className="btn c-apaga" onClick={tirar}><Icone n="excluir" />Tirar</button>
      </div>
    </Folha>
  );
}

function NovoItem() {
  const { fechar, toast } = useUI();
  const [f, setF] = useState({ n: '', q: '', c: '', p: 'Média' });
  const mudar = (campo) => (e) => setF((x) => ({ ...x, [campo]: e.target.value }));
  const salvar = () => {
    if (!f.n.trim()) return toast('Escreva o que quer comprar.');
    const c = f.c.trim() ? ev(f.c) : 0;
    if (!(c >= 0)) return toast('Confira o valor.');
    S.lista.push({ id: uid(), n: f.n.trim(), p: f.p, c, dt: f.q ? f.q + '-01' : '', ok: false });
    commit();
    return fechar();
  };
  const cur = mesAtual();
  return (
    <Dialogo titulo="Quero comprar" botoes={[['Adicionar', salvar]]}>
      <label className="fl">O que quer comprar?<input autoFocus value={f.n} onChange={mudar('n')} /></label>
      <label className="fl">Quanto custa (opcional)<input inputMode="decimal" placeholder="R$ 0,00" value={f.c} onChange={mudar('c')} onBlur={(e) => { const v = resolverConta(e.target.value); setF((x) => ({ ...x, c: v })); }} /></label>
      <label className="fl">Prioridade<select value={f.p} onChange={mudar('p')}>{['Alta', 'Média', 'Baixa'].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="fl">Quando (opcional)<select value={f.q} onChange={mudar('q')}><option value="">Sem data</option>{Array.from({ length: 24 }, (_, i) => addM(cur, i)).map((m) => <option key={m} value={m}>{lbl(m)}</option>)}</select></label>
    </Dialogo>
  );
}

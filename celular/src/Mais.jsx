// "Mais": as páginas que não cabem na barra, o que liga ao computador, o tema e a ajuda. Os Ajustes
// ainda são os poucos que o celular precisa ter; o resto se muda no computador.

import { S, commit } from '../../src/lib/store.js';
import { cfgFor, dividaSaldo } from '../../src/lib/calc.js';
import { temaAtivo } from '../../src/lib/ajustes.js';
import { quitada } from '../../src/lib/dividas.js';
import { reverPassos } from '../../src/lib/tutorial.js';
import { R, hoje, mesAtual, sum } from '../../src/lib/util.js';
import { diaNoMes, encerradaEm, quando } from '../../src/paginas/Assinaturas.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { Chip } from '../../src/ui/comuns.jsx';
import { PONTOS, Pontos } from '../../src/ui/Explicacao.jsx';
import Icone, { GraoCofre } from '../../src/ui/Icone.jsx';
import { TodasNovidades } from '../../src/ui/Novidades.jsx';
import { EditarVale, NovoCartao } from '../../src/dialogos/Cartoes.jsx';
import { Bt, Cab, Cartao, Escolher, Folha, Ln, Rolagem, Traco } from './pecas.jsx';

const Item = ({ icone, ...props }) => <Ln icone={<span className="bic"><Traco n={icone} tam={22} /></span>} seta {...props} />;

const TEMAS = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'O do celular', 'muda junto com ele']];

export default function Mais() {
  const { setTab, abrir, toast } = useUI();
  const ym = mesAtual();
  const abertas = (S.dividas || []).filter((dv) => !quitada(dv));
  const deve = sum(abertas.map((dv) => ({ v: dividaSaldo(dv) })));
  const assin = (S.assin || []).filter((a) => a.ativo !== false && !encerradaEm(a, ym));
  const cobraHoje = assin.some((a) => {
    const q = quando(a, ym);
    return q && q.txt === 'hoje' && diaNoMes(cfgFor(a, ym).dia, ym) === +hoje().slice(8);
  });
  const tema = TEMAS.find(([k]) => k === (S.tema || 'claro')) || TEMAS[0];
  const escolherTema = () => abrir(<Escolher titulo="Tema" opcoes={TEMAS} valor={tema[0]} aoEscolher={(k) => { S.tema = k; commit(); }} />);
  const emBreve = (oQue) => toast(oQue + ' no celular vem numa próxima versão. Por enquanto, use no computador.');
  return (
    <>
      <Cab titulo="Mais" />
      <Rolagem>
        <button type="button" className="c-lig" onClick={() => setTab('copia')}>
          <span className="bic"><Traco n="trocar" tam={28} /></span>
          <span className="c-m"><b>Celular e computador</b><small>Trazer ou mandar uma cópia dos dados.</small></span>
          <Icone n="proximo" />
        </button>
        <section className="sec c-menu" aria-label="Páginas">
          <Item icone="ano" titulo="Ano" sub="resumo e cartão fidelidade" onClick={() => setTab('ano')} />
          <Item icone="dividas" titulo="Dívidas" sub={deve > 0.004 ? (abertas.length === 1 ? 'falta ' : 'faltam ') + R(deve) : 'nada em aberto'} onClick={() => setTab('mae')} />
          <Item icone="assinaturas" titulo="Assinaturas" sub={assin.length ? assin.length + (cobraHoje ? ', com cobrança hoje' : assin.length === 1 ? ' ativa' : ' ativas') : 'nenhuma cadastrada'} onClick={() => setTab('str')} />
        </section>
        <section className="sec c-menu" aria-label="O app">
          <Item icone="ajustes" titulo="Ajustes" sub="cartões, vales e saldo do banco" onClick={() => setTab('cfg')} />
          <Item icone="arquivo" titulo="Importar" sub="por enquanto, no computador" onClick={() => emBreve('Importar fatura e extrato')} />
          <Item icone={temaAtivo() === 'escuro' ? 'lua' : 'sol'} titulo="Tema" sub={tema[1].toLowerCase()} onClick={escolherTema} />
          <Item icone="duvida" titulo="Ajuda" sub="primeiros passos e novidades" onClick={() => abrir(<Ajuda />)} />
        </section>
        <p className="c-nota c-versao"><GraoCofre tam={20} /> Coffree {__VERSAO__}</p>
      </Rolagem>
    </>
  );
}

const PAGINAS = [['mes', 'Mês'], ['prox', 'Próximos meses'], ['metas', 'Metas'], ['ano', 'Ano'], ['mae', 'Dívidas'], ['str', 'Assinaturas']];

function Ajuda() {
  const { abrir, fechar, irMes } = useUI();
  const passos = () => {
    reverPassos();
    commit();
    fechar();
    irMes(mesAtual());
  };
  return (
    <Folha titulo="Ajuda">
      <Ln titulo="Primeiros passos" sub="as etapas de quem começa, no alto do Mês" seta onClick={passos} />
      <Ln titulo="Novidades" sub="o que mudou em cada versão" seta onClick={() => abrir(<TodasNovidades />)} />
      <p className="c-dia" style={{ marginTop: 6 }}>O que cada página faz</p>
      {PAGINAS.filter(([k]) => PONTOS[k]).map(([k, nome]) => <Ln key={k} titulo={nome} seta onClick={() => abrir(<Folha titulo={nome}><Pontos pagina={k} /></Folha>)} />)}
    </Folha>
  );
}

/** Só o que o celular precisa para funcionar sozinho */
export function Ajustes({ sair }) {
  const { abrir } = useUI();
  const cartoes = S.cards.filter((c) => !c.arq);
  const vales = (S.vales || []).filter((v) => !v.arq);
  const dias = (c) => (c.cl || c.vc ? [c.cl && 'fecha dia ' + c.cl, c.vc && 'vence dia ' + c.vc].filter(Boolean).join(', ') : 'sem os dias da fatura');
  const banco = () => {
    if (S.contaOff) delete S.contaOff;
    else S.contaOff = 1;
    commit();
  };
  return (
    <>
      <Cab titulo="Ajustes" voltar={sair} />
      <Rolagem>
        <Cartao titulo="Cartões e vales" lado={<Bt onClick={() => abrir(<NovoCartao />)}>Novo</Bt>}>
          {cartoes.map((c) => <Ln key={c.n} titulo={<Chip n={c.n} />} sub={dias(c)} v={S.defCard === c.n ? <span className="tag">padrão</span> : undefined} />)}
          {vales.map((v) => <Ln key={v.id} titulo={<Chip n={v.n} />} sub="vale" seta onClick={() => abrir(<EditarVale id={v.id} />)} />)}
          {!cartoes.length && !vales.length && <p className="c-nota">Nenhum cartão ainda. Cadastre os seus para separar as faturas no Mês.</p>}
        </Cartao>
        <section className="sec c-menu" aria-label="Saldo do banco">
          <label className="ck c-chave">
            <input type="checkbox" checked={!S.contaOff} onChange={banco} />
            <span><b>Mostrar o saldo do banco</b><small className="mu">quanto você tem na conta, no alto do Mês</small></span>
          </label>
        </section>
        <p className="c-nota">Pessoas, categorias, ícones e os outros ajustes ficam no computador por enquanto. O que você mudar lá vem junto na próxima cópia.</p>
      </Rolagem>
    </>
  );
}

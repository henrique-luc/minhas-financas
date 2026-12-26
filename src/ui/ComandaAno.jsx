// A comanda do ano: as contas do ano de um lado, os carimbos e o que foi bom do outro. Abre pelo
// botão da comanda de dezembro, em janeiro (virada), ou pela página Ano. Contas em src/lib/comandaAno.js.

import { comandaDoAno } from '../lib/comandaAno.js';
import { pctTexto } from '../lib/coado.js';
import { R, mesAtual, nomeMes } from '../lib/util.js';
import { Coador } from './Cafe.jsx';
import { Carimbo, CarimboPequeno } from './Carimbo.jsx';
import { useUI } from './contexto.jsx';
import Icone from './Icone.jsx';
import { IconeCategoria } from './IconeCategoria.jsx';
import { Movimento, Papel } from './Papel.jsx';
import { PremioNoAnoNovo, irAoCartao } from './Premio.jsx';

const mesMin = (m) => nomeMes(m).toLowerCase();
const juntar = (l) => (l.length > 3 ? l.slice(0, 2).join(', ') + ' e mais ' + (l.length - 2) : l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);

function subtitulo(x) {
  if (x.sobra < -0.004) return 'Ano novo, xícara nova.';
  if (x.cartao.cheio) return 'Um ano inteiro no azul!';
  if (!x.primeiros) return 'Veja como o ano fechou.';
  const [de, ate] = x.primeiros;
  return de === ate ? 'Só ' + mesMin(de) + ', o seu primeiro mês.' : 'De ' + mesMin(de) + ' a ' + mesMin(ate) + ', os seus primeiros meses.';
}

/** Os 12 meses do cartão, em carimbos pequenos */
function Fita({ x }) {
  const { cartao: c, y } = x;
  const n = c.carimbos;
  const frase = c.cheio ? 'Os 12 meses de ' + y + ' fecharam no azul.'
    : x.sobra < -0.004 && x.fim > 1 ? 'Os ' + x.fim + ' últimos meses fecharam no azul.'
    : c.melhor ? 'Melhor sequência: ' + c.melhor.n + ' meses, de ' + mesMin(c.melhor.de) + ' a ' + mesMin(c.melhor.ate) + '.'
    : n ? 'Em ' + c.fechados + (c.fechados === 1 ? ' mês fechado.' : ' meses fechados.')
    : 'Cada mês que fecha no azul ganha um.';
  return (
    <div className="cano-fita">
      <div>
        <div>
          <b className="cano-t">{c.cheio ? 'Cartão completo!' : n ? n + (n === 1 ? ' carimbo' : ' carimbos') + ' no cartão' : 'Nenhum carimbo em ' + y}</b>
          <p>{frase}</p>
        </div>
        {c.cheio && <span className="coa-selo"><Carimbo i={3} junto texto={'ANO NO AZUL • ' + y + ' • ANO NO AZUL •'} rotulo="Ano inteiro no azul" /></span>}
      </div>
      <ol aria-label="Os meses do cartão">
        {c.meses.map((q, i) => (
          <li key={q.m}>
            <CarimboPequeno estado={q.estado} i={i} />
            <span aria-hidden="true">{nomeMes(q.m)[0]}</span>
            <span className="sr">{nomeMes(q.m)}: {q.estado === 'azul' ? 'com carimbo' : q.estado === 'vazio' ? 'sem uso' : 'sem carimbo'}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** O que marcou o ano. Só entra o que aconteceu. */
function marcos(x) {
  const l = [];
  if (x.melhor) l.push(['estrela', 'Melhor mês', nomeMes(x.melhor.m) + ', sobraram ' + R(x.melhor.v)]);
  if (x.cheias.length) l.push(['metas', x.cheias.length > 1 ? 'Metas que encheram' : 'Meta que encheu', x.cheias.length > 1 ? juntar(x.cheias.map((g) => g.n)) : x.cheias[0].n + ', ' + R(x.cheias[0].v)]);
  if (x.quitadas.length) l.push(['ok', x.quitadas.length > 1 ? 'Dívidas quitadas' : 'Dívida quitada', x.quitadas.length > 1 ? juntar(x.quitadas.map((d) => d.pessoa)) : x.quitadas[0].pessoa + ', em ' + mesMin(x.quitadas[0].m)]);
  if (x.menos) l.push(['desce', 'Gastou menos em', x.menos.c + ', ' + R(x.menos.v) + ' a menos por mês']);
  return l;
}

/** A frase embaixo do total */
function Fecho({ x }) {
  if (x.sobra < -0.004) return x.maior ? <p>O que mais pesou foi <b>{x.maior.c}</b>, com {R(x.maior.v)}.</p> : null;
  const a = x.antes;
  return (
    <p>
      {x.sobra <= 0.004 ? 'Saiu tudo o que entrou.' : <><b>{pctTexto(x.xicara.pct)}</b> do que {x.xicara.base === 'metas' ? 'voltou das metas' : 'entrou'}.</>}{' '}
      {a ? (Math.abs(a.dif) < 0.005 ? 'Por mês, o mesmo que em ' + a.y + '.' : 'Por mês, ' + R(Math.abs(a.dif)) + ' a ' + (a.dif > 0 ? 'mais' : 'menos') + ' que em ' + a.y + '.')
        : x.sobra > 0.004 && x.cartao.fechados > 1 ? 'São ' + R(x.media) + ' por mês, em média.' : ''}
    </p>
  );
}

export function ComandaAno({ y, virada }) {
  const ui = useUI();
  const { abrir, fechar, irMes } = ui;
  const x = comandaDoAno(y);
  if (!x) return null;
  const azul = x.sobra > -0.004;
  const lista = marcos(x);
  const naLista = azul && x.maior && lista.length < 2; // com pouca coisa para contar, o maior gasto vai para a lista
  const porMes = x.maior && R(x.maior.med) + (x.cartao.meses.filter((q) => q.estado !== 'vazio').length > 1 ? ' por mês' : '');
  const ir = (m) => {
    fechar();
    irMes(m);
  };
  return (
    <Papel tipo="ano" larga nome={y + ' coado'} desenho={<Coador pct={x.xicara.pct} modo={x.xicara.modo} />} sub={subtitulo(x)} sair={fechar}>
      <div className="cano">
        <div>
          <Movimento x={x} />
          <div className="coa-tot">
            <div><span><b>{azul ? 'Sobrou' : 'Faltou'}</b><strong className={azul ? undefined : 'neg'}>{R(Math.abs(x.sobra))}</strong></span></div>
            <Fecho x={x} />
            {azul && x.maior && !naLista && <p className="coa-car">Onde mais gastou: <b>{x.maior.c}</b>, {porMes}.</p>}
          </div>
        </div>
        <div>
          <Fita x={x} />
          {(lista.length > 0 || naLista) && (
            <ul className="cano-marcos">
              {lista.map(([icone, t, d]) => <li key={t}><span className="bic"><Icone n={icone} tam={20} /></span><span><small>{t}</small><b>{d}</b></span></li>)}
              {naLista && <li><span className="bic"><IconeCategoria c={x.maior.c} /></span><span><small>Onde mais gastou</small><b>{x.maior.c}, {porMes}</b></span></li>}
            </ul>
          )}
        </div>
      </div>
      {x.conferir.length > 0 && (
        <div className="coa-falta">
          <span><b>Falta confirmar</b> {x.conferir.length === 1 ? 'uma conta de ' : 'contas de '}{juntar(x.conferir.map(mesMin))}. O número ainda pode mudar.</span>
          <button type="button" className="btn sm" onClick={() => ir(x.conferir[x.conferir.length - 1])}>Conferir</button>
        </div>
      )}
      <PremioNoAnoNovo y={y} voltar={() => abrir(<ComandaAno y={y} virada={virada} />)} />
      <div className="coa-bt">
        {virada ? (
          <>
            <button type="button" className="btn pri" onClick={() => ir(mesAtual())}>Começar {mesAtual().slice(0, 4)}</button>
            <button type="button" className="btn" onClick={() => { fechar(); irAoCartao(ui, y + '-12', ''); }}>Ver {y}</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={fechar}>Fechar</button>
        )}
      </div>
    </Papel>
  );
}

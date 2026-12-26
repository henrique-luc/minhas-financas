// O prêmio do cartão fidelidade: a parte do cartão que se destaca, na página Ano, e o que as
// comandas dizem dele. As contas ficam em src/lib/premio.js e as janelas em src/dialogos/Premio.jsx.
// Como o cartão, é de papel claro nos dois temas.

import { S, commit } from '../lib/store.js';
import { cartaoDoAno } from '../lib/fidelidade.js';
import { desfazerUso, levarPremio, noMeio, paraOPremio, premioDe, premioNoCartao, anoSeguinte } from '../lib/premio.js';
import { R, br, diaMes, mesAtual, nomeMes } from '../lib/util.js';
import { EscolherPremio, UsarPremio } from '../dialogos/Premio.jsx';
import { Carimbo, CarimboPequeno } from './Carimbo.jsx';
import { useUI } from './contexto.jsx';
import Icone from './Icone.jsx';

const quantos = (n) => n + (n === 1 ? ' carimbo' : ' carimbos');
const faltam = (n) => (n === 1 ? 'Falta ' : 'Faltam ') + quantos(n);
const meses = (n) => n + (n === 1 ? ' mês' : ' meses');
const abrev = (m) => nomeMes(m).slice(0, 3).toUpperCase();

/** Leva ao cartão do ano do mês m, na página Ano. onde: 'sec-fid' (o cartão), 'sec-premio' ou '' (o alto da página) */
export function irAoCartao({ irPara, setTab }, m, onde = 'sec-fid') {
  irPara(m);
  setTab('ano');
  setTimeout(() => (onde ? document.getElementById(onde)?.scrollIntoView({ block: 'center' }) : window.scrollTo(0, 0)), 60); // espera a página aparecer
}

/** Um furo para cada carimbo que o prêmio pede; o último é o presente */
function Furos({ tem, q }) {
  return (
    <ol className="prm-furos" aria-label={Math.min(tem, q) + ' de ' + quantos(q)}>
      {Array.from({ length: q }, (_, i) => (
        <li key={i} className={i < tem ? 'ok' : i === q - 1 ? 'fim' : undefined}>{i < tem ? <CarimboPequeno estado="azul" i={i} /> : i === q - 1 ? <Icone n="presente" tam={20} /> : i + 1}</li>
      ))}
    </ol>
  );
}

/** O vale embaixo do cartão do ano y. Não aparece em ano que passou sem prêmio, nem depois de "Agora não". */
export function ValeDoPremio({ y, cartao }) {
  const { abrir, toast, mudou } = useUI();
  const x = premioNoCartao(y, cartao);
  if (!x) return null;
  const { p, estado } = x;
  const passou = y < mesAtual().slice(0, 4);
  const escolher = (ano) => <button type="button" className="btn sm" onClick={() => abrir(<EscolherPremio y={ano} />)}>{premioDe(ano) ? 'Trocar' : 'Escolher prêmio'}</button>;
  const levar = () => {
    const volta = levarPremio(y);
    commit();
    mudou('O prêmio foi para o cartão de ' + anoSeguinte(y) + '.', volta);
  };
  const usado = () => {
    const { gasto, desfazer } = desfazerUso(y);
    commit();
    mudou('O prêmio voltou.' + (gasto ? ' O gasto dele saiu do Mês.' : ''), desfazer);
  };
  const agoraNao = () => {
    S.premioNao = y;
    commit();
    toast('Tudo bem. O convite volta em ' + anoSeguinte(y) + '.');
  };
  const T = {
    convite: () => x.para === y
      ? ['Prêmio do cartão', 'Quer um motivo a mais para fechar no azul?', 'Você escolhe. Por exemplo: 10 carimbos, um jantar fora.']
      : ['Prêmio do cartão', 'Já dá para escolher o prêmio de ' + x.para, 'O cartão novo começa em janeiro. Por exemplo: 10 carimbos, um jantar fora.'],
    marcado: () => ['Prêmio de ' + x.y, p.n, 'Com ' + quantos(p.q) + '. O cartão novo começa em janeiro.'],
    andando: () => ['Prêmio de ' + y, p.n, passou ? faltam(x.falta) + ', e ainda há mês por conferir.' : faltam(x.falta) + ', e o ano ainda tem ' + meses(x.restam) + '.'],
    apertado: () => ['Prêmio de ' + y, p.n, faltam(x.falta) + ', e o ano tem mais ' + meses(x.restam) + '. Pode ser com menos, ou no ano que vem.'],
    faltou: () => ['Prêmio de ' + y, p.n, (x.falta === 1 ? 'Faltou ' : 'Faltaram ') + quantos(x.falta) + '.' + (x.levar ? ' Quer tentar de novo em ' + anoSeguinte(y) + '?' : '')],
    liberado: () => ['Prêmio de ' + y + ' liberado!', p.n, 'Liberado em ' + nomeMes(x.em).toLowerCase() + '. Use quando quiser: não vence.'],
    usado: () => ['Prêmio de ' + y, p.n, 'Usado em ' + diaMes(p.uso) + (p.uso.slice(0, 4) === y ? '' : ' de ' + p.uso.slice(0, 4)) + (x.custou > 0.004 ? ', ' + R(x.custou) : '') + '.'],
  };
  const [rotulo, titulo, texto] = T[estado]();
  const selo = estado === 'liberado' ? ['LIBERADO • ' + abrev(x.em) + ' ' + y + ' • LIBERADO •', 4] : estado === 'usado' ? ['USADO • ' + abrev(p.uso.slice(0, 7)) + ' ' + p.uso.slice(0, 4) + ' • USADO • ' + br(p.uso).slice(0, 5) + ' •', 6] : null;
  const comFuros = estado === 'andando' || estado === 'apertado' || estado === 'faltou';
  return (
    <section className={'prm' + (estado === 'usado' ? ' usado' : '')} id="sec-premio" aria-label="Prêmio do cartão">
      <div className="prm-in">
        <div className="prm-t">
          <span className="prm-ic"><Icone n="presente" tam={28} /></span>
          <div><small>{rotulo}</small><h3>{titulo}</h3><small>{texto}</small></div>
        </div>
        {comFuros && <Furos tem={x.carimbos} q={p.q} />}
        {selo && <span className="prm-selo"><Carimbo i={selo[1]} junto texto={selo[0]} /></span>}
        <div className="prm-bt">
          {estado === 'convite' && <><button type="button" className="lnk" onClick={agoraNao}>Agora não</button>{escolher(x.para)}</>}
          {(estado === 'marcado' || ((estado === 'andando' || estado === 'apertado') && !passou)) && escolher(x.y)}
          {x.levar === 1 && <button type="button" className="btn sm" onClick={levar}>Levar para {anoSeguinte(y)}</button>}
          {estado === 'liberado' && <button type="button" className="btn sm" onClick={() => abrir(<UsarPremio y={y} />)}>Usar o prêmio</button>}
          {estado === 'usado' && <button type="button" className="lnk" onClick={usado}>Desfazer</button>}
        </div>
      </div>
    </section>
  );
}

/** " Faltam 2 para um jantar.", na comanda do mês que deu o carimbo mais novo (o nº n do ano y) */
export function faltaParaOPremio(y, n) {
  const x = premioDe(y) && premioNoCartao(y);
  if (!x || x.estado !== 'andando' || n !== x.carimbos) return '';
  return ' ' + (x.falta === 1 ? 'Falta 1 ' : 'Faltam ' + x.falta + ' ') + paraOPremio(x.p.n) + '.';
}

function Faixa({ children, botao }) {
  return (
    <div className="coa-falta com-ic">
      <Icone n="presente" tam={24} />
      <span>{children}</span>
      {botao}
    </div>
  );
}

/** Na comanda do mês em que o prêmio foi liberado */
export function PremioLiberado({ y, n, ver }) {
  const x = premioDe(y) && premioNoCartao(y);
  if (!x || n !== x.p.q || (x.estado !== 'liberado' && x.estado !== 'usado')) return null;
  return <Faixa botao={<button type="button" className="btn sm" onClick={ver}>Ver prêmio</button>}><b>Prêmio liberado:</b> {noMeio(x.p.n)}!</Faixa>;
}

/** Na comanda do ano y: o prêmio que ficou esperando, o que faltou ou a escolha do próximo. voltar: reabre a comanda */
export function PremioNoAnoNovo({ y, voltar }) {
  const ui = useUI();
  const x = premioDe(y) && premioNoCartao(y, cartaoDoAno(y));
  const prox = anoSeguinte(y);
  if (x && x.estado === 'liberado') {
    const ver = () => {
      ui.fechar();
      irAoCartao(ui, y + '-12', 'sec-premio');
    };
    return <Faixa botao={<button type="button" className="btn sm" onClick={ver}>Ver prêmio</button>}><b>Seu prêmio está esperando:</b> {noMeio(x.p.n)}.</Faixa>;
  }
  if (prox !== mesAtual().slice(0, 4) || premioDe(prox) || (x && x.estado === 'andando')) return null;
  if (x && x.estado === 'faltou') {
    const levar = () => {
      const nome = x.p.n;
      const volta = levarPremio(y);
      commit();
      ui.mudou('“' + nome + '” agora é o prêmio de ' + prox + '.', volta);
    };
    return <Faixa botao={<button type="button" className="btn sm" onClick={levar}>Levar para {prox}</button>}><b>{(x.falta === 1 ? 'Faltou ' : 'Faltaram ') + quantos(x.falta)}</b> {paraOPremio(x.p.n)}. Quer tentar de novo?</Faixa>;
  }
  return (
    <Faixa botao={<button type="button" className="btn sm" onClick={() => ui.abrir(<EscolherPremio y={prox} voltar={voltar} />)}>Escolher prêmio</button>}>
      <b>Cartão novo em {prox}.</b> {x ? 'Em ' + y + ' o prêmio foi ' + noMeio(x.p.n) + '. Qual vai ser o próximo?' : 'Quer escolher um prêmio para ele?'}
    </Faixa>
  );
}

// Quem te deve, somando gastos divididos e assinaturas de todos os meses (aReceber, em calc.js).
// Aparece igual em Dívidas e em Assinaturas.

import { aReceber, mesesTxt, porNome } from '../../src/lib/calc.js';
import { R, sum } from '../../src/lib/util.js';
import { useUI } from '../../src/ui/contexto.jsx';
import { CobrarPessoa } from '../../src/dialogos/Cobrar.jsx';
import { Bt, Cartao, Folha, Ln, LnDupla, Total } from './pecas.jsx';

const nomes = (l) => {
  const u = [...new Set(l.map((x) => x.n))];
  return u.length > 3 ? u.slice(0, 2).join(', ') + ' e mais\u00a0' + (u.length - 2) : u.join(', ');
};

export default function QuemTeDeve() {
  const { abrir } = useUI();
  const dv = aReceber();
  const quem = Object.keys(dv).sort((x, y) => dv[y].tot - dv[x].tot);
  if (!quem.length) return null;
  return (
    <Cartao titulo="Quem te deve" lado={<Total>{R(sum(quem.map((k) => ({ v: dv[k].tot }))))}</Total>}>
      {quem.map((w) => (
        <LnDupla key={w} curta titulo={w} sub={nomes(dv[w].it)} v={R(dv[w].tot)} rotulo={'Ver o que ' + w + ' deve'} onClick={() => abrir(<Detalhe w={w} l={dv[w].it} total={dv[w].tot} />)} botao={<Bt onClick={() => abrir(<CobrarPessoa w={w} />)}>Cobrar</Bt>} />
      ))}
    </Cartao>
  );
}

function Detalhe({ w, l, total }) {
  const { abrir } = useUI();
  return (
    <Folha titulo={w} sub={'deve ' + R(total)}>
      {porNome(l).map((g) => <Ln key={g.n + (g.as ? '|as' : '')} titulo={g.n} sub={mesesTxt(g.meses)} v={R(g.v)} />)}
      <p className="c-nota" style={{ padding: '10px 0' }}>Para marcar que {w} pagou, abra o mês e toque no nome em Divididos.</p>
      <button type="button" className="btn c-g" onClick={() => abrir(<CobrarPessoa w={w} />)}>Cobrar</button>
    </Folha>
  );
}

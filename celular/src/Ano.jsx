// O Ano no celular: quanto sobrou, o cartão fidelidade, o resumo e os meses. Sempre com tudo o que
// passou por você; a escolha "Só a minha parte" do computador também vale aqui.

import { S, commit } from '../../src/lib/store.js';
import { painelAno } from '../../src/lib/ano.js';
import { temComandaDoAno } from '../../src/lib/comandaAno.js';
import { MN, R, lbl, mesAtual, nomeMes } from '../../src/lib/util.js';
import { Cartoes, Categorias, Comprometido, Divididos, Rc } from '../../src/paginas/Ano.jsx';
import { CartaoFidelidade } from '../../src/ui/CartaoFidelidade.jsx';
import { ComandaAno } from '../../src/ui/ComandaAno.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { TelaVazia } from '../../src/ui/comuns.jsx';
import { BotaoIcone, Bt, Cab, Cartao, Laranja, Ln, Rolagem } from './pecas.jsx';

const MIN = 0.004;

export default function Ano({ sair }) {
  const { ym, mv, irMes, setTab, abrir } = useUI();
  const y = ym.slice(0, 4);
  const p = painelAno(y, !!S.anoMeu);
  const futuro = y > mesAtual().slice(0, 4);
  return (
    <>
      <Cab titulo="Seu ano" voltar={sair}>
        <BotaoIcone n="anterior" rotulo="Ano anterior" onClick={() => mv(-12)} />
        <b className="c-ano-n" aria-live="polite">{y}</b>
        <BotaoIcone n="proximo" rotulo="Próximo ano" onClick={() => mv(12)} />
      </Cab>
      <Rolagem key={y} pagina="ano">
        {!p.comDados ? (
          <TelaVazia sozinha rotulo={'Resumo de ' + y} titulo={futuro ? y + ' ainda não começou.' : 'Nada lançado em ' + y + '.'} botao={futuro ? null : 'Anotar no Mês'} aoClicar={() => setTab('mes')}>
            {futuro ? 'Quando o ano chegar, o resumo aparece aqui conforme você anota no Mês.' : 'O resumo do ano aparece conforme você anota entradas e gastos no Mês. Use as setas do alto para ver outro ano.'}
          </TelaVazia>
        ) : (
          <>
            <Topo p={p} y={y} />
            {!futuro && <CartaoFidelidade y={y} />}
            <Resumo p={p} y={y} />
            <Cartao titulo="Mês a mês" lado={<span className="mu">quanto sobrou</span>}>
              {p.meses.filter((x) => x.tem && x.estado !== 'futuro').reverse().map((x) => (
                <Ln key={x.m} titulo={nomeMes(x.m)} sub={(x.estado === 'aberto' ? 'até agora, gastou ' : 'gastou ') + Rc(x.gastos)} v={<span className={x.res < -MIN ? 'c-urg' : undefined}>{(x.res < -MIN ? '− ' : '') + Rc(Math.abs(x.res))}</span>} seta onClick={() => irMes(x.m)} />
              ))}
            </Cartao>
            <Categorias p={p} y={y} />
            <Cartoes p={p} />
            <Divididos p={p} />
            <Comprometido c={p.proximo} />
            {temComandaDoAno(y) && <Bt onClick={() => abrir(<ComandaAno y={y} />)}>Ver a comanda de {y}</Bt>}
          </>
        )}
      </Rolagem>
    </>
  );
}

function Topo({ p, y }) {
  const atual = y === mesAtual().slice(0, 4);
  const n = p.meses.filter((x) => x.estado === 'azul' || x.estado === 'vermelho').length; // meses que já fecharam
  return (
    <Laranja rotulo="Resumo do ano" titulo={'Sobrou em ' + y + (atual ? ' até agora' : '')} valor={R(p.sobra)} falta={p.sobra < -MIN}>
      {n > 0 && (
        <p>
          {n === 1 ? 'No mês fechado, foram ' : 'Nos ' + n + ' meses fechados, foram '}<b>{Rc(p.med.res)}</b>{n === 1 ? '.' : ' por mês, em média.'}
          {p.medAnt && <> Em {+y - 1} eram {Rc(p.medAnt.res)}.</>}
        </p>
      )}
    </Laranja>
  );
}

function Resumo({ p, y }) {
  const escolher = (meu) => {
    if (meu) S.anoMeu = 1;
    else delete S.anoMeu;
    commit();
  };
  const dv = p.dividas;
  const maior = p.cats[0];
  const dasDividas = dv.quitadas.length ? (dv.quitadas.length === 1 ? 'quitou ' + dv.quitadas[0].pessoa : 'quitou ' + dv.quitadas.length) : dv.aindaDeve > MIN ? 'faltam ' + Rc(dv.aindaDeve) + (dv.livre && !dv.semPrevisao ? ', até ' + lbl(dv.livre) : '') : '';
  return (
    <Cartao titulo={'Resumo de ' + y}>
      {p.dividiu && (
        <div className="segc q2 c-seg" role="group" aria-label="Quais gastos mostrar">
          <button type="button" className={p.meu ? '' : 'on'} aria-pressed={!p.meu} onClick={() => escolher(false)}>Tudo</button>
          <button type="button" className={p.meu ? 'on' : ''} aria-pressed={p.meu} onClick={() => escolher(true)}>Só a minha parte</button>
        </div>
      )}
      <Ln titulo="Entrou" sub={'média de ' + Rc(p.med.ent) + ' por mês'} v={R(p.ent)} azul />
      <Ln titulo="Gastou" sub={maior ? 'mais em ' + maior.k : ''} v={R(p.gastos)} />
      {p.vale > MIN && <Ln titulo="No vale" sub="à parte, não sai do seu dinheiro" v={R(p.vale)} />}
      <Ln titulo="Guardou" sub={p.melhorGuardar ? 'o melhor mês foi ' + MN[+p.melhorGuardar.m.slice(5) - 1].toLowerCase() : 'nada guardado ainda'} v={R(p.inv)} />
      {p.ret > MIN && <Ln titulo="Tirou das metas" v={R(p.ret)} />}
      {(p.dvOut > MIN || dv.aindaDeve > MIN) && <Ln titulo="Pagou de dívidas" sub={dasDividas} v={R(p.dvOut)} />}
    </Cartao>
  );
}

// Dívidas no celular: quanto falta, o que pagar neste mês, cada dívida com a barra dela e quem te deve.

import { S, commit } from '../../src/lib/store.js';
import { corPessoa } from '../../src/lib/ajustes.js';
import { TIPOS, agendaMes, pagar, quitada, quitadaEm, resumo } from '../../src/lib/dividas.js';
import { R, hoje, mesAtual, nomeMes, sum } from '../../src/lib/util.js';
import { Acerto, DetalheDivida, FormDivida, descricao, mesAno, progresso } from '../../src/paginas/Dividas.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { TelaVazia, Vazio } from '../../src/ui/comuns.jsx';
import QuemTeDeve from './QuemTeDeve.jsx';
import { Barrinha, Bt, Cab, Cartao, Laranja, Ln, Rolagem } from './pecas.jsx';

export default function Dividas({ sair }) {
  const { abrir, toast } = useUI();
  const ym = mesAtual(); // aqui vale sempre o mês de hoje: a página não tem a troca de mês
  const todas = S.dividas || [];
  const abertas = todas.filter((dv) => !quitada(dv));
  const quitadas = todas.filter(quitada);
  const rr = abertas.map(resumo);
  const deve = sum(rr.map((r) => ({ v: r.saldo })));
  const total = sum(rr.map((r) => ({ v: r.total })));
  const pago = Math.max(0, total - deve);
  const agenda = agendaMes(ym).filter((x) => !x.feito && !x.livre);
  const livre = rr.map((r) => r.quita).filter(Boolean).sort().pop();
  const semPrev = rr.filter((r) => !r.quita).length;
  const nova = () => abrir(<FormDivida />);
  const hj = +hoje().slice(8);
  const quando = (it) => {
    const n = it.dia - hj;
    return !it.dia ? 'sem dia combinado' : n < 0 ? 'venceu dia ' + it.dia : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : 'vence dia ' + it.dia;
  };
  return (
    <>
      <Cab titulo="Dívidas" voltar={sair}>{todas.length > 0 && <Bt onClick={nova}>Nova dívida</Bt>}</Cab>
      <Rolagem pagina="mae">
        {!todas.length && (
          <TelaVazia rotulo="Minhas dívidas" titulo="Nenhuma dívida anotada. Que bom!" botao="Anotar uma dívida" aoClicar={nova}>
            Se você deve algo, anote aqui: um empréstimo, um parcelamento, uma conta que alguém pagou por você. O Coffree mostra quanto falta e quando você fica livre.
          </TelaVazia>
        )}
        {abertas.length > 0 && (
          <Laranja
            rotulo="Resumo das dívidas"
            titulo="Você ainda deve"
            valor={R(deve)}
            caixas={[[R(sum(agenda)), 'para pagar em ' + nomeMes(ym).toLowerCase()], livre && [mesAno(livre), semPrev ? 'livre das que têm prazo' : 'fica livre de tudo']]}
          >
            <Barrinha pct={total > 0 ? (pago / total) * 100 : 0} />
            <p>Já pagou <b>{R(pago)}</b> de {R(total)}.</p>
          </Laranja>
        )}
        {agenda.length > 0 && (
          <Cartao titulo={'Pagar em ' + nomeMes(ym).toLowerCase()}>
            {agenda.map((it) => (
              <Ln
                key={it.dv.id}
                titulo={it.dv.pessoa}
                sub={<><span className={it.dia && it.dia - hj <= 1 ? 'c-urg' : undefined}>{quando(it)}</span>{it.parcela ? ' · ' + it.parcela + ' de ' + it.dv.parc.n : ''}</>}
                v={R(it.v)}
                botao={<Bt onClick={() => { pagar(it, ym); commit(); toast('Pagamento de ' + R(it.v) + ' anotado.'); }}>Paguei</Bt>}
              />
            ))}
          </Cartao>
        )}
        {todas.length > 0 && (
          <Cartao titulo="Minhas dívidas">
            {abertas.map((dv, i) => (
              <div key={dv.id} className="c-dv">
                <button type="button" onClick={() => abrir(<DetalheDivida id={dv.id} />)}>
                  <span className="c-dv-t"><b>{dv.pessoa} <span className="tag">{TIPOS[rr[i].tipo]}</span></b><strong>{R(rr[i].saldo)}</strong></span>
                  <small>{descricao(dv, rr[i])}</small>
                  <Barrinha pct={rr[i].pct} cor={corPessoa(dv.pessoa)} />
                  <small>{progresso(dv, rr[i])}{rr[i].quita ? ' · quita em ' + mesAno(rr[i].quita) : ''}</small>
                </button>
                <Acerto dv={dv} />
              </div>
            ))}
            {!abertas.length && <Vazio titulo="Tudo quitado. Agora o café desce leve.">Se aparecer outra, anote em Nova dívida.</Vazio>}
          </Cartao>
        )}
        <QuemTeDeve />
        {quitadas.length > 0 && (
          <Cartao titulo="Quitadas">
            {quitadas.map((dv) => <Ln key={dv.id} titulo={dv.pessoa} sub={quitadaEm(dv) ? 'quitada em ' + mesAno(quitadaEm(dv)) : TIPOS[resumo(dv).tipo]} v={R(resumo(dv).total)} apagado onClick={() => abrir(<DetalheDivida id={dv.id} />)} />)}
          </Cartao>
        )}
      </Rolagem>
    </>
  );
}

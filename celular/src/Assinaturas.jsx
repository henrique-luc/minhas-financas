// Assinaturas no celular: quanto você paga por mês, as cobranças do mês pelo dia e quem te deve.

import { S } from '../../src/lib/store.js';
import { aPeople, asCalc, assinaturasNoAno, cfgFor, cobraEm, diaMes, ehAnual, proxCobranca, repasse } from '../../src/lib/calc.js';
import { MN, R, addM, az, hoje, lbl, mesAtual, nomeMes } from '../../src/lib/util.js';
import { DetalheAssinatura, aumentoRecente, diaNoMes, encerradaEm, quando } from '../../src/paginas/Assinaturas.jsx';
import { useUI } from '../../src/ui/contexto.jsx';
import { TelaVazia } from '../../src/ui/comuns.jsx';
import { FormAssinatura } from '../../src/dialogos/Assinaturas.jsx';
import QuemTeDeve from './QuemTeDeve.jsx';
import { Bt, Cab, Cartao, Laranja, Ln, Rolagem } from './pecas.jsx';

const mes3 = (m) => MN[+m.slice(5) - 1].slice(0, 3).toLowerCase();
const nomes = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0]);

export default function Assinaturas({ sair }) {
  const { abrir, irPara } = useUI();
  const ym = mesAtual(); // sempre o mês de hoje, como em Dívidas
  const todas = (S.assin || []).filter((a) => a.ativo !== false).sort((x, y) => az(x.n || '', y.n || ''));
  const nova = () => abrir(<FormAssinatura />);
  const abrirUma = (a) => {
    irPara(ym); // a janela de detalhe mostra o mês que está escolhido
    abrir(<DetalheAssinatura id={a.id} />);
  };

  let tot = 0;
  let sua = 0;
  let pen = 0;
  let ativas = 0;
  todas.forEach((a) => {
    const m = proxCobranca(a, ym); // nas anuais, a próxima vez que ela cobra
    if (encerradaEm(a, m)) return;
    ativas++;
    const r = asCalc(a, m);
    const meses = ehAnual(r.cfg) ? 12 : 1;
    tot += r.cfg.v / meses;
    sua += r.sua / meses;
    if (m === ym) r.os.forEach((o) => (pen += repasse(a, o.w, ym, o.v).aberto));
  });
  const cobram = todas.filter((a) => !encerradaEm(a, ym) && !(a.desde && ym < a.desde) && cobraEm(a, ym)).map((a) => ({ a, c: cfgFor(a, ym) })).sort((x, y) => (x.c.dia || 99) - (y.c.dia || 99));
  const outras = todas.filter((a) => !cobram.some((x) => x.a === a));
  const hj = +hoje().slice(8);

  const linha = ({ a, c }) => {
    const r = asCalc(a, ym);
    const dia = c.dia ? diaNoMes(c.dia, ym) : 0;
    const q = quando(a, ym);
    const pessoas = aPeople(c).filter((p) => p !== 'Eu');
    const como = c.modo === 'rodizio' ? (r.resp === 'Eu' ? 'é a sua vez' : 'é a vez de ' + r.resp) : c.modo === 'igual' && pessoas.length ? 'com ' + nomes(pessoas) : 'só você';
    const subiu = aumentoRecente(a, ym);
    return (
      <Ln
        key={a.id}
        icone={<span className={'c-data' + (dia === hj ? ' hoje' : '')}>{dia || '–'}<small>{dia ? mes3(ym) : 'dia'}</small></span>}
        titulo={a.n}
        sub={<>{q && q.urg && <span className="c-urg">{q.txt} · </span>}{como}{subiu && <><br />subiu {R(subiu.para - subiu.de)} em {mes3(subiu.m)}</>}</>}
        v={R(r.sua)}
        vs={Math.abs(r.sua - c.v) > 0.004 && 'de ' + R(c.v)}
        apagado={dia > 0 && dia < hj}
        onClick={() => abrirUma(a)}
      />
    );
  };

  return (
    <>
      <Cab titulo="Assinaturas" voltar={sair}>{todas.length > 0 && <Bt onClick={nova}>Nova</Bt>}</Cab>
      <Rolagem pagina="str">
        {!todas.length ? (
          <TelaVazia sozinha rotulo="Minhas assinaturas" titulo="Nenhuma assinatura por aqui." botao="Cadastrar uma assinatura" aoClicar={nova}>
            Cadastre Netflix, Spotify, Prime Video e as outras. O Coffree mostra quanto você paga por mês e no ano, quando cada uma cobra e, se for dividida, quem já te repassou.
          </TelaVazia>
        ) : (
          <>
            <Laranja
              rotulo="Resumo das assinaturas"
              titulo="Você paga por mês, com a sua parte"
              valor={R(sua)}
              caixas={[[R(assinaturasNoAno(ym)), 'você paga no ano'], pen > 0.004 && [R(pen), 'a receber em ' + nomeMes(ym).toLowerCase()]]}
            >
              <p>{ativas === 1 ? 'A assinatura custa ' : 'As ' + ativas + ' assinaturas somam '}{R(tot)}.</p>
            </Laranja>
            {cobram.length > 0 && <Cartao titulo={nomeMes(ym)}>{cobram.map(linha)}</Cartao>}
            {outras.length > 0 && (
              <Cartao titulo="Não cobram neste mês">
                {outras.map((a) => {
                  const c = cfgFor(a, ym);
                  const fim = encerradaEm(a, ym);
                  return <Ln key={a.id} titulo={a.n} sub={fim ? 'encerrada em ' + lbl(addM(a.fim, -1)) : a.desde && ym < a.desde ? 'começa em ' + lbl(a.desde) : ehAnual(c) ? 'anual, em ' + diaMes(c) : ''} v={fim ? '' : R(asCalc(a, proxCobranca(a, ym)).sua)} vs={!fim && ehAnual(c) && 'por ano'} apagado={fim} onClick={() => abrirUma(a)} />;
                })}
              </Cartao>
            )}
          </>
        )}
        <QuemTeDeve />
      </Rolagem>
    </>
  );
}

// Conferir o que veio do arquivo antes de salvar (segunda etapa de Importar.jsx).
//
// De PDF e print, o texto foi lido pelo Coffree e pode ter erro. Por isso a soma é comparada com o total da
// fatura, as linhas em dúvida ficam destacadas com o pedaço do print, e o que ficou de fora pode ser visto.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { S, commit } from '../lib/store.js';
import { R, br, ev, hoje, lbl, mIdx, mesTexto, resolverConta, uid } from '../lib/util.js';
import { acharCompra, gravarEstorno } from '../lib/estornos.js';
import { classificar, compraDoEstorno, ligarEstorno, reconferir } from '../lib/importar.js';
import { dataDigitada } from '../lib/lerFatura.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { CampoValor, SelectCategoria } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const TIPOS_IMP = [
  ['var', 'Dia a dia'],
  ['fixo', 'Fixo'],
  ['in', 'Entrada'],
  ['est', 'Estorno'],
];
const QUANTAS = ['', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez'];

const dinheiro = (v) => (v === null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const lerValor = (s) => {
  const v = Math.abs(ev(String(s).replace(/r\$|[−–]/gi, '')));
  return v > 0 ? v : null;
};
const voltou = (p) => p.k === 'est' || p.k === 'in';
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

/**
 * leitura: { nome, formato, linhas } de OFX e CSV; de PDF e print, também { paginas, fora, totais, venc, repetidas }
 */
export function RevisarImportacao({ leitura, pay, cartao, mesFatura, trocarArquivo, trocarMes }) {
  const { ym, toast, fechar } = useUI();
  const { paginas } = leitura;
  const lida = !!paginas; // reconhecida pelo Coffree (PDF ou print), e não separada pelo banco
  const conta = useRef(0);
  const preparar = (linhas) =>
    classificar(linhas, { pay, cartao, mesFatura, sinal: lida ? 1 : 0 }).map((p, i) => ({
      ...p,
      n: conta.current++,
      dt: p.date ? br(p.date) : '',
      vt: dinheiro(p.v),
      duv: linhas[i].duv || [],
      onde: linhas[i].onde,
    }));
  const [itens, setItens] = useState(() => preparar(leitura.linhas));
  const [fora, setFora] = useState(() => (leitura.fora || []).map((l, i) => ({ ...l, n: 'f' + i })));
  const [verFora, setVerFora] = useState(false);
  const [aberta, setAberta] = useState(null); // linha com o pedaço do print à mostra
  const [total, setTotal] = useState(() => (lida && cartao && leitura.totais[0]) || null); // o que está no arquivo
  const [digitado, setDigitado] = useState('');
  const lista = useRef(null);
  const novo = useRef(null);
  const firme = useRef(null); // a linha clicada fica no mesmo lugar da tela quando outra fecha

  const opData = { cartao, mes: cartao ? mesFatura : ym, hoje: hoje() };
  const trocar = (n, f) => setItens((l) => l.map((p) => (p.n === n ? f({ ...p }) : p)));

  const mudar = (n, campo, valor) =>
    trocar(n, (q) => {
      const eraEst = q.k === 'est';
      q[campo] = valor;
      if (campo === 'k') {
        q.pay = valor === 'in' ? '' : pay;
        if (valor === 'in') q.c = '';
        delete q.compra;
        if (valor === 'est') {
          const ja = q.ja && q.aviso;
          ligarEstorno(q);
          if (ja) q.aviso = ja;
        } else if (eraEst && !q.ja) q.aviso = '';
      }
      if (campo === 'dt') {
        q.date = dataDigitada(valor, opData);
        if (!cartao) q.m = q.date.slice(0, 7);
      }
      if (campo === 'vt') q.v = lerValor(resolverConta(valor));
      return q;
    });

  /** Saiu do campo de data ou de valor: arruma o texto e vê de novo se já estava lançado */
  const pronto = (antes, campo) =>
    trocar(antes.n, (q) => {
      const eData = campo === 'dt';
      if (eData && q.date) q.dt = br(q.date);
      if (!eData && q.v !== null) q.vt = dinheiro(q.v);
      const vale = eData ? q.date : q.v !== null;
      if (vale && q.tocou) q.duv = q.duv.filter((d) => d !== (eData ? 'data' : 'valor'));
      if (q.tocou && q.date && q.v !== null) reconferir(q);
      delete q.tocou;
      return q;
    });
  const digitar = (n, campo, valor) => {
    mudar(n, campo, valor);
    trocar(n, (q) => ({ ...q, tocou: 1 }));
  };

  const naoECompra = (p) => {
    setItens((l) => l.filter((x) => x.n !== p.n));
    if (p.onde || p.d.trim()) setFora((l) => l.concat({ n: 'f' + p.n, date: p.date, d: p.d, v: voltou(p) ? -p.v : p.v, par: p.par, duv: p.duv, onde: p.onde, motivo: 'Você tirou' }));
  };
  const eCompra = (l) => {
    const [p] = preparar([l]);
    if (!p.ja) Object.assign(p, { marcado: true, k: p.k === 'in' ? 'var' : p.k, pay, aviso: p.k === 'in' ? '' : p.aviso });
    if (!p.date) p.duv = ['data'];
    setFora((x) => x.filter((y) => y.n !== l.n));
    setItens((x) => x.concat(p));
    toast(p.d + ' foi para o fim da lista.');
  };
  const acrescentar = () => {
    const n = conta.current++;
    novo.current = n;
    setItens((l) => l.concat({ n, date: '', dt: '', m: cartao ? mesFatura : '', d: '', v: null, vt: '', k: 'var', c: '', pay, par: '', marcado: true, aviso: '', duv: [], mao: 1 }));
  };
  useEffect(() => {
    if (novo.current === null) return;
    const campo = lista.current.querySelector('[data-n="' + novo.current + '"] .imp-dt');
    novo.current = null;
    if (campo) campo.focus();
  }, [itens]);

  // Clicar numa linha mostra o pedaço do print logo abaixo dela
  const abrirLinha = (e, p) => {
    if (!lida || aberta === p.n || e.target.type === 'checkbox' || e.target.tagName === 'BUTTON') return;
    firme.current = { el: e.currentTarget, topo: e.currentTarget.getBoundingClientRect().top };
    setAberta(p.n);
  };
  useLayoutEffect(() => {
    if (!firme.current) return;
    const { el, topo } = firme.current;
    firme.current = null;
    el.closest('.bb').scrollTop += el.getBoundingClientRect().top - topo;
  }, [aberta]);

  const importar = () => {
    const sel = itens.filter((p) => p.marcado);
    if (!sel.length) {
      toast('Marque pelo menos um lançamento.');
      return;
    }
    const falta = sel.find((p) => !p.date || p.v === null);
    if (falta) {
      const qual = falta.date ? 'o valor' : 'a data';
      toast((falta.d.trim() ? 'Falta ' + qual + ' de ' + falta.d.trim() : 'Falta ' + qual + ' de uma linha') + '. Preencha ou desmarque.');
      const campo = lista.current.querySelector('[data-n="' + falta.n + '"] .' + (falta.date ? 'imp-vl' : 'imp-dt'));
      campo.focus();
      campo.scrollIntoView({ block: 'center' });
      return;
    }
    // Os estornos por último: a compra que voltou pode estar neste mesmo arquivo
    for (const p of sel.filter((x) => x.k !== 'est').concat(sel.filter((x) => x.k === 'est'))) {
      const d = p.d.trim() || 'Sem descrição';
      if (p.k === 'est') {
        const x = p.compra && acharCompra(p.compra);
        const compra = x && x.resta >= p.v - 0.011 ? x : compraDoEstorno(p); // outro estorno do arquivo pode ter devolvido a mesma
        gravarEstorno({ compra: compra ? compra.id : '', v: p.v, dt: p.date, m: p.m, d, c: p.c, pay: p.pay });
        continue;
      }
      S.tx.push({ id: uid(), k: p.k, date: p.date, m: p.m, d, c: p.k === 'in' ? '' : p.c, pay: p.k === 'in' ? '' : p.pay, par: p.k === 'in' ? '' : p.par, v: p.v, paid: false });
    }
    commit();
    const meses = [...new Set(sel.map((p) => p.m))].sort();
    fechar();
    toast(sel.length + (sel.length === 1 ? ' lançamento importado' : ' lançamentos importados') + (meses.length === 1 ? ' em ' + lbl(meses[0]) + '.' : ', de ' + lbl(meses[0]) + ' a ' + lbl(meses[meses.length - 1]) + '.'));
  };

  // A conta: tudo o que foi lido, mesmo o que já estava lançado, porque também está na fatura
  const soma = Math.round(itens.reduce((a, p) => a + (voltou(p) ? -1 : 1) * (p.v || 0), 0) * 100) / 100;
  const doBanco = total ? total.v : lerValor(resolverConta(digitado));
  const dif = doBanco === null ? null : Math.round((doBanco - soma) * 100) / 100;
  const bateu = dif === 0;
  // Se a soma bate com o total, os valores lidos estão certos. Data ou valor apagado também precisa de atenção.
  const duvidas = (p) => {
    const falta = p.mao || p.tocou ? [] : [!p.date && 'data', p.v === null && 'valor'].filter(Boolean);
    return [...new Set(p.duv.filter((d) => d === 'data' || p.v === null || !bateu).concat(falta))].sort();
  };
  const emDuvida = itens.some((p) => duvidas(p).length);

  const marcados = itens.filter((p) => p.marcado);
  const todos = itens.length > 0 && marcados.length === itens.length;
  const imagens = lida && paginas.every((p) => p.img);
  const noArquivo = imagens ? 'no print' : 'no PDF';
  const quantas = leitura.linhas.length;

  return (
    <Dialogo titulo="Revisar importação" semEnter botoes={[['Importar ' + marcados.length, importar]]} extra={['Trocar arquivo', trocarArquivo]}>
      <div className="importar">
        <p className="mu" style={{ marginTop: 0 }}>
          {leitura.nome}{lida || leitura.nome.toLowerCase().endsWith(leitura.formato.toLowerCase()) ? '' : ' · ' + leitura.formato} · {cartao ? 'fatura ' + pay + ' de ' + lbl(mesFatura) : 'extrato (' + pay + ')'}
        </p>

        {lida && cartao && leitura.venc && leitura.venc !== mesFatura && Math.abs(mIdx(leitura.venc) - mIdx(mesFatura)) <= 12 && (
          <div className="imp-mes">
            <p>Está escrito que esta fatura vence em <b>{mesTexto(leitura.venc)}</b>, mas você escolheu {mesTexto(mesFatura)}.</p>
            <button type="button" className="btn sm" onClick={() => trocarMes(leitura.venc)}>Usar {mesTexto(leitura.venc)}</button>
          </div>
        )}

        {lida && cartao && !total && (
          <div className="imp-total">
            <CampoValor rotulo="Total da fatura no banco" valor={digitado} onChange={setDigitado} ajuda="Serve só para conferir. Não muda nada nas compras." />
          </div>
        )}
        {lida && cartao && doBanco !== null && (
          <section className="imp-conf" aria-label="Conferir com o total da fatura">
            <dl>
              <div><dt>Soma do que eu li</dt><dd>{R(soma)}</dd></div>
              <div>
                <dt>{total ? 'Total da fatura, ' + noArquivo + (paginas.length > 1 && imagens ? ' ' + (total.pag + 1) : '') : 'Total da fatura no banco'}</dt>
                <dd>{R(doBanco)}</dd>
                {total && !bateu && <button type="button" className="lnk" onClick={() => setTotal(null)}>Não é este</button>}
              </div>
              <div><dt>Diferença</dt><dd>{R(Math.abs(dif))}</dd></div>
            </dl>
            <p className={bateu ? 'ok' : ''} role="status">
              <Icone n={bateu ? 'ok' : 'alerta'} />
              <span>{bateu ? 'Bateu com o total da fatura.' : <NaoFecha dif={dif} emDuvida={emDuvida} fora={fora} />}</span>
            </p>
          </section>
        )}

        {lida ? (
          <p>
            Li <b>{cartao ? plural(quantas, 'compra', 'compras') : plural(quantas, 'lançamento', 'lançamentos')}</b>.{' '}
            {leitura.repetidas > 0 && (QUANTAS[leitura.repetidas] || leitura.repetidas) + (leitura.repetidas === 1 ? ' aparecia' : ' apareciam') + ' em dois prints, e contei uma vez só. '}
            Clique numa linha para ver esse pedaço {imagens ? 'do print' : 'do PDF'}.
          </p>
        ) : (
          <Resumo marcados={marcados} />
        )}

        <div className="imp-lista" role="table" aria-label="Lançamentos do arquivo" ref={lista}>
          <div className="imp-row imp-cab" role="row">
            <label className="ck" style={{ margin: 0 }} title={todos ? 'Desmarcar todos' : 'Marcar todos'}>
              <input type="checkbox" checked={todos} onChange={(e) => setItens((l) => l.map((p) => ({ ...p, marcado: e.target.checked })))} aria-label="Marcar todos" />
            </label>
            <span>Data</span>
            <span>Nome</span>
            <span>Tipo</span>
            <span>Categoria</span>
            <span className="v">Valor</span>
          </div>
          {itens.map((p) => {
            const duv = duvidas(p);
            const nome = p.d.trim() || 'linha nova';
            const mostra = duv.length > 0 || aberta === p.n;
            return (
              <div key={p.n} data-n={p.n} className={'imp-row' + (p.marcado ? '' : ' fora') + (duv.length ? ' ver' : '')} role="row" onClick={(e) => abrirLinha(e, p)}>
                <input type="checkbox" checked={p.marcado} onChange={(e) => mudar(p.n, 'marcado', e.target.checked)} aria-label={'Importar ' + nome} />
                <input className={'imp-dt' + (duv.includes('data') || !p.date ? ' alvo' : '')} value={p.dt} placeholder="dia/mês" title={p.date ? p.date.split('-').reverse().join('/') : undefined} onChange={(e) => digitar(p.n, 'dt', e.target.value)} onBlur={() => pronto(p, 'dt')} aria-label={'Data de ' + nome} />
                <div className="imp-d">
                  <input value={p.d} placeholder="Nome" onChange={(e) => mudar(p.n, 'd', e.target.value)} aria-label="Nome" />
                  {(p.aviso || p.par) && (
                    <small className={p.aviso ? 'imp-aviso' : 'mu'}>
                      {p.par && 'parcela ' + p.par}
                      {p.par && p.aviso && ' · '}
                      {p.aviso}
                    </small>
                  )}
                </div>
                <select value={p.k} onChange={(e) => mudar(p.n, 'k', e.target.value)} aria-label={'Tipo de ' + nome}>
                  {TIPOS_IMP.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
                </select>
                {p.k === 'in' ? <span className="mu">—</span> : p.compra ? <span className="mu">{p.c}</span> : <SelectCategoria vazio="Escolha" value={p.c} onChange={(v) => mudar(p.n, 'c', v)} aria-label={'Categoria de ' + nome} />}
                <input className={'imp-vl' + (duv.includes('valor') || p.v === null ? ' alvo' : '') + (voltou(p) ? ' volta' : '')} inputMode="decimal" placeholder="0,00" value={p.k === 'est' && p.vt ? '− ' + p.vt.replace(/^[−-]\s*/, '') : p.vt} onChange={(e) => digitar(p.n, 'vt', e.target.value.replace(/^[−-]\s*/, ''))} onBlur={() => pronto(p, 'vt')} aria-label={'Valor de ' + nome} />
                {(mostra || p.mao) && (
                  <div className="imp-rec">
                    {p.onde && <Recorte pagina={paginas[p.onde.pag]} ps={p.onde.ps} semData={!p.date} semValor={p.v === null} nome={nome} />}
                    {duv.length > 0 && <Conferir p={p} duv={duv} pagina={p.onde && paginas[p.onde.pag]} noArquivo={noArquivo} />}
                    <span className="imp-lks">
                      {duv.length > 0 && p.date && p.v !== null && <button type="button" className="lnk" onClick={() => trocar(p.n, (q) => ({ ...q, duv: [] }))}>Está certo</button>}
                      <button type="button" className="lnk" onClick={() => naoECompra(p)}>{p.mao ? 'Tirar esta linha' : 'Não é compra'}</button>
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {lida && (
          <div className="imp-ult">
            {fora.length > 0 ? (
              <button type="button" className="lnk" aria-expanded={verFora} onClick={() => setVerFora(!verFora)}>
                Deixei {plural(fora.length, 'linha', 'linhas')} de fora. {verFora ? 'Esconder' : 'Ver quais'}
              </button>
            ) : <span />}
            <button type="button" className="btn sm" onClick={acrescentar}><Icone n="mais" tam={16} /> Acrescentar compra</button>
          </div>
        )}
        {verFora && fora.length > 0 && (
          <ul className="imp-fora">
            {fora.map((l) => (
              <li key={l.n}>
                <p>{l.d}<small className="mu">{[l.v !== null && R(Math.abs(l.v)), l.date && br(l.date), l.motivo].filter(Boolean).join(' · ')}</small></p>
                <button type="button" className="lnk" onClick={() => eCompra(l)}>É compra</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialogo>
  );
}

/** OFX e CSV: quanto vai entrar */
function Resumo({ marcados }) {
  const l = (f) => marcados.filter(f);
  const tot = (x) => R(x.reduce((a, p) => a + (p.v || 0), 0));
  const gastos = l((p) => p.k !== 'in' && p.k !== 'est');
  const entradas = l((p) => p.k === 'in');
  const estornos = l((p) => p.k === 'est');
  return (
    <p>
      Vão entrar <b>{gastos.length}</b> {gastos.length === 1 ? 'gasto' : 'gastos'} ({tot(gastos)})
      {entradas.length > 0 && <> e <b>{entradas.length}</b> {entradas.length === 1 ? 'entrada' : 'entradas'} ({tot(entradas)})</>}
      {estornos.length > 0 && <>, menos <b>{estornos.length}</b> {estornos.length === 1 ? 'estorno' : 'estornos'} ({tot(estornos)})</>}. Confira a categoria; da próxima vez o Coffree lembra.
    </p>
  );
}

function NaoFecha({ dif, emDuvida, fora }) {
  if (emDuvida) return 'A conta não fecha. Comece pelas linhas destacadas.';
  const pista = fora.find((l) => l.v !== null && Math.abs(Math.abs(l.v) - Math.abs(dif)) < 0.011);
  if (dif > 0 && pista) return <>A conta não fecha. Ficou de fora uma linha com esse valor: {pista.d}.</>;
  return dif > 0 ? 'A conta não fecha. Veja se alguma compra ficou de fora.' : 'A conta passou do total. Veja se alguma linha não é compra.';
}

/** O que a pessoa precisa olhar nesta linha */
function Conferir({ p, duv, pagina, noArquivo }) {
  const onde = noArquivo.replace('no', 'No');
  if (duv.includes('data') && !p.date) {
    const ys = p.onde ? p.onde.ps.flatMap((x) => [x.y, x.y + x.h]) : [];
    const h = p.onde ? Math.max(...p.onde.ps.map((x) => x.h)) : 0;
    const cortou = pagina && pagina.img && (pagina.h - Math.max(...ys) < h * 3 || Math.min(...ys) < h * 2);
    return <p><b>Falta a data{p.v === null ? ' e o valor' : ''}.</b> {cortou ? 'Ela ficou cortada ' + noArquivo + '.' : 'Não consegui ler ' + noArquivo + '.'}</p>;
  }
  if (p.v === null) return <p><b>Falta o valor.</b> {onde} está assim.</p>;
  return <p><b>Confira {duv.length > 1 ? 'a data e o valor' : duv[0] === 'data' ? 'a data' : 'o valor'}.</b> {onde} está assim.</p>;
}

/** O pedaço do print (ou da página do PDF) de onde a linha saiu */
function Recorte({ pagina, ps, semData, semValor, nome }) {
  const tela = useRef(null);
  const [falhou, setFalhou] = useState(false);
  // Fica como estava ao abrir: não pula enquanto a pessoa corrige
  const area = useMemo(() => {
    // Numa folha torta, a altura da linha inteira é bem maior que a das letras
    const l = ps.map((p) => ({ x: p.x, w: p.w, y: p.py === undefined ? p.y : p.py, h: p.ph === undefined ? p.h : p.ph }));
    const h = l.map((p) => p.h).sort((a, b) => a - b)[Math.floor(l.length * 0.7)] || 12;
    const x1 = Math.max(0, semData ? 0 : Math.min(...l.map((p) => p.x)) - h);
    const x2 = Math.min(pagina.w, semValor ? pagina.w : Math.max(...l.map((p) => p.x + p.w)) + h);
    const y1 = Math.max(0, Math.min(...l.map((p) => p.y)) - h * 0.6);
    const y2 = Math.min(pagina.h, Math.max(...l.map((p) => p.y + p.h)) + h * (semData ? 2 : 0.6));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1, escala: 15 / h };
  }, []);
  useEffect(() => {
    let vivo = true;
    pagina.desenhar().then((fonte) => {
      if (!vivo || !tela.current) return;
      const k = fonte.width / pagina.w;
      const nitidez = Math.min(k, area.escala * (window.devicePixelRatio || 1));
      tela.current.width = Math.round(area.w * nitidez);
      tela.current.height = Math.round(area.h * nitidez);
      const g = tela.current.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(fonte, area.x * k, area.y * k, area.w * k, area.h * k, 0, 0, tela.current.width, tela.current.height);
    }).catch(() => vivo && setFalhou(true));
    return () => (vivo = false);
  }, []);
  if (falhou) return null;
  return <canvas ref={tela} role="img" aria-label={'Pedaço do arquivo: ' + nome} style={{ width: Math.round(area.w * area.escala), aspectRatio: area.w + '/' + area.h }} />;
}

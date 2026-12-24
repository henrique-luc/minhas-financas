// Janelas da página Assinaturas: criar/editar, trocar responsável do mês,
// pausar/cancelar e mensagem de cobrança.

import { useState } from 'react';
import { S, commit } from '../lib/store.js';
import { CFGK, aPeople, asAtiva, cfgFor, meNorm, nextCharge, proxCobranca, respAuto } from '../lib/calc.js';
import { CASH, MN, R, addM, diaNoMes, ev, lbl, mIdx, mesAtual, mkm, norm, uid, valorCampo } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { Campo, copiarTexto } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

const PRAZOS = [['0', 'Indeterminado'], ['1', '1 mês'], ['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ['24', '24 meses'], ['x', 'Outro prazo…']];

/** Campo com título em negrito e dica embaixo */
function CampoAssin({ titulo, dica, children }) {
  return (
    <label className="fl">
      <b className="ft">{titulo}</b>
      {dica && <span className="hint">{dica}</span>}
      {children}
    </label>
  );
}

/** Escolha de mês e ano em duas listas. value/onChange em "AAAA-MM" (ou ''). */
function EscolherMesAno({ value, onChange }) {
  const [ano, mes] = (value || '-').split('-');
  const [m, setM] = useState(mes || '');
  const [y, setY] = useState(ano || '');
  const y0 = new Date().getFullYear();
  const anos = [];
  for (let i = y0 - 4; i <= y0 + 2; i++) anos.push(String(i));
  if (y && anos.indexOf(y) < 0) {
    anos.push(y);
    anos.sort();
  }
  const mudar = (nm, ny) => {
    setM(nm);
    setY(ny);
    onChange(nm && ny ? ny + '-' + nm : '');
  };
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <select aria-label="Mês" value={m} onChange={(e) => mudar(e.target.value, y)}>
        <option value="">Mês</option>
        {MN.map((nome, i) => {
          const k = String(i + 1).padStart(2, '0');
          return <option key={k} value={k}>{nome}</option>;
        })}
      </select>
      <select aria-label="Ano" value={y} onChange={(e) => mudar(m, e.target.value)}>
        <option value="">Ano</option>
        {anos.map((a) => <option key={a}>{a}</option>)}
      </select>
    </div>
  );
}

/** Criar (sem id) ou editar (com id) uma assinatura */
export function FormAssinatura({ id }) {
  const { ym, fechar, toast } = useUI();
  const original = id ? S.assin.find((x) => x.id === id) : null;
  const a = original || { modo: 'rodizio', eu: true, parts: [], ini: ym, desde: ym };
  const editando = !!original;

  const [nome, setNome] = useState(a.n || '');
  const [valor, setValor] = useState(a.v ? valorCampo(a.v) : '');
  const [cartao, setCartao] = useState(a.cartao || '');
  const [dia, setDia] = useState(a.dia ? String(a.dia) : '');
  const [anual, setAnual] = useState(a.per === 'ano');
  const [mc, setMc] = useState(a.mc || +ym.slice(5)); // mês em que a anual cobra
  const [modo, setModo] = useState(a.modo || 'rodizio');
  const [pessoas, setPessoas] = useState(() => {
    const l = original ? (a.parts || []).slice() : [];
    if (!original || a.eu) l.splice(original ? Math.min(Math.max((a.eupos || 1) - 1, 0), l.length) : 0, 0, 'Eu');
    return l;
  });
  const [novaPessoa, setNovaPessoa] = useState('');
  const [mais, setMais] = useState(!!(a.vagas || a.tempo || a.cini));
  const [vagas, setVagas] = useState(a.vagas ? String(a.vagas) : '');
  const [ini, setIni] = useState(a.ini || ym);
  const [desde, setDesde] = useState(a.desde || ym);
  const [prazo, setPrazo] = useState([0, 1, 3, 6, 12, 24].indexOf(a.tempo || 0) > -1 ? String(a.tempo || 0) : 'x');
  const [outroPrazo, setOutroPrazo] = useState(a.tempo ? String(a.tempo) : '');
  const [contratada, setContratada] = useState(a.cini || '');
  const [aPartir, setAPartir] = useState(ym);

  const rodizio = modo === 'rodizio';

  // Acrescenta um nome à lista (sem repetir). "Eu" (ou o seu nome) vai para o começo.
  const comPessoa = (lista, n) => {
    if (norm(n) === 'eu' || meNorm(n) === 'Eu') return lista.indexOf('Eu') < 0 ? ['Eu'].concat(lista) : lista;
    if (lista.some((x) => x.toLowerCase() === n.toLowerCase())) return lista;
    return lista.concat(n);
  };
  const adicionarPessoa = () => {
    const n = novaPessoa.trim().replace(/,+$/, '');
    if (!n) return;
    setNovaPessoa('');
    setPessoas((l) => comPessoa(l, n));
  };
  const mover = (i, d) =>
    setPessoas((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const n = l.slice();
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const alternarEu = (marcado) =>
    setPessoas((l) => {
      const k = l.indexOf('Eu');
      if (marcado && k < 0) return ['Eu'].concat(l);
      if (!marcado && k > -1) return l.filter((x) => x !== 'Eu');
      return l;
    });

  const escolherCartao = (n) => {
    setCartao(n);
    const c = S.cards.find((x) => x.n === n);
    if (!c || anual) return; // a anual renova no dia dela, e não no vencimento do cartão
    if (c.vc) setDia(String(c.vc));
    else toast('Esse cartão ainda não tem dia de vencimento. Defina em Ajustes.');
  };

  // Prévia: como a divisão fica
  const v = ev(valor);
  const n = pessoas.length;
  const cada = anual ? ' por ano' : ' por mês';
  // Quando a anual cobra, contando com o "Lançar no Mês a partir de"
  const cfg = { per: 'ano', mc, dia: parseInt(dia) || null };
  const aqui = proxCobranca(cfg, desde > mesAtual() ? desde : mesAtual());
  const passou = nextCharge(cfg);
  const prox = passou && passou.dt.slice(0, 7) > aqui ? passou.dt.slice(0, 7) : aqui;
  const quando = !anual ? '' : ' Próxima cobrança: ' + (cfg.dia ? Math.min(cfg.dia, +diaNoMes(prox, 31).slice(8)) + ' de ' : '') + MN[mc - 1].toLowerCase() + ' de ' + prox.slice(0, 4) + '.';
  let previa;
  if (!(v > 0)) previa = 'Informe o valor para ver a prévia.';
  else if (modo === 'sozinho') previa = 'Só você paga ' + R(v) + cada + '.' + quando;
  else if (!n) previa = 'Adicione os participantes para ver como fica.';
  else if (modo === 'igual') previa = 'Dividida igual entre ' + n + (n === 1 ? ' pessoa' : ' pessoas') + ': ' + R(v / n) + ' para cada uma' + (anual ? ', por ano' : '') + '.' + quando;
  else {
    const ano = (m) => +proxCobranca(cfg, m).slice(0, 4);
    const passos = anual ? ano(prox) - ano(ini || ym) : mIdx(ym) - mIdx(ini || ym);
    const vez = pessoas[((passos % n) + n) % n];
    previa =
      'Rodízio entre ' + n + (n === 1 ? ' pessoa' : ' pessoas') + ': cada uma paga ' + R(v) + (n > 1 ? ' a cada ' + n + (anual ? ' anos' : ' meses') : anual ? ' todo ano' : ' todo mês') + '.' +
      (anual ? quando.replace(/\.$/, ', ') + (vez === 'Eu' ? 'a sua vez' : 'a vez de ' + vez) + '.' : ' ' + MN[+ym.split('-')[1] - 1] + ': ' + (vez === 'Eu' ? 'você' : vez) + '.');
  }

  // Lê o formulário. Devolve null (e avisa) se faltar algo.
  const ler = () => {
    if (!nome.trim() || !(v > 0)) {
      toast('Preencha o nome e um valor maior que zero.');
      return null;
    }
    let lista = pessoas;
    const pendente = novaPessoa.trim();
    if (pendente) lista = comPessoa(lista, pendente);
    const d = parseInt(dia);
    const eu = lista.indexOf('Eu') > -1;
    const tempo = prazo === 'x' ? Math.max(0, parseInt(outroPrazo) || 0) : parseInt(prazo) || 0;
    return {
      n: nome.trim(), v, cartao, dia: d >= 1 && d <= 31 ? d : null, per: anual ? 'ano' : undefined, mc: anual ? mc : undefined, vagas: parseInt(vagas) || 0, modo, eu,
      eupos: eu ? lista.indexOf('Eu') + 1 : 1, parts: lista.filter((x) => x !== 'Eu'), ini: ini || ym, desde: desde || ym,
      tempo, cini: tempo > 0 ? contratada : '',
    };
  };

  const criar = () => {
    const r = ler();
    if (!r) return;
    r.id = uid();
    r.resp = {};
    r.ativo = true;
    S.assin.push(r);
    commit();
    fechar();
    toast('Anotado!');
  };

  const salvar = () => {
    const r = ler();
    if (!r) return;
    const A = original;
    const igual = (x, y) => JSON.stringify(x === undefined ? null : x) === JSON.stringify(y === undefined ? null : y);
    const mudou = CFGK.some((k) => !igual(A[k], r[k]));
    if (mudou) {
      if (aPartir) {
        // Guarda a configuração antiga para os meses antes de "aPartir".
        const ultimo = (A.prev || []).reduce((x, p) => (p.ate > x ? p.ate : x), '');
        const ate = mkm(mIdx(aPartir) - 1);
        if (ultimo && ate <= ultimo) {
          toast('Escolha um mês depois de ' + lbl(ultimo) + ', ou deixe vazio para alterar todos os meses.');
          return;
        }
        const foto = {};
        CFGK.forEach((k) => {
          foto[k] = JSON.parse(JSON.stringify(A[k] === undefined ? null : A[k]));
        });
        A.prev = (A.prev || []).concat([{ ate, cfg: foto }]);
      } else {
        A.prev = [];
      }
    }
    Object.keys(r).forEach((k) => {
      A[k] = r[k];
    });
    commit();
    fechar();
    toast('Anotado!');
  };

  const segmento = (valorModo, titulo, desc) => (
    <button type="button" className={'seg' + (modo === valorModo ? ' on' : '')} onClick={() => setModo(valorModo)}>
      <b>{titulo}</b>
      <small>{desc}</small>
    </button>
  );

  return (
    <Dialogo titulo={editando ? 'Editar assinatura' : 'Nova assinatura'} botoes={[[editando ? 'Salvar' : 'Criar', editando ? salvar : criar]]}>
      {editando && (
        <label className="fl note">
          <b className="ft">Valer a partir de</b>
          <span className="hint">
            Mudanças de valor, pagamento, dia, forma de cobrar, divisão e participantes valem a partir deste mês, e os meses anteriores não mudam. Apague a data para valer em todos os meses, inclusive os passados.
          </span>
          <input type="month" value={aPartir} onChange={(e) => setAPartir(e.target.value)} />
        </label>
      )}
      <div className="sg">O básico</div>
      <CampoAssin titulo="Nome da assinatura">
        <input value={nome} onChange={(e) => setNome(e.target.value)} />
      </CampoAssin>
      <div className="fl">
        <b className="ft">Como cobra</b>
        <div className="segc q2" role="group" aria-label="Como cobra">
          <button type="button" className={anual ? '' : 'on'} aria-pressed={!anual} onClick={() => setAnual(false)}>Todo mês</button>
          <button type="button" className={anual ? 'on' : ''} aria-pressed={anual} onClick={() => setAnual(true)}>Uma vez por ano</button>
        </div>
      </div>
      <div className="two">
        <CampoAssin titulo={anual ? 'Valor do ano (R$)' : 'Valor mensal (R$)'}>
          <input inputMode="text" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
          {anual && v > 0 && <small className="mu">Dá {R(v / 12)} por mês.</small>}
        </CampoAssin>
        <label className="fl">
          <b className="ft">Pagamento</b>
          <select value={cartao} onChange={(e) => escolherCartao(e.target.value)}>
            <option value="">(definir depois)</option>
            {CASH.map((x) => <option key={x}>{x}</option>)}
            {S.cards.filter((c) => !c.arq || c.n === cartao).map((c) => <option key={c.n}>{c.n}</option>)}
          </select>
        </label>
      </div>
      {anual ? (
        <div className="two">
          <CampoAssin titulo="Dia da cobrança">
            <input inputMode="numeric" placeholder="1 a 31" value={dia} onChange={(e) => setDia(e.target.value)} />
          </CampoAssin>
          <CampoAssin titulo="Mês">
            <select value={mc} onChange={(e) => setMc(+e.target.value)}>
              {MN.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}
            </select>
          </CampoAssin>
        </div>
      ) : (
        <CampoAssin titulo="Dia da cobrança" dica={CASH.includes(cartao) ? 'O dia em que você paga.' : 'Preenchido com o vencimento do cartão; você pode mudar.'}>
          <input inputMode="numeric" placeholder="1 a 31" value={dia} onChange={(e) => setDia(e.target.value)} />
        </CampoAssin>
      )}

      <div className="sg">Como divide</div>
      <div className="segs">
        {segmento('rodizio', 'Rodízio', anual ? 'Uma pessoa por ano paga tudo' : 'Uma pessoa por mês paga tudo')}
        {segmento('igual', 'Dividir igual', 'Todos pagam a mesma parte')}
        {segmento('sozinho', 'Só eu pago', 'Sem divisão')}
      </div>
      {modo !== 'sozinho' && (
        <div>
          <label className="fl">
            <b className="ft">Participantes</b>
            <span className="hint">
              {rodizio ? 'Digite um nome e aperte Enter. A ordem das etiquetas é a ordem de quem paga.' : 'Digite um nome e aperte Enter. Todos pagam a mesma parte.'}
            </span>
            <span style={{ display: 'flex', gap: 8 }}>
              <input
                placeholder="Digite um nome e aperte Enter"
                style={{ flex: 1 }}
                value={novaPessoa}
                onChange={(e) => setNovaPessoa(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    adicionarPessoa();
                  }
                }}
              />
              <button type="button" className="btn sm" onClick={adicionarPessoa}>Adicionar</button>
            </span>
          </label>
          <div className="chips">
            {pessoas.length ? (
              pessoas.map((p, i) => (
                <span key={p} className="chip pc">
                  {rodizio && <span className="od">{i + 1}</span>}
                  <span>{p}</span>
                  {rodizio && i > 0 && <button type="button" className="x" aria-label="Mover para trás" onClick={() => mover(i, -1)}>◀</button>}
                  {rodizio && i < pessoas.length - 1 && <button type="button" className="x" aria-label="Mover para frente" onClick={() => mover(i, 1)}>▶</button>}
                  <button type="button" className="x" aria-label="Remover" onClick={() => setPessoas((l) => l.filter((_, j) => j !== i))}><Icone n="fechar" tam={16} /></button>
                </span>
              ))
            ) : (
              <span className="mu">Nenhum participante ainda.</span>
            )}
          </div>
          <label className="ck">
            <input type="checkbox" className="chk" checked={pessoas.indexOf('Eu') > -1} onChange={(e) => alternarEu(e.target.checked)} /> <span>Eu também uso esta assinatura</span>
          </label>
        </div>
      )}

      <button type="button" className="btn sm" onClick={() => setMais((m) => !m)} style={{ margin: '6px 0' }}>Mais detalhes ▾</button>
      {mais && (
        <div>
          <CampoAssin titulo="Vagas no plano" dica="opcional">
            <input inputMode="numeric" value={vagas} onChange={(e) => setVagas(e.target.value)} />
          </CampoAssin>
          {rodizio && (
            <CampoAssin titulo="Rodízio começou em" dica="Mês em que o primeiro da fila pagou. Define a vez de cada mês.">
              <input type="month" value={ini} onChange={(e) => setIni(e.target.value)} />
            </CampoAssin>
          )}
          <CampoAssin titulo="Lançar no Mês a partir de" dica="A partir de qual mês a cobrança entra nos seus gastos.">
            <input type="month" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </CampoAssin>
          <CampoAssin titulo="Tempo contratado" dica='Escolha "Indeterminado" se você cancela quando quiser.'>
            <select value={prazo} onChange={(e) => setPrazo(e.target.value)}>
              {PRAZOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </CampoAssin>
          {prazo === 'x' && (
            <CampoAssin titulo="Quantos meses?">
              <input inputMode="numeric" value={outroPrazo} onChange={(e) => setOutroPrazo(e.target.value)} />
            </CampoAssin>
          )}
          {prazo !== '0' && (
            <label className="fl">
              <b className="ft">Contratada em</b>
              <span className="hint">opcional</span>
              <EscolherMesAno value={contratada} onChange={setContratada} />
            </label>
          )}
        </div>
      )}
      <div className="prev">{previa}</div>
    </Dialogo>
  );
}

export function EscolherResponsavel({ id, mes }) {
  const { fechar } = useUI();
  const A = S.assin.find((x) => x.id === id);
  const atual = A && A.resp && A.resp[mes] ? meNorm(A.resp[mes]) : '';
  const [escolha, setEscolha] = useState(atual);
  if (!A) return null;
  const ppl = aPeople(cfgFor(A, mes));
  const salvar = () => {
    A.resp = A.resp || {};
    if (escolha) A.resp[mes] = escolha;
    else delete A.resp[mes];
    commit();
    fechar();
  };
  return (
    <Dialogo titulo={'Responsável de ' + lbl(mes)} botoes={[['Salvar', salvar]]}>
      <label className="fl">
        Quem paga em {lbl(mes)}
        <select value={escolha} onChange={(e) => setEscolha(e.target.value)}>
          <option value="">Automático ({respAuto(A, mes)})</option>
          {ppl.map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
    </Dialogo>
  );
}

export function PausarAssinatura({ id }) {
  const { ym, fechar, toast } = useUI();
  const A = S.assin.find((x) => x.id === id);
  const [fim, setFim] = useState(A ? A.fim || addM(ym, 1) : '');
  if (!A) return null;
  const botoes = [
    [
      A.fim ? 'Salvar' : 'Encerrar',
      () => {
        if (!fim) {
          toast('Escolha o mês.');
          return;
        }
        A.fim = fim;
        commit();
        fechar();
      },
    ],
  ];
  if (A.fim) {
    botoes.push([
      'Retomar',
      () => {
        delete A.fim;
        commit();
        fechar();
      },
    ]);
  }
  return (
    <Dialogo titulo={A.fim ? 'Assinatura encerrada' : 'Pausar ou cancelar'} semEnter botoes={botoes}>
      <p className="mu">A partir do mês escolhido a assinatura deixa de ser lançada no Mês. Os meses anteriores continuam como estão.</p>
      <Campo rotulo="Deixa de ser lançada a partir de" type="month" value={fim} onChange={(e) => setFim(e.target.value)} />
    </Dialogo>
  );
}

/** Meses que já passaram em que a assinatura entrou nos gastos. */
function mesesPassados(A) {
  const l = [];
  if (!A.desde) return l;
  const atual = mesAtual();
  for (let m = A.desde; m < atual && l.length < 600; m = addM(m, 1)) if (asAtiva(A, m)) l.push(m);
  return l;
}

/** Excluir apaga a assinatura de todos os meses; se ela já entrou em meses passados, oferece Encerrar. */
export function ExcluirAssinatura({ id }) {
  const { abrir, fechar, toast } = useUI();
  const A = S.assin.find((x) => x.id === id);
  if (!A) return null;
  const passados = mesesPassados(A);
  const excluir = () => {
    S.assin = S.assin.filter((x) => x.id !== A.id);
    commit();
    fechar();
    toast('Assinatura excluída.');
  };
  if (!passados.length) {
    return (
      <Dialogo titulo="Excluir assinatura" apaga botoes={[['Excluir', excluir]]}>
        <p>Excluir <b>{A.n}</b>? Ela ainda não entrou em nenhum mês que já passou.</p>
      </Dialogo>
    );
  }
  const n = passados.length;
  const periodo = n === 1 ? 'em ' + lbl(passados[0]) : 'de ' + lbl(passados[0]) + ' a ' + lbl(passados[n - 1]);
  return (
    <Dialogo
      titulo="Excluir assinatura"
      apaga
      botoes={[
        ['Encerrar', () => abrir(<PausarAssinatura id={A.id} />)],
        ['Excluir tudo', excluir],
      ]}
    >
      <p>
        <b>{A.n}</b> já entrou em {n === 1 ? '1 mês' : n + ' meses'} ({periodo}). Se você excluir, ela some também desses
        meses, e o que sobrou em cada um muda.
      </p>
      <p className="mu">Se você só parou de pagar, use <b>Encerrar</b>: os meses que já passaram continuam como estão.</p>
    </Dialogo>
  );
}

export function MensagemCobranca({ texto }) {
  const { toast } = useUI();
  const [t, setT] = useState(texto || '');
  const copiar = async () => {
    toast((await copiarTexto(t)) ? 'Mensagem copiada.' : 'Selecione o texto e copie.');
  };
  return (
    <Dialogo titulo="Mensagem de cobrança" botoes={[['Copiar', copiar]]}>
      <p className="mu">
        Você pode editar o texto antes de copiar.
        {S.me && S.me.pix ? '' : ' Cadastre sua chave Pix em Ajustes para ela entrar na mensagem.'}
      </p>
      <textarea rows={5} aria-label="Mensagem" value={t} onChange={(e) => setT(e.target.value)} />
    </Dialogo>
  );
}

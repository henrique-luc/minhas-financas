// Marcar de uma vez as contas que se repetem todo mês (aluguel, luz, internet…). Não lança nada:
// elas viram gastos previstos (src/lib/gastosFixos.js), que a pessoa confirma quando paga.

import { useState } from 'react';
import { TECLADO_VALOR } from '../config.js';
import { S, commit } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { contaRepete, criarContas } from '../lib/gastosFixos.js';
import { addM, ev, mesAtual, nomeMes, norm, resolverConta } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import Icone from '../ui/Icone.jsx';
import { lerDia } from './Cartoes.jsx';

// [nome, categoria]
const COMUNS = [['Aluguel', 'Moradia'], ['Luz', 'Luz'], ['Internet', 'Internet'], ['Água', 'Água'], ['Telefone', 'Telefone']];

/** A categoria com esse nome, se a pessoa ainda tem (ou uma igual ao nome da conta) */
const categoria = (...nomes) => S.cats.find((c) => nomes.some((n) => n && norm(c) === norm(n))) || '';

export function ContasQueSeRepetem() {
  const { fechar, toast } = useUI();
  const atual = mesAtual();
  const pays = formasPagamento();
  const pay = pays.includes('Pix') ? 'Pix' : pays[0] || '';
  const [l, setL] = useState(() => COMUNS.filter(([d]) => !contaRepete(d)).map(([d, c]) => ({ d, c, sim: false, v: '', dia: '', pay })));
  const [ini, setIni] = useState(atual);
  const mudar = (i, x) => setL((a) => a.map((q, k) => (k === i ? { ...q, ...x } : q)));
  const marcadas = l.filter((q) => q.sim);

  const salvar = () => {
    if (!marcadas.length) return toast('Marque pelo menos uma conta.');
    const nomes = new Set();
    for (const q of marcadas) {
      const d = q.d.trim();
      if (!d) return toast('Digite o nome da conta.');
      if (nomes.has(norm(d)) || contaRepete(d)) return toast(d + ' já está nas contas que se repetem.');
      nomes.add(norm(d));
      if (!(ev(q.v) > 0)) return toast('Digite o valor de ' + d + '. Pode ser aproximado.');
      if (!lerDia(q.dia)) return toast('Digite o dia em que ' + d + ' vence, de 1 a 31.');
    }
    criarContas(marcadas.map((q) => ({ d: q.d.trim(), v: ev(q.v), dia: lerDia(q.dia), c: categoria(q.c, q.d), pay: q.pay })), ini);
    commit();
    fechar();
    toast(marcadas.length === 1 ? marcadas[0].d.trim() + ' vai aparecer como previsto todo mês.' : marcadas.length + ' contas vão aparecer como previstas todo mês.');
  };

  const n = marcadas.length;
  return (
    <Dialogo titulo="Contas que se repetem" botoes={[[n ? 'Salvar ' + n + (n === 1 ? ' conta' : ' contas') : 'Salvar', salvar]]}>
      <div className="ctq">
        {n > 0 && <div className="ctq-l ctq-cab" aria-hidden="true"><span /><span>Conta</span><span>Valor</span><span>Dia</span><span>Pago com</span></div>}
        {l.map((q, i) => {
          const nome = q.d || 'outra conta';
          return (
            <div key={i} className={'ctq-l' + (q.sim ? ' sim' : '')}>
              {q.outra ? (
                <>
                  <button type="button" className="x" aria-label={'Tirar ' + nome} title="Tirar" onClick={() => setL((a) => a.filter((_, k) => k !== i))}><Icone n="fechar" tam={16} /></button>
                  <input autoFocus aria-label="Nome da conta" placeholder="Ex.: academia" value={q.d} onChange={(e) => mudar(i, { d: e.target.value })} />
                </>
              ) : (
                <label className="ctq-n"><input type="checkbox" className="chk" checked={q.sim} onChange={(e) => mudar(i, { sim: e.target.checked })} /><b>{q.d}</b></label>
              )}
              {q.sim && (
                <>
                  <input inputMode={TECLADO_VALOR} aria-label={'Valor de ' + nome} placeholder="R$ 0,00" value={q.v} onChange={(e) => mudar(i, { v: e.target.value })} onBlur={(e) => mudar(i, { v: resolverConta(e.target.value) })} />
                  <input inputMode="numeric" aria-label={'Dia em que ' + nome + ' vence'} placeholder="Dia" maxLength={2} value={q.dia} onChange={(e) => mudar(i, { dia: e.target.value })} />
                  <select aria-label={'Pagamento de ' + nome} value={q.pay} onChange={(e) => mudar(i, { pay: e.target.value })}>
                    {pays.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </>
              )}
            </div>
          );
        })}
        <button type="button" className="btn sm" onClick={() => setL((a) => a.concat({ d: '', c: '', sim: true, outra: 1, v: '', dia: '', pay }))}><Icone n="mais" tam={16} /> Outra conta</button>
        <div className="ctq-ini">
          <span className="mu" id="ctq-ini">Começar em</span>
          <div className="segc q2" role="group" aria-labelledby="ctq-ini">
            {[atual, addM(atual, 1)].map((m) => <button key={m} type="button" className={ini === m ? 'on' : ''} aria-pressed={ini === m} onClick={() => setIni(m)}>{nomeMes(m)}</button>)}
          </div>
        </div>
        <p className="mu">Se o valor muda, como o da luz, ponha um aproximado. Netflix e Spotify vão em Assinaturas.</p>
      </div>
    </Dialogo>
  );
}

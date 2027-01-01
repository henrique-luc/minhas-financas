// Página "Ajustes": você, cartões, pessoas, categorias, aparência, seus dados e versão.

import { useEffect, useState } from 'react';
import { version as VERSAO } from '../../package.json';
import { S, commit, save, substituirDados, useDados } from '../lib/store.js';
import { R, az, lbl, letraSobre, mesAtual } from '../lib/util.js';
import { recargaEm, saldoDoVale } from '../lib/vales.js';
import {
  adicionarPessoa, anosComDados, baixarArquivo, corPessoa, marcarDiferentes, parecidas, pessoas, planilha, quandoPaga,
  renomearCartao, renomearPessoa, trocarCategoria, usoCartoes, usoCategorias,
} from '../lib/ajustes.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { definirIcone, iconeDe } from '../lib/categorias.js';
import { explicarDeNovo, reverPassos } from '../lib/tutorial.js';
import { copiarTexto } from '../ui/comuns.jsx';
import { EscolherIcone } from '../ui/EscolherIcone.jsx';
import { IconeCategoria } from '../ui/IconeCategoria.jsx';
import { CobrarPessoa } from '../dialogos/Cobrar.jsx';
import { EditarVale, NovoCartao, Paleta } from '../dialogos/Cartoes.jsx';
import { CorrigirVale } from '../dialogos/Vale.jsx';
import Icone from '../ui/Icone.jsx';
import { TodasNovidades } from '../ui/Novidades.jsx';
import { useFalhaCopia } from '../ui/AvisoCopia.jsx';
import { useSegundaCopia } from '../lib/segundaCopia.js';

// Ponte com o programa instalado (preload.js). No navegador (npm run dev) não existe.
const app = typeof window !== 'undefined' && window.coffree && window.coffree.infoApp ? window.coffree : null;

const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

export default function Ajustes() {
  useDados();
  return (
    <div className="mes-grade aj">
      <div className="col-principal">
        <Voce />
        <Cartoes />
        <Pessoas />
        <Categorias />
      </div>
      <div className="col-lado">
        <div className="col-rola">
          <div className="lado-fim">
            <Aparencia />
            <SaldoBanco />
            <Lembrete />
            <SeusDados />
            <Ajuda />
            <Sobre />
          </div>
        </div>
      </div>
    </div>
  );
}

function Cabeca({ titulo, sub, children }) {
  return (
    <div className="sec-top">
      <div>
        <h2>{titulo}</h2>
        {sub && <small className="mu">{sub}</small>}
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Você
// ---------------------------------------------------------------------------

function Voce() {
  const me = S.me || {};
  const salvar = (k) => (e) => {
    S.me = S.me || {};
    S.me[k] = e.target.value.trim();
    commit();
  };
  return (
    <section className="sec">
      <Cabeca titulo="Você" sub="aparece nas cobranças e nas divisões" />
      <div className="aj-2">
        <label className="fl">
          Seu nome
          <input defaultValue={me.nome || ''} key={'n' + (me.nome || '')} onBlur={salvar('nome')} placeholder="Como te chamam" />
          <small>Nas assinaturas, quem tem esse nome é você.</small>
        </label>
        <label className="fl">
          Sua chave Pix
          <input defaultValue={me.pix || ''} key={'p' + (me.pix || '')} onBlur={salvar('pix')} placeholder="CPF, e-mail, telefone ou chave aleatória" />
          <small>Entra no fim da mensagem de cobrança.</small>
        </label>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cartões
// ---------------------------------------------------------------------------

/** O cartão em miniatura, na cor dele */
const Plastico = ({ cor }) => <span className="aj-tile" style={{ background: cor }} aria-hidden="true"><i /></span>;

function Cartoes() {
  const { abrir, ask, toast } = useUI();
  const [editando, setEditando] = useState('');
  const uso = usoCartoes();
  const vales = S.vales || [];
  const ativos = S.cards.filter((c) => !c.arq);
  const valesAtivos = vales.filter((v) => !v.arq);
  const arquivados = S.cards.concat(vales).filter((c) => c.arq);
  const mudarDia = (cartao, campo, valor) => {
    const n = parseInt(valor);
    cartao[campo] = n >= 1 && n <= 31 ? n : null;
    commit();
  };
  const arquivar = (c) => {
    const u = uso[c.n];
    ask(
      'Arquivar o ' + c.n + '? Ele sai das opções de pagamento' + (u ? ', mas os ' + plural(u.n, 'lançamento', 'lançamentos') + ' dele continuam com a cor.' : '.'),
      () => {
        c.arq = 1;
        if (S.defCard === c.n) S.defCard = (S.cards.find((x) => !x.arq) || {}).n || '';
        setEditando('');
        commit();
      }
    );
  };
  // Sem lançamentos, gasto que se repete nem assinatura nele
  const semUso = (c) => !uso[c.n] && !(S.gasFixos || []).some((g) => g.pay === c.n) && !(S.assin || []).some((a) => a.cartao === c.n);
  const remover = (c) =>
    ask('Remover o ' + c.n + '? Ele não tem lançamentos.', () => {
      S.cards = S.cards.filter((x) => x !== c);
      if (S.vales) S.vales = S.vales.filter((x) => x !== c);
      commit();
    });

  return (
    <section className="sec">
      <Cabeca titulo="Cartões" sub="a cor marca os gastos de cada cartão no app">
        <button className="btn" onClick={() => abrir(<NovoCartao />)}>
          <Icone n="mais" /> Novo cartão
        </button>
      </Cabeca>

      {!ativos.length && !valesAtivos.length && <p className="mu">Nenhum cartão ainda. Adicione os seus para separar as faturas no Mês.</p>}

      {ativos.map((c) => {
        const aberto = editando === c.n;
        return (
          <div key={c.n} className="aj-cartao">
            <Plastico cor={c.c} />
            <div className="aj-cartao-info">
              {aberto ? (
                <input
                  className="aj-nome"
                  aria-label="Nome do cartão"
                  defaultValue={c.n}
                  onBlur={(e) => {
                    const n = e.target.value.trim();
                    if (n && n !== c.n) {
                      if (renomearCartao(c.n, n)) {
                        setEditando(n);
                        commit();
                      } else toast('Já existe um cartão ou pagamento com esse nome.');
                    }
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
                />
              ) : (
                <>
                  <b>{c.n}{S.defCard === c.n && <span className="bd aj-padrao">padrão</span>}</b>
                  <small className="mu">{quandoPaga(c)}</small>
                </>
              )}
            </div>
            <div className="aj-dias">
              <label>
                Fecha dia
                <input type="number" min="1" max="31" inputMode="numeric" defaultValue={c.cl || ''} onBlur={(e) => mudarDia(c, 'cl', e.target.value)} />
              </label>
              <label>
                Vence dia
                <input type="number" min="1" max="31" inputMode="numeric" defaultValue={c.vc || ''} onBlur={(e) => mudarDia(c, 'vc', e.target.value)} />
              </label>
            </div>
            <div className="ac">
              <button className={'x' + (aberto ? ' on' : '')} title={aberto ? 'Pronto' : 'Editar nome e cor'} aria-label={aberto ? 'Pronto' : 'Editar ' + c.n} onClick={() => setEditando(aberto ? '' : c.n)}>
                <Icone n={aberto ? 'ok' : 'editar'} />
              </button>
              <button className="x" title="Arquivar" aria-label={'Arquivar ' + c.n} onClick={() => arquivar(c)}>
                <Icone n="arquivar" />
              </button>
            </div>
            {aberto && (
              <Paleta
                cor={c.c}
                mudar={(cor) => {
                  c.c = cor;
                  commit();
                }}
              />
            )}
          </div>
        );
      })}

      {valesAtivos.map((v) => {
        const r = recargaEm(v, mesAtual());
        return (
          <div key={v.id} className="aj-cartao">
            <Plastico cor={v.c} />
            <div className="aj-cartao-info">
              <b>{v.n}</b>
              <small className="mu">{r.v > 0 ? 'Entram ' + R(r.v) + ' todo dia ' + r.dia : 'Não entra valor novo'}</small>
            </div>
            <div className="aj-dias">Hoje tem <b>{R(saldoDoVale(v))}</b></div>
            <div className="ac">
              <button className="x" title="Editar vale" aria-label={'Editar ' + v.n} onClick={() => abrir(<EditarVale id={v.id} />)}>
                <Icone n="editar" />
              </button>
              <button className="x" title="Arquivar" aria-label={'Arquivar ' + v.n} onClick={() => arquivar(v)}>
                <Icone n="arquivar" />
              </button>
            </div>
          </div>
        );
      })}

      {(ativos.length > 1 || (ativos.length === 1 && S.defCard !== ativos[0].n)) && (
        <label className="aj-pad">
          <span><b>Cartão padrão</b><small className="mu">Já vem escolhido quando você anota um gasto.</small></span>
          <select
            value={ativos.some((c) => c.n === S.defCard) ? S.defCard : ''}
            onChange={(e) => {
              S.defCard = e.target.value;
              commit();
            }}
          >
            {!ativos.some((c) => c.n === S.defCard) && <option value="" disabled>Escolha</option>}
            {ativos.map((c) => <option key={c.n}>{c.n}</option>)}
          </select>
        </label>
      )}

      {arquivados.length > 0 && (
        <div className="aj-arq">
          <small className="lb">Arquivados</small>
          {arquivados.map((c) => {
            const u = uso[c.n];
            return (
              <div key={c.n} className="aj-arq-l">
                <span className="aj-mini" style={{ background: c.c }} />
                <span>
                  <b>{c.n}</b>
                  <small className="mu">{u ? plural(u.n, 'lançamento', 'lançamentos') + ' até ' + lbl(u.ultimo) + ' mantêm a cor' : 'sem lançamentos'}</small>
                </span>
                <span className="ac">
                  <button
                    className="btn sm"
                    onClick={() => {
                      delete c.arq;
                      commit();
                      // Enquanto estava arquivado, o vale pode ter sido usado sem anotar
                      if (vales.includes(c)) abrir(<CorrigirVale id={c.id} soAcertar />);
                    }}
                  >
                    Reativar
                  </button>
                  {semUso(c) && (
                    <button className="x" aria-label={'Remover ' + c.n} title="Remover" onClick={() => remover(c)}>
                      <Icone n="excluir" />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className="mu aj-nota">Compra feita no dia em que a fatura fecha já vai para a próxima. Arquivar tira o cartão das opções de pagamento, mas o histórico continua com a cor dele. Pix, Débito, Boleto e Dinheiro já existem e não contam como cartão.</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pessoas
// ---------------------------------------------------------------------------

function infoPessoa(p) {
  const l = [];
  if (p.assin) l.push(plural(p.assin, 'assinatura', 'assinaturas'));
  if (p.div) l.push(plural(p.div, 'dividido', 'divididos'));
  if (p.dividas) l.push(plural(p.dividas, 'dívida', 'dívidas'));
  if (p.desde) l.push(!p.assin && p.desde === p.ultimo ? lbl(p.desde) : 'desde ' + lbl(p.desde));
  return l.join(' · ') || 'cadastrada aqui, ainda sem divisões';
}

function Pessoas() {
  const { abrir, toast } = useUI();
  const [nova, setNova] = useState(null);
  const lista = pessoas();
  const dup = parecidas(lista)[0];

  const adicionar = () => {
    const n = (nova || '').trim();
    if (!n) return;
    if (lista.some((p) => p.n.toLowerCase() === n.toLowerCase())) {
      toast(n + ' já está na lista.');
      return;
    }
    adicionarPessoa(n);
    setNova(null);
    commit();
  };

  return (
    <section className="sec">
      <Cabeca titulo="Pessoas" sub="quem divide gastos e assinaturas com você, ou te emprestou">
        {nova === null && (
          <button className="btn" onClick={() => setNova('')}>
            <Icone n="mais" /> Nova pessoa
          </button>
        )}
      </Cabeca>

      {nova !== null && (
        <div className="aj-linha" style={{ marginBottom: 10 }}>
          <input autoFocus aria-label="Nome da pessoa" placeholder="Nome" value={nova} onChange={(e) => setNova(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionar()} />
          <button className="btn pri" onClick={adicionar}>Adicionar</button>
          <button className="btn" onClick={() => setNova(null)}>Cancelar</button>
        </div>
      )}

      {dup && (
        <div className="aj-dup" role="status">
          <span>
            <b>“{dup.de}” e “{dup.para}” parecem a mesma pessoa.</b>
            <small className="mu">
              Juntando, tudo o que está em “{dup.de}” passa para “{dup.para}”
              {dup.pd.div || dup.pd.assin ? ': ' + [dup.pd.div && plural(dup.pd.div, 'dividido', 'divididos'), dup.pd.assin && plural(dup.pd.assin, 'assinatura', 'assinaturas')].filter(Boolean).join(' e ') : ''}
              {dup.pd.deve ? ', ' + R(dup.pd.deve) + ' a receber' : ''}.
            </small>
          </span>
          <span className="ac">
            <button
              className="btn sm"
              onClick={() => {
                renomearPessoa(dup.de, dup.para);
                commit();
                toast('Pronto: agora é tudo “' + dup.para + '”.');
              }}
            >
              Juntar
            </button>
            <button
              className="btn sm"
              onClick={() => {
                marcarDiferentes(dup.de, dup.para);
                commit();
              }}
            >
              São diferentes
            </button>
          </span>
        </div>
      )}

      {!lista.length && <p className="mu">Ninguém ainda. Quando você dividir um gasto ou uma assinatura, a pessoa aparece aqui.</p>}

      {lista.map((p) => (
        <div key={p.n} className="aj-pes">
          <span className="aj-av" style={{ background: corPessoa(p.n), color: letraSobre(corPessoa(p.n)) }} aria-hidden="true">{p.n.slice(0, 1).toUpperCase()}</span>
          <span className="aj-pes-n">
            <b>{p.n}</b>
            <small className="mu">{infoPessoa(p)}</small>
          </span>
          <span className={'v' + (p.deve || p.voceDeve ? '' : ' mu aj-nada')}>
            {p.deve ? 'deve ' + R(p.deve) : p.voceDeve ? '' : 'nada pendente'}
            {p.voceDeve > 0.004 && <small className="aj-vd">você deve {R(p.voceDeve)}</small>}
          </span>
          <span className="ac">
            {p.deve > 0.004 && <button className="btn sm" onClick={() => abrir(<CobrarPessoa w={p.n} />)}>Cobrar</button>}
            <button className="x" title="Renomear" aria-label={'Renomear ' + p.n} onClick={() => abrir(<RenomearPessoa nome={p.n} />)}>
              <Icone n="editar" />
            </button>
            {lista.length > 1 && (
              <button className="x" title="Juntar com outra pessoa" aria-label={'Juntar ' + p.n + ' com outra pessoa'} onClick={() => abrir(<JuntarPessoa nome={p.n} />)}>
                <Icone n="juntar" />
              </button>
            )}
          </span>
        </div>
      ))}
      <p className="mu aj-nota">Renomear muda o nome em todos os gastos, assinaturas e cobranças. Ao dividir algo, o app sugere estes nomes para não criar a mesma pessoa duas vezes.</p>
    </section>
  );
}

function RenomearPessoa({ nome }) {
  const { fechar, toast } = useUI();
  const [n, setN] = useState(nome);
  const outro = pessoas().find((p) => p.n !== nome && p.n.toLowerCase() === n.trim().toLowerCase());
  const salvar = () => {
    const novo = n.trim();
    if (!novo || novo === nome) {
      fechar();
      return;
    }
    renomearPessoa(nome, outro ? outro.n : novo);
    commit();
    fechar();
    toast(outro ? nome + ' e ' + outro.n + ' agora são uma pessoa só.' : 'Agora é “' + novo + '” em todo o app.');
  };
  return (
    <Dialogo titulo={'Renomear ' + nome} botoes={[[outro ? 'Juntar' : 'Renomear', salvar]]}>
      <label className="fl">
        Novo nome
        <input autoFocus value={n} onChange={(e) => setN(e.target.value)} />
      </label>
      <p className="mu">
        {outro
          ? 'Já existe “' + outro.n + '”. As duas viram uma pessoa só, com tudo o que cada uma tem.'
          : 'Muda em todos os gastos divididos, assinaturas e cobranças.'}
      </p>
    </Dialogo>
  );
}

function JuntarPessoa({ nome }) {
  const { fechar, toast } = useUI();
  const outras = pessoas().filter((p) => p.n !== nome);
  const [alvo, setAlvo] = useState(outras[0] ? outras[0].n : '');
  const juntar = () => {
    if (!alvo) return;
    renomearPessoa(nome, alvo);
    commit();
    fechar();
    toast('Pronto: tudo o que era de “' + nome + '” agora é de “' + alvo + '”.');
  };
  return (
    <Dialogo titulo={'Juntar ' + nome + ' com outra pessoa'} semEnter botoes={[['Juntar', juntar]]}>
      <label className="fl">
        Fica tudo com
        <select value={alvo} onChange={(e) => setAlvo(e.target.value)}>
          {outras.map((p) => <option key={p.n}>{p.n}</option>)}
        </select>
      </label>
      <p className="mu">
        Os gastos divididos, assinaturas e cobranças de “{nome}” passam para “{alvo}”. Um repasse só continua marcado como recebido se estava
        recebido nos dois nomes.
      </p>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

// As assinaturas entram sempre como "Assinaturas", então essa não muda.
const FIXA = 'Assinaturas';

function Categorias() {
  const { abrir, ask } = useUI();
  const [nova, setNova] = useState('');
  const uso = usoCategorias();
  const lista = S.cats.slice().sort((a, b) => (uso[b] || 0) - (uso[a] || 0) || az(a, b));
  const adicionar = () => {
    const n = nova.trim();
    if (n && S.cats.indexOf(n) < 0) {
      S.cats.push(n);
      S.cats.sort(az);
      setNova('');
      commit();
    }
  };
  const remover = (c) => {
    if (uso[c]) abrir(<RemoverCategoria nome={c} />);
    else
      ask('Remover a categoria ' + c + '?', () => {
        S.cats = S.cats.filter((x) => x !== c);
        if (S.lim) delete S.lim[c];
        if (S.icones) delete S.icones[c];
        commit();
      });
  };
  return (
    <section className="sec">
      <Cabeca titulo="Categorias" sub={plural(S.cats.length, 'categoria', 'categorias') + ' · da mais usada para a menos usada'}>
        <div className="aj-linha">
          <input aria-label="Nova categoria" placeholder="Nova categoria" value={nova} onChange={(e) => setNova(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionar()} />
          <button className="btn" onClick={adicionar}>Adicionar</button>
        </div>
      </Cabeca>
      <div className="aj-cats">
        {lista.map((c) => (
          <div key={c} className={'aj-cat' + (uso[c] ? '' : ' sem')}>
            <IconeCategoria c={c} />
            <span>
              <b title={c}>{c}</b>
              <small className="mu">{uso[c] ? plural(uso[c], 'lançamento', 'lançamentos') : 'sem uso'}</small>
            </span>
            {c === FIXA ? (
              <small className="mu" title="As assinaturas entram sempre nesta categoria">fixa</small>
            ) : (
              <span className="ac">
                <button className="x" title="Editar" aria-label={'Editar ' + c} onClick={() => abrir(<EditarCategoria nome={c} />)}>
                  <Icone n="editar" />
                </button>
                <button className="x" title="Remover" aria-label={'Remover ' + c} onClick={() => remover(c)}>
                  <Icone n="excluir" />
                </button>
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="mu aj-nota">Ao criar uma categoria, o app escolhe o ícone pelo nome. No lápis dá para trocar os dois. Para remover uma categoria em uso, o app pede outra para colocar no lugar.</p>
    </section>
  );
}

/** Nome e ícone. Escrever o nome de outra categoria junta as duas (e vale o ícone da outra). */
function EditarCategoria({ nome }) {
  const { fechar, toast } = useUI();
  const n = usoCategorias()[nome] || 0;
  const [v, setV] = useState(nome);
  const [icone, setIcone] = useState(() => iconeDe(nome));
  const para = v.trim();
  const existe = para !== nome && S.cats.includes(para);
  const salvar = () => {
    if (!para) return toast('Escreva o nome da categoria.');
    const trocou = para !== nome;
    const trocouIcone = icone !== iconeDe(nome);
    if (trocou) {
      trocarCategoria(nome, para);
      S.cats.sort(az);
    }
    if (!existe) definirIcone(para, icone);
    commit();
    fechar();
    if (existe) toast(plural(n, 'lançamento passou', 'lançamentos passaram') + ' para ' + para + '.');
    else if (trocou) toast('Agora é “' + para + '” em todo o app.');
    else if (trocouIcone) toast('Ícone de ' + nome + ' trocado.');
  };
  return (
    <Dialogo titulo={'Editar ' + nome} botoes={[[existe ? 'Juntar' : 'Salvar', salvar]]}>
      <label className="fl">
        Nome
        <input autoFocus value={v} onChange={(e) => setV(e.target.value)} />
      </label>
      {!existe && <EscolherIcone valor={icone} onChange={setIcone} />}
      <p className="mu">{existe ? 'Já existe “' + para + '”: as duas viram uma só, com o ícone dela.' : n ? 'O nome novo vale em ' + plural(n, 'lançamento', 'lançamentos') + '.' : 'Nenhum lançamento usa esta categoria ainda.'}</p>
    </Dialogo>
  );
}

function RemoverCategoria({ nome }) {
  const { fechar, toast } = useUI();
  const n = usoCategorias()[nome] || 0;
  const outras = S.cats.filter((c) => c !== nome).sort(az);
  const [v, setV] = useState(outras[0] || '');
  const remover = () => {
    if (!v) return fechar();
    trocarCategoria(nome, v);
    S.cats.sort(az);
    commit();
    fechar();
    toast(plural(n, 'lançamento passou', 'lançamentos passaram') + ' para ' + v + '.');
  };
  return (
    <Dialogo titulo={'Remover ' + nome} apaga botoes={[['Remover', remover]]}>
      <label className="fl">
        {plural(n, 'lançamento usa', 'lançamentos usam')} esta categoria. Colocar no lugar:
        <select value={v} onChange={(e) => setV(e.target.value)}>
          {outras.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    </Dialogo>
  );
}

// ---------------------------------------------------------------------------
// Coluna da direita
// ---------------------------------------------------------------------------

function Aparencia() {
  const tema = S.tema === 'escuro' || S.tema === 'sistema' ? S.tema : 'claro';
  const opc = (atual, l, f) => (
    <div className="segc" style={{ gridTemplateColumns: 'repeat(' + l.length + ', minmax(0, 1fr))' }} role="radiogroup">
      {l.map(([k, nome, ic]) => (
        <button key={k} role="radio" aria-checked={atual === k} className={atual === k ? 'on' : ''} onClick={() => f(k)}>
          {ic && <Icone n={ic} tam={16} />} {nome}
        </button>
      ))}
    </div>
  );
  return (
    <section className="sec">
      <h2>Aparência</h2>
      <div className="aj-opc">
        <b>Tema</b>
        <small className="mu">“Sistema” segue o claro ou escuro do Windows ou do Mac.</small>
        {opc(tema, [['claro', 'Claro', 'sol'], ['escuro', 'Escuro', 'lua'], ['sistema', 'Sistema', 'tela']], (k) => {
          if (k === 'claro') delete S.tema;
          else S.tema = k;
          commit();
        })}
      </div>
      <div className="aj-opc">
        <b>Barra lateral</b>
        <small className="mu">Também dá para trocar no rodapé dela.</small>
        {opc(S.menuMin ? 'min' : 'completa', [['completa', 'Completa'], ['min', 'Só ícones']], (k) => {
          S.menuMin = k === 'min';
          commit();
        })}
      </div>
    </section>
  );
}

// Liga e desliga a faixa "No banco hoje" do Mês (src/ui/Conta.jsx).
function SaldoBanco() {
  return (
    <section className="sec">
      <h2>Saldo no banco</h2>
      <label className="conta-op">
        <input type="checkbox" checked={!S.contaOff} onChange={(e) => {
          if (e.target.checked) delete S.contaOff;
          else S.contaOff = 1;
          commit();
        }} />
        <span>
          <b>Mostrar no Mês quanto tenho no banco</b>
          <small className="mu">Desligar só esconde. O valor que você informou fica guardado.</small>
        </span>
      </label>
    </section>
  );
}

function horaCopia(ms) {
  const d = new Date(ms);
  const h = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const hoje = new Date();
  const ontem = new Date(Date.now() - 864e5);
  if (d.toDateString() === hoje.toDateString()) return 'de hoje, ' + h;
  if (d.toDateString() === ontem.toDateString()) return 'de ontem, ' + h;
  return 'de ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ', ' + h;
}

function useInfoApp() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!app) return;
    let vivo = true;
    app.infoApp().then((x) => vivo && setInfo(x)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);
  return info;
}

// Avisos do Windows ao ligar o computador: a Agenda e quem está há dias sem abrir o programa (veja main.js).
function Lembrete() {
  const { toast } = useUI();
  const info = useInfoApp();
  const [novo, setNovo] = useState(null);
  const [agenda, setAgenda] = useState(null);
  if (!info || info.lembrete == null) return null; // Mac e navegador
  const daAgenda = agenda ?? info.avisoAgenda;
  const mudarAgenda = async () => {
    if (!(await app.mudarAvisoAgenda(!daAgenda))) return;
    setAgenda(!daAgenda);
    toast(daAgenda ? 'O Windows não avisa mais da Agenda. Os avisos do Mês continuam.' : 'O Windows vai avisar da Agenda quando você ligar o computador.');
  };
  const mudar = async (dias) => {
    if (!(await app.mudarLembrete(dias))) return;
    setNovo(dias);
    toast(dias ? 'Lembrete: ' + dias + ' dias sem abrir.' : 'Lembrete desligado.');
  };
  return (
    <section className="sec">
      <h2>Avisos do Windows</h2>
      <label className="px-dia aj-agd">
        <input type="checkbox" className="chk" checked={daAgenda} onChange={mudarAgenda} />
        <span><b>Avisar da Agenda ao ligar o computador</b><small className="mu">Seus lembretes e as faturas que vencem.</small></span>
      </label>
      <div className="aj-opc">
        <b>Avisar quando eu ficar sem abrir</b>
        <small className="mu">Ao ligar o computador, o Windows mostra uma notificação se faz tempo que você não abre o Coffree.</small>
        <div className="aj-linha">
          <select aria-label="Avisar quando eu ficar sem abrir" value={novo ?? info.lembrete} onChange={(e) => mudar(+e.target.value)}>
            <option value={0}>Não avisar</option>
            {[3, 7, 15, 30].map((d) => <option key={d} value={d}>Depois de {d} dias</option>)}
          </select>
        </div>
      </div>
    </section>
  );
}

/** Segunda cópia, numa pasta que a pessoa escolhe: OneDrive, Google Drive, pendrive… */
function SegundaCopia({ s }) {
  const { toast } = useUI();
  const escolher = async () => (await app.escolherPastaCopia()) && toast('Segunda cópia guardada.');
  const tentar = async () => toast((await app.tentarSegundaCopia()) ? 'Segunda cópia guardada.' : s.motivo ? 'Ainda não deu certo.' : 'Ainda não encontrei a pasta.');
  const parar = async () => (await app.pararSegundaCopia()) && toast('Segunda cópia desligada. Os arquivos que já estão na pasta continuam lá.');
  if (!s) {
    return (
      <div className="aj-copia aj-seg nova" id="segunda-copia">
        <b>Segunda cópia, em outra pasta</b>
        <small className="mu">Se este computador estragar, seus dados continuam lá. Pode ser OneDrive, Google Drive ou pendrive.</small>
        <div className="aj-botoes">
          <button className="btn" onClick={escolher}><Icone n="pasta" tam={16} /> Escolher pasta…</button>
        </div>
      </div>
    );
  }
  const trocar = <button className="btn" onClick={escolher}>Trocar pasta</button>;
  const desligar = <button className="btn" onClick={parar}>Parar</button>;
  if (s.falta || s.motivo) {
    const h = s.ok ? horaCopia(s.ok).replace(/^de (?=\D)/, '').replace(/^de /, 'em ') : '';
    const oQue = s.falta
      ? 'A pasta ' + s.caminho + ' não foi encontrada. ' + (s.tipo === 'disco' ? 'Conecte o pendrive e a cópia sai sozinha.' : s.tipo === 'rede' ? 'Quando ela voltar, a cópia sai sozinha.' : 'Se ela mudou de lugar, escolha de novo.')
      : s.motivo + ' O app continua tentando sozinho.';
    return (
      <div className="aj-copia aj-seg" id="segunda-copia">
        <span className="aj-ok velha"><Icone n={s.falta ? 'pausa' : 'alerta'} tam={16} /> {s.falta ? 'Segunda cópia esperando ' + (s.tipo === 'disco' ? 'o pendrive' : 'a pasta') : 'A segunda cópia não saiu'}</span>
        <small className="mu">{oQue}{h ? ' A última foi ' + h + '.' : ''}</small>
        <div className="aj-botoes">
          <button className="btn" onClick={tentar}>Tentar agora</button>
          {trocar}
          {desligar}
        </div>
      </div>
    );
  }
  return (
    <div className="aj-copia aj-seg" id="segunda-copia">
      <span className="aj-ok"><Icone n="ok" tam={16} /> {s.ok ? 'Segunda cópia ' + horaCopia(s.ok) : 'Segunda cópia ligada'}</span>
      <b className="aj-onde" title={s.caminho}><Icone n="pasta" tam={18} /> <span>{s.nome}</span></b>
      <small className="mu">
        {s.tipo === 'aqui' ? 'Esta pasta fica neste computador: se ele estragar, a cópia vai junto. Prefira OneDrive ou pendrive. ' : ''}
        O arquivo não tem senha: quem abrir a pasta consegue ler.
        {s.servico ? ' Quem envia para a internet é o ' + s.servico + ', para a sua conta.' : ''}
      </small>
      <div className="aj-botoes">
        {trocar}
        {desligar}
      </div>
    </div>
  );
}

function SeusDados() {
  const { abrir, toast } = useUI();
  const segunda = useSegundaCopia();
  const info = useInfoApp();
  const falha = useFalhaCopia();
  const anos = anosComDados();
  const [ano, setAno] = useState(mesAtual().slice(0, 4));
  const meses = S.tx.map((t) => t.m || (t.date || '').slice(0, 7)).filter(Boolean).sort();
  const cartoes = S.cards.concat(S.vales || []).filter((c) => !c.arq).length;
  const nAssin = (S.assin || []).filter((a) => a.ativo !== false).length;

  const exportar = async () => {
    const texto = planilha(ano);
    const nome = 'coffree-lancamentos-' + (ano || 'tudo') + '.csv';
    if (app && app.salvarPlanilha) {
      if (await app.salvarPlanilha(nome, texto)) toast('Planilha salva.');
    } else {
      baixarArquivo(nome, texto);
      toast('Planilha baixada.');
    }
  };

  return (
    <section className="sec">
      <h2>Seus dados</h2>
      <p className="mu" style={{ margin: '0 0 12px' }}>{segunda ? 'Ficam neste computador e na pasta que você escolheu.' : 'Ficam só neste computador. Nada vai para a internet.'}</p>
      <div className="aj-num">
        <div>
          <b>{S.tx.length.toLocaleString('pt-BR')}</b>
          <small className="mu">{S.tx.length === 1 ? 'lançamento' : 'lançamentos'}{meses.length ? ' desde ' + lbl(meses[0]) : ''}</small>
        </div>
        <div>
          <b>{nAssin}</b>
          <small className="mu">{nAssin === 1 ? 'assinatura' : 'assinaturas'} · {plural(cartoes, 'cartão', 'cartões')}</small>
        </div>
      </div>

      {app ? (
        <>
          <div className="aj-copia">
            {falha ? (
              <div className="aj-falha" role="alert">
                <b>A última cópia automática falhou ({horaCopia(falha.quando).replace(/^de /, '')})</b>
                <span>{falha.motivo} Enquanto isso, salve uma cópia em arquivo abaixo. O app tenta de novo a cada 6 horas e ao fechar.</span>
              </div>
            ) : null}
            {info && info.ultimaCopia ? (
              <span className={falha ? 'aj-ok velha' : 'aj-ok'}>{falha ? null : <Icone n="ok" tam={16} />} {falha ? 'Última cópia que deu certo' : 'Cópia automática'} {horaCopia(info.ultimaCopia)}</span>
            ) : (
              <b>Cópias automáticas</b>
            )}
            <small className="mu">O app guarda uma cópia ao abrir, a cada 6 horas, ao fechar e antes de atualizar. Ficam a última, a primeira de cada dia (30 dias) e as das 10 últimas atualizações.</small>
            <button className="lnk-forte" onClick={() => app.abrirPastaCopias()}>
              <Icone n="pasta" tam={16} /> Abrir pasta das cópias
            </button>
          </div>
          {app.escolherPastaCopia && <SegundaCopia s={segunda} />}
          <div className="aj-botoes">
            <button className="btn" onClick={async () => (await app.salvarCopia()) && toast('Cópia salva.')}>Salvar cópia…</button>
            <button className="btn" onClick={() => app.restaurarCopia()}>Restaurar cópia…</button>
          </div>
          <p className="mu aj-nota">Restaurar troca todos os dados pelos do arquivo. Antes, o app guarda uma cópia do que está agora.</p>
        </>
      ) : (
        <>
          <div className="aj-botoes">
            <button className="btn" onClick={() => abrir(<CopiarBackup />)}>Copiar backup</button>
            <button className="btn" onClick={() => abrir(<RestaurarBackup />)}>Restaurar</button>
          </div>
          <p className="mu aj-nota">No programa instalado, aqui aparecem as cópias automáticas e os botões de salvar e restaurar arquivo.</p>
        </>
      )}

      <div className="aj-exp">
        <b>Exportar para planilha</b>
        <small className="mu">Tudo o que aparece no Mês: lançamentos, assinaturas, dívidas pagas e o que te pagaram. Abre no Excel.</small>
        <div className="aj-linha">
          <select aria-label="Período" value={ano} onChange={(e) => setAno(e.target.value)}>
            {anos.map((a) => <option key={a} value={a}>{a} inteiro</option>)}
            <option value="">Tudo</option>
          </select>
          <button className="btn" onClick={exportar}>
            <Icone n="planilha" tam={16} /> Exportar
          </button>
        </div>
      </div>
    </section>
  );
}

/** O tutorial e as novidades, para ver de novo (também no menu Ajuda do programa) */
function Ajuda() {
  const { abrir, irMes, toast } = useUI();
  const passos = () => {
    reverPassos();
    commit();
    irMes(mesAtual());
    window.scrollTo(0, 0);
  };
  const paginas = () => {
    explicarDeNovo('cfg');
    commit();
    toast('Cada página vai se explicar quando você abrir.');
  };
  return (
    <section className="sec" id="sec-ajuda" aria-label="Ajuda">
      <h2>Ajuda</h2>
      {[
        ['Primeiros passos', 'as cinco etapas do começo', 'Abrir', passos],
        ['Explicação das páginas', 'volta a aparecer uma vez em cada uma', 'Mostrar', paginas],
        ['Novidades', 'o que mudou em cada versão', 'Ver', () => abrir(<TodasNovidades />)],
      ].map(([nome, texto, bt, acao]) => (
        <div key={nome} className="aj-aj">
          <span><b>{nome}</b><small className="mu">{texto}</small></span>
          <button type="button" className="btn sm" aria-label={bt + ': ' + nome} onClick={acao}>{bt}</button>
        </div>
      ))}
    </section>
  );
}

function Sobre() {
  const info = useInfoApp();
  const versao = (info && info.versao) || VERSAO;
  return (
    <section className="sec aj-sobre">
      <div>
        <b className="aj-versao">Coffree {versao}</b>
        <small className="mu">{app ? 'No Windows, as versões novas baixam sozinhas e instalam ao fechar.' : 'Versão de teste no navegador.'}</small>
      </div>
      {app && (
        <button className="btn" onClick={() => app.verificarAtualizacoes()}>
          Verificar atualizações
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Backup por texto (só no navegador, onde não há janela de arquivo)
// ---------------------------------------------------------------------------

function CopiarBackup() {
  const { toast } = useUI();
  const texto = JSON.stringify(S);
  return (
    <Dialogo titulo="Backup" botoes={[['Copiar', async () => toast((await copiarTexto(texto)) ? 'Backup copiado.' : 'Selecione o texto e copie.')]]}>
      <p className="mu">Copie o texto abaixo e guarde em um lugar seguro (notas, e-mail). Para voltar, use o botão Restaurar.</p>
      <textarea rows={6} readOnly aria-label="Backup" value={texto} onClick={(e) => e.target.select()} />
    </Dialogo>
  );
}

export function RestaurarBackup() {
  const { fechar, toast } = useUI();
  const [texto, setTexto] = useState('');
  const naoLeu = 'Não foi possível ler esse backup. Confira se o texto foi colado inteiro, do começo ao fim. Ih, derramou. Tenta de novo?';
  const restaurar = () => {
    if (!texto.trim()) {
      toast('Cole o texto do backup no campo antes de restaurar.');
      return;
    }
    try {
      const o = JSON.parse(texto);
      if (o && Array.isArray(o.tx)) {
        substituirDados(o);
        save();
        fechar();
        toast('Backup restaurado. Os dados da tela agora são os do backup.');
      } else toast(naoLeu);
    } catch {
      toast(naoLeu);
    }
  };
  return (
    <Dialogo titulo="Restaurar backup" botoes={[['Restaurar', restaurar]]}>
      <p className="mu">
        Restaurar <b>substitui todos os dados atuais</b> pelos do backup.
      </p>
      <label className="fl">
        Texto do backup
        <textarea rows={6} aria-label="Backup" placeholder="Cole aqui o texto copiado em Copiar backup" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
    </Dialogo>
  );
}

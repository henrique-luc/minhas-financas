// O começo de quem abre o Coffree pela primeira vez: a janela de boas-vindas e os primeiros
// passos, que ficam no alto do Mês, no lugar da jornada. O que está feito vem de src/lib/tutorial.js.

import { useRef, useState } from 'react';
import { S, commit } from '../lib/store.js';
import { mesAtual } from '../lib/util.js';
import { PASSOS, naoUso, passoFeito, proximoPasso, pularTutorial, terminarPassos } from '../lib/tutorial.js';
import { NovoCartao } from '../dialogos/Cartoes.jsx';
import { ContasQueSeRepetem } from '../dialogos/ContasQueSeRepetem.jsx';
import { ImportarExtrato } from '../dialogos/Importar.jsx';
import { RestaurarBackup } from '../paginas/Ajustes.jsx';
import { CELULAR } from '../config.js';
import { Dialogo, useUI } from './contexto.jsx';
import { Pontos } from './Explicacao.jsx';
import Icone from './Icone.jsx';
import { NovoLancamento } from './NovoLancamento.jsx';
import { enterNoBotaoPrincipal, useTecladoDaJanela } from './teclado.js';
import { Xicara } from './Xicara.jsx';

const guardarNome = (nome) => {
  if (!nome.trim()) return;
  S.me = { ...S.me, nome: nome.trim() };
};

function usePular() {
  const { toast } = useUI();
  return () => {
    pularTutorial();
    commit();
    toast('Tudo bem! Para ver depois, vá em ' + (CELULAR ? 'Mais e Ajuda.' : 'Ajustes ou no menu Ajuda.'));
  };
}

/** Primeira vez que o app abre. Fechar no Esc leva para as etapas, que já estão atrás. */
export function BoasVindas() {
  const { abrir, fechar } = useUI();
  const [nome, setNome] = useState((S.me && S.me.nome) || '');
  const caixa = useRef(null);
  const pularTudo = usePular();
  const sair = () => {
    guardarNome(nome);
    commit();
    fechar();
  };
  const pular = () => {
    sair();
    pularTudo();
  };
  const trazer = () => (window.coffree && window.coffree.restaurarCopia ? window.coffree.restaurarCopia() : abrir(<RestaurarBackup />));
  useTecladoDaJanela(caixa, sair);
  return (
    <div className="ov">
      <div className="box" role="dialog" aria-modal="true" aria-labelledby="bv-t" tabIndex={-1} ref={caixa} onKeyDown={(e) => enterNoBotaoPrincipal(e, caixa.current)}>
        <div className="bb bv">
          <div className="bv-t"><Xicara tam={84} /><h2 id="bv-t">Oi! Que bom ter você aqui.</h2></div>
          <p>No Coffree você anota o que entra e o que sai, e vê quanto sobra no mês. Fica tudo neste computador, sem cadastro.</p>
          <label className="fl">
            Como te chamam?
            <input value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} />
          </label>
        </div>
        <div className="bt">
          <button type="button" className="btn pri" onClick={sair}>Começar</button>
          <button type="button" className="btn" onClick={pular}>Pular o tutorial</button>
        </div>
        <div className="bv-pe">
          <span className="mu">Já usa o Coffree em outro computador?</span>
          <button type="button" className="btn sm" onClick={trazer}>Trazer meus dados</button>
        </div>
      </div>
    </div>
  );
}

function DizerNome() {
  const { fechar } = useUI();
  const [nome, setNome] = useState((S.me && S.me.nome) || '');
  const salvar = () => {
    guardarNome(nome);
    commit();
    fechar();
  };
  return (
    <Dialogo titulo="Como te chamam?" botoes={[['Salvar', salvar]]}>
      <label className="fl">
        Seu nome
        <input autoFocus value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} />
        <small className="mu">Aparece nas divisões e nas cobranças que você mandar.</small>
      </label>
    </Dialogo>
  );
}

// aba: o nome curto na fila. bt: [falta fazer, já fez]. nao: "não uso isso".
const ETAPAS = {
  nome: {
    aba: 'Seu nome', icone: 'pessoas', titulo: 'Como te chamam?', texto: 'O nome aparece nas divisões e nas cobranças que você mandar.',
    bt: ['Dizer meu nome', 'Mudar meu nome'], janela: () => <DizerNome />,
  },
  cartao: {
    aba: 'Cartão', icone: 'cartao', titulo: 'Cadastre seu cartão de crédito', texto: 'As compras dele se juntam na fatura do mês certo. Pix, débito e dinheiro já estão prontos.',
    bt: ['Cadastrar cartão', 'Cadastrar outro'], janela: () => <NovoCartao />, nao: 'Não uso cartão',
  },
  entrada: {
    aba: 'O que entra', icone: 'entrada', titulo: 'Anote seu salário ou outra entrada', texto: 'A xícara enche com o que entra. Se for todo mês, o Coffree já deixa previsto.',
    bt: ['Anotar entrada', 'Anotar outra'], janela: (feito) => <NovoLancamento tipo="in" inicio={feito ? undefined : { d: 'Salário', fixa: true }} />,
  },
  contas: {
    aba: 'Contas do mês', icone: 'inicio', titulo: 'Diga as contas que se repetem', texto: 'Aluguel, luz, internet. Aparecem todo mês, e você confirma quando pagar.',
    bt: ['Escolher contas', 'Escolher outras'], janela: () => <ContasQueSeRepetem />, nao: 'Não tenho',
  },
  gasto: {
    aba: 'Primeiro gasto', icone: 'cafe', titulo: 'Anote seu primeiro gasto', texto: 'Pode ser o café de hoje. ' + (CELULAR ? 'Toque no + quando gastar.' : 'Se preferir, traga as compras do mês pela fatura.'),
    bt: ['Anotar gasto', 'Anotar outro'], janela: () => <NovoLancamento tipo="var" />, outro: CELULAR ? undefined : ['Importar fatura', () => <ImportarExtrato />],
  },
};

/** As cinco etapas, uma por vez. Quando não falta nenhuma, vira a explicação do Mês. */
export function PrimeirosPassos() {
  const { abrir, irPara } = useUI();
  const [escolha, setEscolha] = useState(null); // { p, feito } = a etapa clicada, e se ela já estava feita
  const pular = usePular();
  const rever = !!S.tut.rever;
  // Fez a etapa que tinha escolhido: volta a seguir a fila.
  const clicada = escolha && escolha.feito === passoFeito(escolha.p) ? escolha.p : null;
  const p = clicada || proximoPasso() || (rever ? PASSOS[0] : null);
  if (!p) return <TudoPronto />;

  const { icone, titulo, texto, bt, janela, nao, outro } = ETAPAS[p];
  const feito = passoFeito(p);
  const ir = (elemento) => {
    if (feito && !rever) setEscolha(null); // só mudou algo que já estava pronto: a fila segue
    irPara(mesAtual());
    abrir(elemento);
  };
  const naoTenho = () => {
    naoUso(p);
    setEscolha(null);
    commit();
  };
  const fechar = () => {
    terminarPassos();
    commit();
  };
  return (
    <section className="sec tu" aria-label="Primeiros passos">
      <div className="tu-t">
        <span className="bic"><Icone n={icone} tam={28} /></span>
        <div className="tu-tx" aria-live="polite">
          <small className="mu">Primeiros passos · {PASSOS.indexOf(p) + 1} de {PASSOS.length}</small>
          <h2>{titulo}</h2>
          <p className="mu">{texto}</p>
        </div>
        <div className="tu-bt">
          <button type="button" className="btn" onClick={() => ir(janela(feito))}>{bt[feito ? 1 : 0]}</button>
          {outro && <button type="button" className="btn" onClick={() => ir(outro[1]())}>{outro[0]}</button>}
          {nao && !feito && <button type="button" className="conta-lk" onClick={naoTenho}>{nao}</button>}
        </div>
      </div>
      <ol className="tu-et">
        {PASSOS.map((q, i) => {
          const ok = passoFeito(q);
          return (
            <li key={q}>
              <button type="button" className={(q === p ? 'atual' : '') + (ok ? ' feita' : '')} aria-current={q === p ? 'step' : undefined} onClick={() => setEscolha({ p: q, feito: ok })}>
                {ok ? <><Icone n="ok" tam={16} />{ETAPAS[q].aba}<i className="so-leitor"> (feito)</i></> : i + 1 + ' · ' + ETAPAS[q].aba}
              </button>
            </li>
          );
        })}
        <li className="tu-sai"><button type="button" className="conta-lk" onClick={rever ? fechar : pular}>{rever ? 'Fechar' : 'Pular tudo'}</button></li>
      </ol>
    </section>
  );
}

function TudoPronto() {
  const nome = ((S.me && S.me.nome) || '').trim();
  const entendi = () => {
    terminarPassos();
    commit();
  };
  return (
    <section className="sec tu" aria-label="Tudo pronto">
      <div className="tu-t">
        <Xicara tam={56} />
        <div className="tu-tx"><h2>Tudo pronto{nome && nome.length <= 20 ? ', ' + nome : ''}! É assim que você lê o seu mês:</h2></div>
        <div className="tu-bt"><button type="button" className="btn" onClick={entendi}>Entendi</button></div>
      </div>
      <div className="tu-pts"><Pontos pagina="mes" comeca /></div>
    </section>
  );
}

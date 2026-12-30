// As peças das telas do celular: o alto da página, a linha de lista, o cartão laranja, a folha
// que sobe de baixo e a barra com as páginas. Os cartões usam o .sec do computador, com as
// medidas do celular (celular.css).

import { useRef } from 'react';
import { commit } from '../../src/lib/store.js';
import { jaExplicou, seExplica } from '../../src/lib/tutorial.js';
import { useUI } from '../../src/ui/contexto.jsx';
import { Explicacao } from '../../src/ui/Explicacao.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { useTecladoDaJanela } from '../../src/ui/teclado.js';

// Ícones que só o celular usa, no traço dos outros (src/ui/Icone.jsx)
const TRACOS = {
  celular: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  trocar: <path d="M4.5 11a7.6 7.6 0 0 1 13.3-3.8L20 9.5M20 4.5v5h-5M19.5 13a7.6 7.6 0 0 1-13.3 3.8L4 14.5M4 19.5v-5h5" />,
  ordenar: <path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3" />,
  pontos: <path d="M5 12h.1M12 12h.1M19 12h.1" strokeWidth="3.5" />,
  duvida: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.3a2.5 2.5 0 1 1 3.7 2.2c-.8.45-1.2.9-1.2 1.8M12 16.7h.1" /></>,
  mandar: <path d="M12 15V4M8 7.5l4-4 4 4M5 13v5.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V13" />,
};

export function Traco({ n, tam = 24 }) {
  const style = { width: tam, height: tam }; // o .ico do computador tem sempre 20px
  if (!TRACOS[n]) return <Icone n={n} style={style} />;
  return <svg className="ico" style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{TRACOS[n]}</svg>;
}

export const BotaoIcone = ({ n, rotulo, ...props }) => <button type="button" className="c-ic" aria-label={rotulo} {...props}><Traco n={n} /></button>;

/** O alto da página. voltar: a ação da seta (sem ela, não tem seta) */
export function Cab({ titulo, voltar, children }) {
  return (
    <header className={'c-cab' + (voltar ? ' com-volta' : '')}>
      {voltar && <BotaoIcone n="anterior" rotulo="Voltar" onClick={voltar} />}
      <h1>{titulo}</h1>
      {children}
    </header>
  );
}

/** A parte que rola, entre o alto e a barra. pagina: a que se explica na primeira visita de quem está começando. */
export function Rolagem({ children, pagina, className = '' }) {
  return (
    <main className={'c-rl' + (className && ' ' + className)}>
      {pagina && seExplica(pagina) && <Explicacao pagina={pagina} fechar={() => { jaExplicou(pagina); commit(); }} />}
      {children}
    </main>
  );
}

/** Leva até um cartão da página */
export const irAte = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** Cartão: título à esquerda e, à direita, um valor ou um botão */
export function Cartao({ id, titulo, lado, children, rotulo, className = '' }) {
  return (
    <section className={'sec' + (className && ' ' + className)} id={id} aria-label={rotulo || (typeof titulo === 'string' ? titulo : undefined)}>
      {titulo && <div className="sec-top"><h2>{titulo}</h2>{lado}</div>}
      {children}
    </section>
  );
}

/** Valor ao lado do título */
export const Total = ({ children, azul }) => <span className={'c-tot' + (azul ? ' azul' : '')}>{children}</span>;

/** Linha de lista. Com onClick, a linha inteira é um botão; com botao, o botão fica no fim dela. */
export function Ln({ icone, titulo, sub, v, vs, azul, apagado, botao, seta, onClick, children, ...props }) {
  const dentro = (
    <>
      {icone}
      <span className="c-m"><b>{titulo}</b>{sub && <small>{sub}</small>}{children}</span>
      {v !== undefined && v !== null && <span className={'c-v' + (azul ? ' azul' : '') + (apagado ? ' mu' : '')}>{v}{vs && <small>{vs}</small>}</span>}
      {botao}
      {seta && <Traco n="proximo" tam={20} />}
    </>
  );
  return onClick && !botao ? <button type="button" className="c-ln" onClick={onClick} {...props}>{dentro}</button> : <div className="c-ln" {...props}>{dentro}</div>;
}

/** Linha com botão no fim em que o resto da linha também se toca */
export function LnDupla({ onClick, rotulo, botao, curta, ...resto }) {
  return (
    <div className={'c-dupla' + (curta ? ' curta' : '')}>
      <Ln {...resto} onClick={onClick} aria-label={rotulo} />
      {botao}
    </div>
  );
}

export const Bt = ({ children, ...props }) => <button type="button" className="btn sm" {...props}>{children}</button>;

/** O cartão laranja do alto. caixas: [[valor, embaixo, ação?, azul?]] */
export function Laranja({ rotulo, titulo, valor, falta, caixas, desenho, children }) {
  const l = (caixas || []).filter(Boolean);
  return (
    <section className="c-hr hero" aria-label={rotulo}>
      <div className="c-hr-l">
        <div>
          <small>{titulo}</small>
          <div className="big" style={falta ? { color: 'var(--rd)' } : undefined}>{valor}</div>
          {children}
        </div>
        {desenho}
      </div>
      {l.length > 0 && (
        <div className={'c-q4' + (l.length % 2 ? ' impar' : '')}>
          {l.map(([v, t, acao, azul]) => {
            const dentro = <><b className={azul ? 'azul' : undefined}>{v}</b><span>{t}</span></>;
            return acao ? <button key={t} type="button" onClick={acao}>{dentro}</button> : <div key={t}>{dentro}</div>;
          })}
        </div>
      )}
    </section>
  );
}

export const Barrinha = ({ pct, cor }) => <span className="dv-barra" style={cor ? { '--c': cor } : undefined}><i style={{ width: Math.max(0, Math.min(100, pct)) + '%' }} /></span>;

const SOLTA = 90; // quanto precisa arrastar para a folha fechar

/** Arrastar o alto da folha para baixo fecha; se soltar antes, ela volta para o lugar */
function useArrastar(caixa, fim) {
  const de = useRef(null);
  const andar = (y) => {
    caixa.current.style.transform = y > 0 ? 'translateY(' + y + 'px)' : '';
  };
  return {
    onTouchStart: (e) => {
      de.current = e.touches[0].clientY;
    },
    onTouchMove: (e) => de.current !== null && andar(e.touches[0].clientY - de.current),
    onTouchEnd: (e) => {
      const y = e.changedTouches[0].clientY - de.current;
      de.current = null;
      if (y > SOLTA) fim();
      else andar(0);
    },
    onTouchCancel: () => {
      de.current = null;
      andar(0);
    },
  };
}

/** Folha que sobe de baixo. Fecha no X, tocando fora, arrastando para baixo ou no voltar do Android. */
export function Folha({ titulo, sub, icone, children, sair }) {
  const { fechar } = useUI();
  const caixa = useRef(null);
  const fim = sair || fechar;
  useTecladoDaJanela(caixa, fim);
  const arrastar = useArrastar(caixa, fim);
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && fim()}>
      <div className="box c-folha" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={caixa}>
        <div className="bh" {...arrastar}>
          {icone}
          <span className="c-m"><h2>{titulo}</h2>{sub && <small>{sub}</small>}</span>
          <button type="button" className="x" aria-label="Fechar" onClick={fim}><Traco n="fechar" /></button>
        </div>
        <div className="bb">{children}</div>
      </div>
    </div>
  );
}

/** Uma escolha entre poucas opções, numa folha. opcoes: [[chave, nome, embaixo?]] */
export function Escolher({ titulo, opcoes, valor, aoEscolher }) {
  const { fechar } = useUI();
  return (
    <Folha titulo={titulo}>
      <div className="c-op" role="group" aria-label={titulo}>
        {opcoes.map(([k, nome, sub]) => (
          <button key={k} type="button" aria-pressed={k === valor} onClick={() => { fechar(); aoEscolher(k); }}>
            <span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
            {k === valor && <Icone n="ok" />}
          </button>
        ))}
      </div>
    </Folha>
  );
}

const PAGINAS = [['mes', 'mes', 'Mês'], ['prox', 'proximos', 'Próximos'], [null, 'mais', 'Anotar'], ['metas', 'metas', 'Metas'], ['mais', 'pontos', 'Mais']];

/** A barra de baixo. As páginas que abrem pelo Mais acendem o Mais. */
export function Barra({ anotar }) {
  const { tab, setTab } = useUI();
  const acesa = PAGINAS.some(([k]) => k === tab) ? tab : 'mais';
  const tocar = (k) => {
    if (k === tab) document.querySelector('.c-rl')?.scrollTo({ top: 0, behavior: 'smooth' });
    else setTab(k);
  };
  return (
    <nav className="c-bar" aria-label="Páginas">
      {PAGINAS.map(([k, icone, nome]) => (
        <button key={nome} type="button" className={k ? undefined : 'c-anotar'} aria-current={k === acesa ? 'page' : undefined} onClick={() => (k ? tocar(k) : anotar())}>
          <span><Traco n={icone} tam={k ? 22 : 30} /></span>
          {nome}
        </button>
      ))}
    </nav>
  );
}

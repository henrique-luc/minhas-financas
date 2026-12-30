// "Celular e computador". Por enquanto os dados vão e voltam por uma cópia (um arquivo), e quem
// recebe a cópia fica igual a ela: por isso a página avisa antes de trocar. Aqui também estão as
// cópias que o app guarda sozinho no celular.

import { useEffect, useState } from 'react';
import { S, substituirDados, useDados } from '../../src/lib/store.js';
import { br, hoje } from '../../src/lib/util.js';
import { useUI } from '../../src/ui/contexto.jsx';
import Icone from '../../src/ui/Icone.jsx';
import { abrirCopia, copias, guardarAntes } from './guardar.js';
import { mandarCopia } from './ponte.js';
import { useTrazer } from './Trazer.jsx';
import { Cab, Cartao, Folha, Ln, Rolagem, Traco } from './pecas.jsx';

const mil = (n) => n.toLocaleString('pt-BR');

/** Como pegar a cópia no computador, também na primeira vez que o app abre */
export function ComoGuardar() {
  return (
    <ol className="c-passos">
      <li>No computador, abra <b>Ajustes</b> e, em <b>Seus dados</b>, clique em <b>Salvar cópia</b>.</li>
      <li>Mande esse arquivo para o celular: por cabo, pelo Google Drive, pelo iCloud ou por e-mail.</li>
      <li>Aqui, toque em <b>Escolher a cópia</b> e procure o arquivo, que termina em <b>.json</b>.</li>
    </ol>
  );
}

const Topo = ({ icone, children }) => <div className="c-topo"><span className="bic"><Traco n={icone} tam={26} /></span><div>{children}</div></div>;

export default function Copia({ sair, trouxe }) {
  useDados();
  const { abrir, toast } = useUI();
  const [l, setL] = useState([]);
  useEffect(() => {
    copias().then(setL);
  }, []);
  const mandar = async () => {
    try {
      if (!(await mandarCopia(JSON.stringify(S)))) toast('Não consegui abrir as opções para mandar a cópia.');
    } catch {
      toast('Não consegui preparar a cópia.');
    }
  };
  return (
    <>
      <Cab titulo="Celular e computador" voltar={sair} />
      <Rolagem>
        <section className="sec" aria-label="Como funciona">
          <Topo icone="trocar"><h2>Por enquanto, por uma cópia</h2><p className="c-nota">O celular e o computador ainda não se atualizam sozinhos. Quem recebe a cópia fica igual a ela.</p></Topo>
        </section>
        <Cartao titulo="Do computador para cá">
          <p className="c-nota">Troca tudo o que está no celular pelos dados do computador.</p>
          <button type="button" className="btn c-cheio" onClick={() => abrir(<Trazer trouxe={trouxe} />)}>Trazer do computador</button>
        </Cartao>
        <Cartao titulo="Daqui para o computador">
          <p className="c-nota">Mande a cópia e, no computador, abra Ajustes e clique em Restaurar cópia. O que foi anotado só no computador sai de lá, e ele guarda uma cópia antes.</p>
          <button type="button" className="btn c-cheio" onClick={mandar}><Traco n="mandar" tam={20} />Mandar uma cópia</button>
        </Cartao>
        <Cartao titulo="Cópias guardadas aqui">
          <p className="c-nota">O app guarda uma por dia, dos últimos 14 dias, e uma antes de cada troca. Toque para voltar a uma delas.</p>
          {l.map((c) => <Ln key={c.nome} titulo={c.dt === hoje() ? 'Hoje' : br(c.dt)} sub={c.antes ? 'antes de trocar os dados, às ' + c.hora : 'começo do dia'} seta onClick={() => abrir(<Voltar c={c} aoVoltar={() => copias().then(setL)} />)} />)}
          {!l.length && <p className="c-nota" style={{ paddingTop: 8 }}>Nenhuma ainda. A primeira aparece na próxima vez que você abrir o app.</p>}
        </Cartao>
      </Rolagem>
    </>
  );
}

function Trazer({ trouxe }) {
  const [escolher, erro] = useTrazer(trouxe);
  return (
    <Folha titulo="Trazer do computador">
      <ComoGuardar />
      <div className="c-cx" style={{ marginBottom: 14 }}><p>Os {mil(S.tx.length)} lançamentos que estão no celular saem, e entram os da cópia. Antes, o app guarda uma cópia do que está aqui.</p></div>
      {erro && <p className="recup-erro" role="alert">{erro}</p>}
      <button type="button" className="btn pri c-g" onClick={escolher}>Escolher a cópia</button>
    </Folha>
  );
}

function Voltar({ c, aoVoltar }) {
  const { fechar, toast } = useUI();
  const [dados, setDados] = useState(undefined); // undefined = abrindo, null = não abriu
  useEffect(() => {
    abrirCopia(c.nome).then(setDados, () => setDados(null));
  }, [c.nome]);
  const voltar = async () => {
    try {
      await guardarAntes(JSON.stringify(S));
    } catch {
      toast('O celular não deixou guardar os dados de agora, então nada foi trocado.');
      return;
    }
    substituirDados(dados);
    fechar();
    toast('Pronto: os dados voltaram para os de ' + br(c.dt) + '.');
    aoVoltar();
  };
  return (
    <Folha titulo={'Cópia de ' + br(c.dt)} sub={c.antes ? 'guardada às ' + c.hora + ', antes de trocar os dados' : 'guardada no começo do dia'}>
      {dados === null && <p className="recup-erro" role="alert">Esta cópia não abriu.</p>}
      {dados && (
        <>
          <p>Tem {mil(dados.tx.length)} lançamentos. Agora, o app tem {mil(S.tx.length)}.</p>
          <div className="c-cx" style={{ margin: '12px 0 14px' }}><p>O que você anotou depois dela sai do app. Antes de trocar, o Coffree guarda uma cópia do que está agora.</p></div>
          <button type="button" className="btn c-g" onClick={voltar}><Icone n="desfazer" />Voltar para esta cópia</button>
        </>
      )}
    </Folha>
  );
}

// Trazer os dados do computador para o celular. Por enquanto, por uma cópia: o arquivo que o
// computador guarda em Ajustes. Antes de trocar, o que havia no celular fica guardado; depois, a
// tela mostra o que veio ao lado do que ficou gravado aqui, para a pessoa comparar.

import { useEffect, useState } from 'react';
import { S, commit, substituirDados, useDados } from '../../src/lib/store.js';
import { calc } from '../../src/lib/calc.js';
import { sobraDoMes } from '../../src/lib/coado.js';
import { R, mesAtual, nomeMes } from '../../src/lib/util.js';
import { Vazio } from '../../src/ui/comuns.jsx';
import { contar, lerCopia, temConteudo } from './arquivos.js';
import { gravado, guardarAntes } from './guardar.js';
import { escolherArquivo } from './ponte.js';
import { Cab, Rolagem, Traco } from './pecas.jsx';

const ERROS = {
  leitura: 'Este arquivo não é uma cópia do Coffree. Procure o que termina em .json.',
  vazia: 'Esta cópia está vazia: não há nada anotado nela.',
  guardar: 'O celular não deixou guardar os dados de agora, então nada foi trocado.',
};

/** Troca os dados do celular pelos do texto. Devolve { copia } ou { erro }. */
export async function trazer(texto) {
  const copia = lerCopia(texto);
  if (!copia) return { erro: ERROS.leitura };
  if (!temConteudo(copia)) return { erro: ERROS.vazia };
  try {
    await guardarAntes(JSON.stringify(S));
  } catch {
    return { erro: ERROS.guardar };
  }
  const veio = contar(copia); // antes de o app acertar o formato
  substituirDados(copia);
  return { copia: { veio, sobra: sobraDoMes(calc(mesAtual())) } };
}

/** Abre a escolha de arquivo e troca. pronto(copia) quando deu certo. Devolve [escolher, erro]. */
export function useTrazer(pronto) {
  const [erro, setErro] = useState('');
  const escolher = async () => {
    setErro('');
    const texto = await escolherArquivo();
    if (texto === null) return;
    const r = await trazer(texto);
    if (r.erro) setErro(r.erro);
    else pronto(r.copia);
  };
  return [escolher, erro];
}

/** "Chegou tudo": o que a cópia tinha e o que ficou gravado no celular */
export function Chegou({ copia, trocar, pronto }) {
  useDados();
  const [aqui, setAqui] = useState(null); // null = conferindo
  const [refazer, erro] = useTrazer(trocar);
  useEffect(() => {
    let vivo = true;
    setAqui(null);
    gravado().then((o) => vivo && setAqui(o ? contar(o) : []), () => vivo && setAqui([]));
    return () => {
      vivo = false;
    };
  }, [copia]);
  if (!aqui) return <div className="c-app"><Cab titulo="Trazer do computador" /><Rolagem><Vazio>Conferindo o que chegou…</Vazio></Rolagem></div>;
  const linhas = copia.veio.map(([nome, n], i) => [nome, n, aqui[i] ? aqui[i][1] : 0]);
  const igual = linhas.every(([, a, b]) => a === b);
  const mostra = linhas.filter(([nome, a, b]) => nome === 'Lançamentos' || a || b);
  const num = (n) => n.toLocaleString('pt-BR');
  return (
    <div className="c-app">
      <Cab titulo="Trazer do computador" />
      <Rolagem>
        <div className="c-chegou">
          <span className="bic" style={igual ? undefined : { color: 'var(--saida)' }}><Traco n={igual ? 'ok' : 'alerta'} tam={34} /></span>
          <div>
            <h2>{igual ? 'Chegou tudo' : 'Não chegou tudo'}</h2>
            <p className="c-nota">{igual ? 'Compare com o computador antes de usar.' : 'O celular não gravou tudo o que veio. Toque em Refazer.'}</p>
          </div>
        </div>
        <section className="sec">
          <table className="c-tab">
            <thead><tr><th aria-label="O quê" /><th scope="col">Cópia</th><th scope="col">Celular</th></tr></thead>
            <tbody>
              {mostra.map(([nome, a, b]) => <tr key={nome}><th scope="row">{nome}</th><td>{num(a)}</td><td>{num(b)}</td></tr>)}
              <tr><th scope="row">Sobra de {nomeMes(mesAtual()).toLowerCase()}</th><td colSpan={2}>{R(copia.sobra)}</td></tr>
            </tbody>
          </table>
        </section>
        <div className="c-cx">
          <p>Nada mudou no computador. Se a sobra do mês ou algum número estiver diferente do que aparece lá, toque em <b>Refazer</b> e escolha uma cópia mais nova.</p>
        </div>
        {erro && <p className="recup-erro" role="alert">{erro}</p>}
      </Rolagem>
      <footer className="c-pe">
        {igual && <button type="button" className="btn pri c-g" onClick={() => { commit(); pronto(); }}>Está igual, começar</button>}
        <button type="button" className={'btn' + (igual ? '' : ' pri')} onClick={refazer}>Refazer</button>
      </footer>
    </div>
  );
}

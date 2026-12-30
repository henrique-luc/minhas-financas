// A primeira vez que o Coffree abre no celular: trazer os dados do computador ou começar do zero.

import { useState } from 'react';
import { GraoCofre } from '../../src/ui/Icone.jsx';
import { useVoltar } from './voltar.js';
import { ComoGuardar } from './Copia.jsx';
import { useTrazer } from './Trazer.jsx';
import { Cab, Rolagem, Traco } from './pecas.jsx';

const Opcao = ({ icone, titulo, texto, ...props }) => (
  <button type="button" {...props} className={'c-lig' + (props.className ? ' ' + props.className : '')}>
    <span className="bic"><Traco n={icone} tam={28} /></span>
    <span><b>{titulo}</b><small>{texto}</small></span>
  </button>
);

export function Comecar({ trouxe, zero }) {
  const [trazendo, setTrazendo] = useState(false);
  const [escolher, erro] = useTrazer(trouxe);
  useVoltar(() => setTrazendo(false), trazendo);
  if (trazendo) {
    return (
      <div className="c-app">
        <Cab titulo="Trazer do computador" voltar={() => setTrazendo(false)} />
        <Rolagem>
          <ComoGuardar />
          {erro && <p className="recup-erro" role="alert">{erro}</p>}
        </Rolagem>
        <footer className="c-pe"><button type="button" className="btn pri c-g" onClick={escolher}>Escolher a cópia</button></footer>
      </div>
    );
  }
  return (
    <div className="c-app">
      <main className="c-rl c-inicio">
        <div className="c-marca">
          <GraoCofre tam={104} />
          <h1>coffree</h1>
          <p>Seu dinheiro no ponto certo.</p>
        </div>
        <Opcao className="pri" icone="tela" titulo="Trazer do computador" texto="Já uso o Coffree e quero os mesmos dados aqui." onClick={() => setTrazendo(true)} />
        <Opcao icone="cafe" titulo="Começar do zero" texto="Ainda não uso. Dá para trazer do computador depois." onClick={zero} />
        <p className="c-nota" style={{ textAlign: 'center' }}>Sem cadastro e sem senha para criar.</p>
      </main>
    </div>
  );
}

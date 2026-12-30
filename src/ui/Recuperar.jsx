// Tela que aparece no lugar do app quando os dados salvos não abrem, ou sumiram
// e existe cópia. Nada é gravado até a pessoa escolher o que fazer.

import { useEffect, useState } from 'react';
import { recuperacao, recuperar } from '../lib/store.js';
import { CELULAR } from '../config.js';
import { XicaraDerramada, XicaraVazia } from './Xicara.jsx';

const quandoFoi = (ms) => {
  const d = new Date(ms);
  return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

export default function Recuperar() {
  const ponte = window.coffree && window.coffree.copiaBoa ? window.coffree : null;
  const sumiu = recuperacao.motivo === 'vazio';
  const [r, setR] = useState(null); // { copia, guardado }
  const [erro, setErro] = useState('');
  const [zerar, setZerar] = useState(false);

  useEffect(() => {
    let vivo = true;
    const pronto = (x) => {
      if (!vivo) return;
      // Sem dados e sem cópia: é a primeira vez que o app abre.
      if (sumiu && (!x.copia || x.copia.vazia)) sair();
      else setR(x);
    };
    if (ponte) ponte.copiaBoa().then(pronto, () => pronto({ copia: null, falhou: true }));
    else pronto({ copia: null });
    return () => {
      vivo = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sair = (dados) => {
    recuperar(dados);
    if (ponte) ponte.recuperado();
  };
  const usar = () => {
    try {
      sair(JSON.parse(r.copia.texto));
    } catch {
      setErro('Essa cópia também não abriu. Escolha outro arquivo na pasta das cópias.');
    }
  };

  if (!r) return null;
  const { copia } = r;
  return (
    <main className="recup">
      <section className="sec" role="alertdialog" aria-labelledby="recup-t">
        {sumiu ? <XicaraVazia /> : <XicaraDerramada />}
        {/* A brincadeira só entra quando dá para recuperar; sem cópia, o título é direto. */}
        <h1 id="recup-t">{!copia ? 'Não consegui abrir seus dados' : sumiu ? 'Ué, cadê o café?' : 'Ih, derramou'}</h1>
        <p>
          {copia && <b>{sumiu ? 'Seus dados não estão aqui, mas encontrei uma cópia.' : 'Não consegui abrir seus dados, mas tenho uma cópia boa.'} </b>}
          {!sumiu && 'O que estava salvo neste ' + (CELULAR ? 'celular' : 'computador') + ' estragou. ' + (r.guardado ? 'Guardei esse arquivo ' + (CELULAR ? 'com as' : 'na pasta das') + ' cópias, sem apagar nada.' : 'Nada foi apagado.')}
        </p>
        {copia ? (
          <div className="recup-copia">
            <b>Última cópia boa: {quandoFoi(copia.quando)}</b>
            <span>{copia.lancamentos} {copia.lancamentos === 1 ? 'lançamento' : 'lançamentos'}. O que você anotou depois disso não está nela.</span>
          </div>
        ) : (
          <div className="recup-copia"><b>Não encontrei nenhuma cópia boa</b>{ponte && <span>Se você salvou uma cópia em outro lugar, escolha o arquivo.</span>}</div>
        )}
        {erro && <p className="recup-erro" role="alert">{erro}</p>}
        <div className="recup-bt">
          {copia && <button className="btn pri" onClick={usar}>Usar esta cópia</button>}
          {ponte && <button className={'btn' + (copia ? '' : ' pri')} onClick={() => ponte.restaurarCopia()}>Escolher outro arquivo…</button>}
          {ponte && ponte.abrirPastaCopias && <button className="btn" onClick={() => ponte.abrirPastaCopias()}>Abrir pasta das cópias</button>}
        </div>
        {zerar ? (
          <p className="recup-zero">
            O Coffree vai abrir vazio. As cópias continuam {CELULAR ? 'guardadas' : 'na pasta'}.{' '}
            <button className="lnk" onClick={() => sair()}>Sim, começar do zero</button>{' · '}
            <button className="lnk" onClick={() => setZerar(false)}>Voltar</button>
          </p>
        ) : (
          <button className="lnk recup-zero" onClick={() => setZerar(true)}>Começar do zero</button>
        )}
      </section>
    </main>
  );
}

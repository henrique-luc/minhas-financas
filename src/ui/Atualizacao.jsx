// Aviso de atualização no canto do app (só no Windows, onde ela baixa sozinha):
// "Passando a versão nova…" com a xícara girando e, quando termina,
// "Pronta! Reinicie quando quiser" com o botão "Reiniciar agora".
// Os avisos vêm do main.js pela ponte do preload.js (window.coffree).

import { useEffect, useState } from 'react';
import { Xicara } from './Xicara.jsx';
import Icone from './Icone.jsx';

// No "npm run dev", abra com ?atualizacao para simular o download.
function simular(cb) {
  let pct = 0;
  cb({ fase: 'baixando', versao: '9.9.9', pct });
  const t = setInterval(() => {
    pct += 7;
    if (pct >= 100) {
      clearInterval(t);
      cb({ fase: 'pronta', versao: '9.9.9', pct: 100 });
    } else cb({ fase: 'baixando', versao: '9.9.9', pct });
  }, 400);
  return () => clearInterval(t);
}

export default function Atualizacao() {
  const [estado, setEstado] = useState(null);
  const [fechado, setFechado] = useState(null); // fase em que a pessoa fechou
  const [reiniciando, setReiniciando] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV && location.search.includes('atualizacao')) return simular(setEstado);
    const ponte = window.coffree;
    if (!ponte) return;
    ponte.estadoAtualizacao?.().then((e) => e && setEstado(e));
    return ponte.aoAtualizar(setEstado);
  }, []);

  if (!estado || fechado === estado.fase) return null;
  const pronta = estado.fase === 'pronta';

  const reiniciar = () => {
    setReiniciando(true);
    if (window.coffree) window.coffree.instalarAgora().then((ok) => ok || setReiniciando(false), () => setReiniciando(false));
    else setTimeout(() => setReiniciando(false), 1200); // simulação
  };

  return (
    <div className={'atualiza' + (pronta ? ' pronta' : '')} role="status" aria-live="polite">
      <Xicara tam={44} gira={!pronta || reiniciando} />
      <div className="atualiza-txt">
        {pronta ? (
          <>
            <b>Pronta! Reinicie quando quiser</b>
            <span>Versão {estado.versao}. Se preferir, ela entra sozinha quando você fechar o Coffree.</span>
            <div className="atualiza-acoes">
              <button className="btn pri sm" onClick={reiniciar} disabled={reiniciando}>
                {reiniciando ? 'Reiniciando…' : 'Reiniciar agora'}
              </button>
            </div>
          </>
        ) : (
          <>
            <b>Passando a versão nova…</b>
            <span>Versão {estado.versao} · {estado.pct || 0}%</span>
            <div className="atualiza-barra"><i style={{ width: (estado.pct || 0) + '%' }} /></div>
          </>
        )}
      </div>
      <button className="x" title="Fechar aviso" aria-label="Fechar aviso" onClick={() => setFechado(estado.fase)}>
        <Icone n="fechar" tam={16} />
      </button>
    </div>
  );
}

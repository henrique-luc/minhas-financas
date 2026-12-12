// Aviso no canto do app quando a cópia automática dos dados não pôde ser gravada
// (disco cheio, pasta sem permissão…). O erro vem do main.js pela ponte do
// preload.js; o mesmo aviso aparece em Ajustes → Seus dados.

import { useEffect, useState } from 'react';
import { useUI } from './contexto.jsx';
import Icone from './Icone.jsx';

// No "npm run dev", abra com ?falhacopia para ver o aviso.
const SIMULADA = { quando: Date.now(), motivo: 'O disco está cheio.' };

/** Última falha da cópia automática ({ quando, motivo }) ou null. */
export function useFalhaCopia() {
  const [falha, setFalha] = useState(null);
  useEffect(() => {
    if (import.meta.env.DEV && location.search.includes('falhacopia')) {
      setFalha(SIMULADA);
      return;
    }
    const ponte = window.coffree;
    if (!ponte || !ponte.aoFalharCopia) return;
    let vivo = true;
    ponte.infoApp().then((x) => vivo && x && x.falhaCopia && setFalha(x.falhaCopia), () => {});
    const parar = ponte.aoFalharCopia(setFalha);
    return () => {
      vivo = false;
      parar();
    };
  }, []);
  return falha;
}

export default function AvisoCopia() {
  const { tab, setTab } = useUI();
  const falha = useFalhaCopia();
  const [fechado, setFechado] = useState(null); // horário da falha que a pessoa fechou
  if (!falha || fechado === falha.quando || tab === 'cfg') return null;
  return (
    <div className="aviso-copia" role="alert">
      <div className="atualiza-txt">
        <b>Não consegui guardar a cópia dos seus dados</b>
        <span>{falha.motivo} Seus dados continuam no app, mas sem cópia nova.</span>
        <div className="atualiza-acoes">
          <button className="btn sm" onClick={() => setTab('cfg')}>Ver em Ajustes</button>
        </div>
      </div>
      <button className="x" title="Fechar aviso" aria-label="Fechar aviso" onClick={() => setFechado(falha.quando)}>
        <Icone n="fechar" tam={16} />
      </button>
    </div>
  );
}

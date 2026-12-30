// Aviso fixo no canto quando o app não consegue salvar (sem espaço, sem acesso…).
// Não tem botão de fechar: some sozinho quando volta a salvar.

import { useEffect, useRef } from 'react';
import { S, falhaSalvar, save, useDados } from '../lib/store.js';
import { useUI } from './contexto.jsx';
import { copiarTexto } from './comuns.jsx';
import { CELULAR } from '../config.js';

export default function AvisoSalvar() {
  useDados();
  const { toast } = useUI();
  const falha = falhaSalvar;
  const falhava = useRef(false);

  useEffect(() => {
    if (!falha) {
      if (falhava.current) toast('Voltou a salvar. Está tudo guardado.');
      falhava.current = false;
      return undefined;
    }
    falhava.current = true;
    const t = setInterval(save, 10000);
    return () => clearInterval(t);
  }, [falha, toast]);

  if (!falha) return null;
  const copiar = async () =>
    toast((await copiarTexto(JSON.stringify(S))) ? 'Backup copiado. Cole num arquivo de texto e guarde.' : 'Não consegui copiar o backup.');
  return (
    <div className="aviso-copia" role="alert">
      <div className="atualiza-txt">
        <b>Não estou conseguindo salvar</b>
        <span>{falha.cheio ? 'Acabou o espaço para guardar os dados.' : 'O ' + (CELULAR ? 'celular' : 'computador') + ' não deixou gravar os dados.'} O que você mudou agora some se fechar o Coffree.</span>
        <div className="atualiza-acoes">
          <button className="btn sm" onClick={() => save() || toast('Ainda não consegui salvar.')}>Tentar de novo</button>
          <button className="btn sm" onClick={copiar}>Copiar backup</button>
        </div>
      </div>
    </div>
  );
}

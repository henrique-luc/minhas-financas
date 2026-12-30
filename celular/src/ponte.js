// O que as telas do computador pedem ao programa (window.coffree) e que no celular é outra coisa.
// Só entra aqui o que existe no celular: o resto fica de fora, e aquelas telas já sabem viver sem.

import { Share } from '@capacitor/share';
import { abrirCopia, arquivoParaLevar, copias, guardarImagem, trocarPor } from './guardar.js';
import { lerCopia, temConteudo } from './arquivos.js';

/** A cópia mais nova que abre e tem alguma coisa dentro (para a tela "Ih, derramou") */
async function copiaBoa() {
  for (const c of await copias()) {
    const o = await abrirCopia(c.nome);
    if (temConteudo(o)) return { copia: { texto: JSON.stringify(o), quando: +new Date(c.dt + 'T' + (c.hora ? c.hora.replace('h', ':') : '00:00') + ':00'), lancamentos: o.tx.length }, guardado: true };
  }
  return { copia: null, guardado: false };
}

/** Abre a escolha de arquivos do celular. Devolve o texto dele, ou null. */
export function escolherArquivo() {
  return new Promise((pronto) => {
    const campo = document.createElement('input');
    const fim = (texto) => {
      campo.remove();
      pronto(texto);
    };
    campo.type = 'file';
    campo.hidden = true;
    campo.onchange = () => (campo.files[0] ? campo.files[0].text().then(fim, () => fim('')) : fim(null)); // não abriu = arquivo que não serve
    campo.oncancel = () => fim(null);
    document.body.append(campo); // fora da página, o iPhone às vezes esquece do campo e não devolve o arquivo
    campo.click();
  });
}

/** Manda um arquivo ou um texto pela janela do celular (WhatsApp, e-mail, arquivos…). false = não deu (desistir não é erro). */
export async function mandar({ arquivo, texto, titulo }) {
  try {
    await Share.share({ title: titulo, dialogTitle: titulo, ...(arquivo ? { files: [arquivo] } : { text: texto }) });
    return true;
  } catch (erro) {
    return /cancel|abort/i.test((erro && (erro.name + ' ' + erro.message)) || '');
  }
}

window.coffree = {
  copiaBoa,
  recuperado: () => {},
  /** Na tela que aparece quando os dados não abrem: escolher um arquivo guardado em outro lugar */
  restaurarCopia: async () => {
    const texto = await escolherArquivo();
    if (texto === null) return;
    if (!temConteudo(lerCopia(texto))) {
      window.alert('Este arquivo não é uma cópia do Coffree.');
      return;
    }
    trocarPor(texto.replace(/^\uFEFF/, ''));
    window.location.reload();
  },
  /** A cobrança em imagem vai direto para a conversa, sem copiar e colar */
  mandarImagem: async (nome, bytes, titulo) => mandar({ arquivo: await guardarImagem(nome, bytes), titulo }),
  mandarTexto: (texto, titulo) => mandar({ texto, titulo }),
};

export const mandarCopia = async (texto) => mandar({ arquivo: await arquivoParaLevar(texto), titulo: 'Cópia do Coffree' });

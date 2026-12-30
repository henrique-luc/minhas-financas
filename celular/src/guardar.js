// Onde ficam os dados no celular.
//
// O app lê e grava no localStorage, como no computador (src/lib/store.js). Só que o Android e o
// iPhone podem apagar o localStorage quando falta espaço. Por isso cada gravação vai também para
// um arquivo na pasta particular do app, que o sistema não apaga e que outros apps não abrem.
// Ao abrir, preparar() roda antes de qualquer tela e põe de volta o que for mais novo.
//
// Na mesma pasta ficam cópias: a do começo de cada dia e a de antes de trocar todos os dados.

import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { VAGAS, desembrulhar, embrulhar, escolher, lerCopia, lerNome, nomeDeAntes, nomeDoDia, nomeParaLevar, sobrando, temConteudo } from './arquivos.js';

const CHAVE = 'fin_v1'; // a mesma do store.js
const CHAVE_N = 'fin_v1_n';
const DADOS = 'dados/';
const COPIAS = 'copias/';
const onde = { directory: Directory.Library };
const escrever = (caminho, texto) => Filesystem.writeFile({ ...onde, path: caminho, data: texto, encoding: Encoding.UTF8, recursive: true });
const ler = (caminho) => Filesystem.readFile({ ...onde, path: caminho, encoding: Encoding.UTF8 }).then((r) => r.data, () => null);

let n = 0; // número da última gravação
let vaga = 0; // em qual dos dois arquivos vai a próxima
let pendente = null;
let espera = null;
let fila = Promise.resolve();

function doLocal(chave) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

/** Antes de abrir o app: deixa no localStorage a gravação mais nova que abre. Nunca falha. */
export async function preparar() {
  try {
    const local = { n: +doLocal(CHAVE_N) || 0, texto: doLocal(CHAVE) };
    if (local.texto && !lerCopia(local.texto)) await escrever(COPIAS + 'estragado.txt', local.texto).catch(() => {});
    const arquivos = (await Promise.all(VAGAS.map((v) => ler(DADOS + v)))).map(desembrulhar);
    const vale = escolher(local, arquivos);
    n = Math.max(local.n, ...arquivos.map((x) => (x ? x.n : 0)));
    if (!vale) return; // app novo, ou nada abre: o store.js sabe o que fazer
    vaga = arquivos.indexOf(vale) === 0 ? 1 : 0;
    if (vale !== local) {
      localStorage.setItem(CHAVE, vale.texto);
      localStorage.setItem(CHAVE_N, String(vale.n));
    }
    await copiaDoDia(vale.texto);
  } catch (erro) {
    console.error('Não consegui conferir os arquivos do app', erro);
  }
}

async function copiaDoDia(texto) {
  if (!temConteudo(lerCopia(texto))) return;
  const l = await nomes();
  if (l.includes(nomeDoDia())) return;
  await escrever(COPIAS + nomeDoDia(), texto);
  await limpar(l.concat(nomeDoDia()));
}

const nomes = () => Filesystem.readdir({ ...onde, path: COPIAS }).then((r) => r.files.map((f) => f.name), () => []);
const limpar = (l) => Promise.all(sobrando(l).map((nome) => Filesystem.deleteFile({ ...onde, path: COPIAS + nome }).catch(() => {})));

/**
 * Chamado a cada gravação do app. Junta as que vêm seguidas e grava logo depois. Se o localStorage
 * não aceitou os dados (cheio), ele fica com o número antigo: ao abrir, vale o arquivo.
 */
export function anotarGravacao(texto, noLocal) {
  n++;
  try {
    if (noLocal) localStorage.setItem(CHAVE_N, String(n));
  } catch {
    // fica com o número antigo, e vale o arquivo
  }
  pendente = embrulhar(n, texto);
  clearTimeout(espera);
  espera = setTimeout(gravarAgora, 300);
}

/** Grava o que estiver esperando (também quando o app sai da tela). Devolve uma Promise. */
export function gravarAgora() {
  clearTimeout(espera);
  if (pendente) {
    const conteudo = pendente;
    pendente = null;
    fila = fila.then(async () => {
      try {
        await escrever(DADOS + VAGAS[vaga], conteudo);
        vaga = 1 - vaga;
      } catch (erro) {
        if (!pendente) pendente = conteudo; // fica para a próxima; o localStorage já tem
        console.error('Não consegui gravar o arquivo do app', erro);
      }
    });
  }
  return fila;
}

/** O que está mesmo gravado no arquivo mais novo, para conferir depois de trazer os dados */
export async function gravado() {
  await gravarAgora();
  const l = (await Promise.all(VAGAS.map((v) => ler(DADOS + v)))).map(desembrulhar).filter(Boolean);
  const x = l.sort((a, b) => b.n - a.n)[0];
  return x ? lerCopia(x.texto) : null;
}

/** Troca os dados salvos sem passar pelo app (que vai recomeçar): valem como os mais novos */
export function trocarPor(texto) {
  localStorage.setItem(CHAVE, texto);
  localStorage.setItem(CHAVE_N, String(++n));
}

/** Guarda os dados de agora antes de trocar por outros. Se não der, não deixa trocar. */
export async function guardarAntes(texto) {
  if (!temConteudo(lerCopia(texto))) return;
  await escrever(COPIAS + nomeDeAntes(), texto);
  await limpar(await nomes());
}

/** As cópias guardadas aqui, da mais nova para a mais antiga */
export async function copias() {
  return (await nomes()).map(lerNome).filter(Boolean).sort((a, b) => (a.dt + a.hora < b.dt + b.hora ? 1 : -1));
}

export const abrirCopia = async (nome) => lerCopia(await ler(COPIAS + nome));

/** Põe os dados num arquivo que dá para mandar para fora do app. Devolve o endereço dele. */
export async function arquivoParaLevar(texto) {
  const r = await Filesystem.writeFile({ directory: Directory.Cache, path: nomeParaLevar(), data: texto, encoding: Encoding.UTF8 });
  return r.uri;
}

/** Uma imagem para mandar para fora do app (a cobrança). bytes: Uint8Array. Devolve o endereço dela. */
export async function guardarImagem(nome, bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const r = await Filesystem.writeFile({ directory: Directory.Cache, path: nome, data: btoa(s) });
  return r.uri;
}

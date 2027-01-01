// Cópias de segurança em arquivo (usado pelo main.js). Aqui não entra nada do
// Electron, só arquivos, para os testes automáticos conseguirem rodar.
//
// Na pasta "backups" ficam:
//  - financas-AAAA-MM-DD.json : a primeira cópia do dia (as 30 mais recentes);
//  - financas-ultimo.json : sempre a mais recente;
//  - financas-antes-da-X.Y.Z-AAAA-MM-DD.json : de antes de atualizar (10);
//  - financas-antes-de-zerar-AAAA-MM-DD.json : quando os dados ficaram vazios;
//  - financas-estragado-….json : dados que o app não conseguiu abrir (10).
//
// A segunda cópia (OneDrive, pendrive…) usa os mesmos nomes na pasta escolhida em
// Ajustes. Lá também pode haver financas-antes-de-ligar-AAAA-MM-DD.json: o que já
// estava na pasta (de outro computador, por exemplo) quando ela foi escolhida.

const path = require("path");
const fs = require("fs");

const DO_DIA = /^financas-\d{4}-\d{2}-\d{2}\.json$/;
const COPIA = /^financas-(ultimo|\d{4}-\d{2}-\d{2}|antes-d.+)\.json$/;
const ESTRAGADO = /^financas-estragado-.+\.json$/;

const dois = (n) => String(n).padStart(2, "0");
function dataDe(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// Lê o texto de uma cópia. Devolve os dados, ou null se não dá para usar.
function lerCopia(texto) {
  try {
    const o = JSON.parse(texto);
    const boa = o && Array.isArray(o.tx) && o.tx.every((t) => t && typeof t === "object");
    return boa ? o : null;
  } catch {
    return null;
  }
}

function temConteudo(o) {
  return ["tx", "assin", "dividas", "goals", "lista", "lembretes"].some((k) => Array.isArray(o[k]) && o[k].length > 0);
}

// Grava ao lado e só depois troca: se a luz cair no meio, o arquivo antigo continua inteiro.
function gravar(arquivo, texto) {
  const parcial = arquivo + ".parcial";
  fs.writeFileSync(parcial, texto, "utf8");
  fs.renameSync(parcial, arquivo);
}

function manterSo(pasta, padrao, n) {
  const l = fs
    .readdirSync(pasta)
    .filter((nome) => padrao.test(nome))
    .map((nome) => ({ nome, t: fs.statSync(path.join(pasta, nome)).mtimeMs }))
    .sort((a, b) => a.t - b.t);
  while (l.length > n) fs.unlinkSync(path.join(pasta, l.shift().nome));
}

// Guarda o texto que não abriu. Se ele já estiver guardado, não repete.
function guardarEstragado(pasta, texto, agora = new Date()) {
  const ja = fs.readdirSync(pasta).filter((nome) => ESTRAGADO.test(nome));
  if (ja.some((nome) => fs.readFileSync(path.join(pasta, nome), "utf8") === texto)) return;
  const hora = `${dois(agora.getHours())}h${dois(agora.getMinutes())}m${dois(agora.getSeconds())}`;
  gravar(path.join(pasta, `financas-estragado-${dataDe(agora)}-${hora}.json`), texto);
  manterSo(pasta, ESTRAGADO, 10);
}

// Cópia automática. Dados que não abrem nunca passam por cima de uma cópia boa.
function gravarCopias(pasta, texto, agora = new Date()) {
  const novo = lerCopia(texto);
  if (!novo) {
    guardarEstragado(pasta, texto, agora);
    return false;
  }
  const ultimo = path.join(pasta, "financas-ultimo.json");
  if (!temConteudo(novo) && fs.existsSync(ultimo)) {
    const antes = lerCopia(fs.readFileSync(ultimo, "utf8"));
    const guarda = path.join(pasta, `financas-antes-de-zerar-${dataDe(agora)}.json`);
    if (antes && temConteudo(antes) && !fs.existsSync(guarda)) fs.copyFileSync(ultimo, guarda);
  }
  gravar(ultimo, texto);
  const doDia = path.join(pasta, `financas-${dataDe(agora)}.json`);
  if (!fs.existsSync(doDia)) gravar(doDia, texto);

  const antigos = fs.readdirSync(pasta).filter((nome) => DO_DIA.test(nome)).sort();
  while (antigos.length > 30) fs.unlinkSync(path.join(pasta, antigos.shift()));
  return true;
}

// A cópia boa mais recente: { texto, quando, lancamentos }, ou null.
// Cópia sem nada dentro só vale se não houver outra.
function melhorCopia(pasta) {
  const l = fs
    .readdirSync(pasta)
    .filter((nome) => COPIA.test(nome))
    .map((nome) => ({ nome, quando: fs.statSync(path.join(pasta, nome)).mtimeMs }))
    .sort((a, b) => b.quando - a.quando);
  let vazia = null;
  for (const { nome, quando } of l) {
    let texto;
    try {
      texto = fs.readFileSync(path.join(pasta, nome), "utf8");
    } catch {
      continue; // arquivo em uso ou sem permissão: tenta o próximo
    }
    const o = lerCopia(texto);
    if (!o) continue;
    const copia = { texto, quando, lancamentos: o.tx.length, vazia: !temConteudo(o) };
    if (!copia.vazia) return copia;
    vazia = vazia || copia;
  }
  return vazia;
}

// ---------------------------------------------------------------------------
// Segunda cópia, numa pasta que a pessoa escolheu
// ---------------------------------------------------------------------------
const partes = (p) => p.split(/[\\/]+/).filter(Boolean);

// As cópias ficam sempre numa pasta "Coffree" dentro da escolhida.
function destinoDe(escolhida) {
  return /^coffree$/i.test(partes(escolhida).pop() || "") ? escolhida : path.join(escolhida, "Coffree");
}

// p é a pasta "dono" ou está dentro dela?
function dentroDe(p, dono) {
  const r = path.relative(dono, p);
  return !r || (!/^\.\.([\\/]|$)/.test(r) && !path.isAbsolute(r));
}

const NUVENS = [
  ["OneDrive", /^OneDrive([ -].*)?$/i],
  ["Google Drive", /^(Google ?Drive([ -].*)?|Meu Drive|My Drive)$/i],
  ["Dropbox", /^Dropbox([ -].*)?$/i],
  ["iCloud", /^(iCloud ?Drive|com~apple~CloudDocs)$/i],
];

// Onde a pasta fica, para a tela explicar: { tipo, servico, nome }.
// tipo: "nuvem", "disco" (pendrive ou outro disco), "rede" ou "aqui" (no mesmo disco dos dados).
function ondeFica(pasta, dados) {
  const l = partes(pasta);
  for (const [servico, padrao] of NUVENS) {
    const i = l.findIndex((x) => padrao.test(x));
    if (i >= 0) return { tipo: "nuvem", servico, nome: [servico, ...l.slice(i + 1)].join(" › ") };
  }
  if (/^[\\/]{2}/.test(pasta)) return { tipo: "rede", servico: null, nome: l.join(" › ") };
  if (/^[\\/]Volumes[\\/]/.test(pasta)) return { tipo: "disco", servico: null, nome: l.slice(1).join(" › ") };
  const letra = (p) => (/^[a-z]:/i.test(p) ? p[0].toLowerCase() : "");
  if (letra(pasta) !== letra(dados)) return { tipo: "disco", servico: null, nome: l.join(" › ") };
  return { tipo: "aqui", servico: null, nome: l.slice(-2).join(" › ") };
}

// Começa a usar a pasta: cria a "Coffree" dentro dela e já grava a primeira cópia.
// O que estava lá e é diferente fica guardado, para não se perder.
function ligarSegunda(destino, texto, agora = new Date()) {
  if (!fs.existsSync(destino)) fs.mkdirSync(destino);
  const ultimo = path.join(destino, "financas-ultimo.json");
  if (fs.existsSync(ultimo)) {
    const guarda = path.join(destino, `financas-antes-de-ligar-${dataDe(agora)}.json`);
    if (fs.readFileSync(ultimo, "utf8") !== texto && !fs.existsSync(guarda)) fs.copyFileSync(ultimo, guarda);
  }
  if (texto) return gravarCopias(destino, texto, agora);
  // Ainda sem dados: só confere se dá para gravar ali.
  const prova = path.join(destino, "financas-prova.parcial");
  fs.writeFileSync(prova, "", "utf8");
  fs.unlinkSync(prova);
  return false;
}

// Depois da primeira vez, a pasta nunca é criada de novo: se ela não está lá, o
// pendrive foi tirado (ou é outro). Devolve null, "disco" ou "pasta" (o que falta).
async function oQueFalta(destino) {
  const existe = (p) => fs.promises.stat(p).then((s) => s.isDirectory(), () => false);
  if (await existe(destino)) return null;
  const volume = /^[\\/]Volumes[\\/][^\\/]+/.exec(destino);
  return (await existe(volume ? volume[0] : path.parse(destino).root)) ? "pasta" : "disco";
}

module.exports = { dataDe, dentroDe, destinoDe, gravarCopias, guardarEstragado, lerCopia, ligarSegunda, melhorCopia, oQueFalta, ondeFica };

// Cópias de segurança em arquivo (usado pelo main.js). Aqui não entra nada do
// Electron, só arquivos, para os testes automáticos conseguirem rodar.
//
// Na pasta "backups" ficam:
//  - financas-AAAA-MM-DD.json : a primeira cópia do dia (as 30 mais recentes);
//  - financas-ultimo.json : sempre a mais recente;
//  - financas-antes-da-X.Y.Z-AAAA-MM-DD.json : de antes de atualizar (10);
//  - financas-antes-de-zerar-AAAA-MM-DD.json : quando os dados ficaram vazios;
//  - financas-estragado-….json : dados que o app não conseguiu abrir (10).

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
  return ["tx", "assin", "dividas", "goals", "lista"].some((k) => Array.isArray(o[k]) && o[k].length > 0);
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

module.exports = { dataDe, gravarCopias, guardarEstragado, lerCopia, melhorCopia };

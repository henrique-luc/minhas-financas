// Gera app/index.html (a versão LIMPA, sem dados pessoais) a partir do arquivo
// completo do app (financas.html).
//
// Uso:  node scripts/preparar-html.mjs financas.html
//
// O que este script faz com o HTML:
//  1. Troca os dados de exemplo/históricos embutidos (SEED) por um app vazio,
//     com categorias genéricas. Assim nenhum dado pessoal vai para o repositório
//     nem para o instalador.
//  2. Tira os botões "Copiar backup" / "Restaurar" do topo (o programa já salva
//     tudo sozinho e faz cópias automáticas).
//  3. Acrescenta, na página Ajustes, um quadro "Backup e dados" para quem
//     precisar trazer dados de outro lugar (por exemplo, da versão no navegador).
//  4. TRANCA as páginas que ainda não foram finalizadas (veja PAGINAS_BLOQUEADAS).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Páginas trancadas na versão distribuída. Elas aparecem no menu com um cadeado
// e avisam "em breve" ao clicar. Para liberar uma página, REMOVA o nome dela da
// lista, rode "npm.cmd run preparar" e publique uma nova versão.
// Nomes possíveis: "ano" (Ano), "metas" (Metas), "mae" (Dívidas), "lista" (Compras),
// "str" (Assinaturas), "cfg" (Ajustes).
const PAGINAS_BLOQUEADAS = ["ano", "metas", "mae", "lista"];

const origem = process.argv[2];
if (!origem) {
  console.error("Uso: node scripts/preparar-html.mjs caminho/do/financas.html");
  process.exit(1);
}

const pasta = path.dirname(fileURLToPath(import.meta.url));
const destino = path.join(pasta, "..", "app", "index.html");
let html = fs.readFileSync(origem, "utf8");

function trocar(antes, depois, descricao) {
  if (!html.includes(antes)) {
    console.error(`ERRO: não encontrei o trecho "${descricao}" no HTML. O app mudou? Avise quem mantém o projeto.`);
    process.exit(1);
  }
  html = html.replace(antes, () => depois);
}

// 1) Dados iniciais vazios
const categorias = [
  "Moradia", "Supermercado", "Combustível", "Restaurantes / Bares", "Assinaturas",
  "Luz", "Água", "Internet", "Telefone", "Seguro", "Saúde", "Educação", "Lazer",
  "Viagem", "Presentes", "Roupas", "Outros",
];
const seedVazio = { tx: [], cp: {}, cards: [], cats: categorias, mae: [], lista: [], str: [], proj: [] };
const achou = html.match(/var SEED=\{[\s\S]*?\};var K=/);
if (!achou) {
  console.error('ERRO: não encontrei os dados iniciais (var SEED=...).');
  process.exit(1);
}
html = html.replace(achou[0], () => "var SEED=" + JSON.stringify(seedVazio) + ";var K=");

// 2) Sem botões de backup no topo
trocar(
  '<div><button class="btn sm" onclick="bk()">Copiar backup</button> <button class="btn sm" onclick="rs()">Restaurar</button></div>',
  "<div></div>",
  "botões de backup do topo"
);

// 3) Quadro "Backup e dados" nos Ajustes
trocar(
  `onclick="addCat()">Adicionar</button></div></div>'}`,
  `onclick="addCat()">Adicionar</button></div></div>'+bkSec()}`,
  "fim da página de Ajustes"
);
trocar(
  "function viewCfg(){",
  `function bkSec(){return'<div class="sec"><h2>Backup e dados</h2><p class="mu hd">Tudo o que você faz fica salvo automaticamente neste computador, e o programa guarda uma cópia de segurança por dia. Use os botões abaixo só se precisar trazer seus dados de outro lugar (por exemplo, da versão no navegador) ou guardar uma cópia por conta própria.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" onclick="bk()">Copiar backup</button><button class="btn sm" onclick="rs()">Restaurar</button></div></div>'}
function viewCfg(){`,
  "início da função viewCfg"
);

// 4) Páginas trancadas
trocar(
  "function setTab(t){tab=t;render()}",
  "var LOCK=" + JSON.stringify(PAGINAS_BLOQUEADAS) + ";function setTab(t){if(LOCK.indexOf(t)>-1){toast('Esta página ainda está em desenvolvimento e será liberada em breve.');return}tab=t;render()}",
  "função setTab"
);
trocar("function render(){", "function render(){if(LOCK.indexOf(tab)>-1)tab='mes';", "início da função render");
trocar("(tab===t[0]?'on':'')", "(tab===t[0]?'on':'')+(LOCK.indexOf(t[0])>-1?' lk':'')", "classe dos botões das abas");
trocar("'+t[1]+'</button>'", String.raw`'+(LOCK.indexOf(t[0])>-1?'🔒 '+t[1].replace(/^\S+\s/,''):t[1])+'</button>'`, "texto dos botões das abas");
trocar("</style>", ".tabs button.lk{opacity:.55}\n</style>", "fim do CSS");

fs.writeFileSync(destino, html, "utf8");
console.log("Pronto: app/index.html gerado (" + Math.round(html.length / 1024) + " KB).");

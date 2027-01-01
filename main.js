// Processo principal do programa desktop "Coffree" (antes "Minhas Finanças").
//
// O que ele faz:
//  - abre a janela com o app (app/index.html);
//  - guarda os dados no próprio computador (o localStorage do programa fica na
//    pasta de dados do usuário, que NÃO é apagada quando o programa é atualizado);
//  - faz uma cópia de segurança automática por dia e, se a pessoa quiser, uma
//    segunda em outra pasta (OneDrive, pendrive…);
//  - verifica e instala atualizações sozinho (electron-updater);
//  - no Windows, lembra quem está há dias sem abrir o programa.

const { app, BrowserWindow, Menu, dialog, shell, session, ipcMain, Notification, clipboard, ClipboardItem, nativeImage, utilityProcess } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("path");
const fs = require("fs");
const copias = require("./copias.js");
const avisosAgenda = require("./avisos-agenda.js");

// Mesma chave usada em app/index.html (variável K). Se mudar lá, mude aqui.
const CHAVE = "fin_v1";

// Como o Windows abre o programa ao ligar, só para ver se precisa lembrar.
const ARG_LEMBRETE = "--lembrete";

let janela = null;
let aviso = null; // a notificação, guardada para não se perder antes do clique
let verificacaoManual = false;

// PASTA DE DADOS: o Electron escolhe a pasta pelo nome do programa. Até a 1.5 o
// nome era "Minhas Finanças"; na 2.0 virou "Coffree". Para não abrir vazio, a
// pasta continua sendo a antiga (é onde ficam o localStorage e os backups).
// NÃO MUDE este nome: quem já usa o programa perderia o acesso aos dados.
const PASTA_DADOS = "Minhas Finanças";
app.setPath("userData", path.join(app.getPath("appData"), PASTA_DADOS));

app.setAppUserModelId("com.minhasfinancas.app");

// ---------------------------------------------------------------------------
// Só permite abrir uma janela do programa por vez
// ---------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_e, argumentos) => {
    // O Windows abriu o programa só para o lembrete, mas ele já está aberto.
    if (argumentos.includes(ARG_LEMBRETE)) return;
    abrirOuFocar();
  });
  app.whenReady().then(() => (process.argv.includes(ARG_LEMBRETE) ? lembrar() : iniciar()));
  app.on("window-all-closed", () => app.quit());
}

let iniciado = false;
let recuperando = false; // a tela não conseguiu abrir os dados e espera a pessoa escolher
let falhaCopia = null; // { quando, motivo } da última cópia automática que deu erro
let pastaDoArquivo = null; // onde a pessoa salvou ou abriu um backup por último (nesta abertura do app)
let segunda = null; // segunda cópia: { pasta, ok (ms da última), falta, motivo }, ou null (desligada)

function abrirOuFocar() {
  if (!janela) {
    if (app.isReady()) iniciar();
    return;
  }
  if (janela.isMinimized()) janela.restore();
  janela.focus();
}

function iniciar() {
  if (iniciado) return;
  iniciado = true;
  if (aviso) aviso.close();

  // O app não precisa de câmera, microfone, localização etc.
  session.defaultSession.setPermissionRequestHandler((_wc, _permissao, resposta) => resposta(false));

  // Antes de qualquer cópia nova: guarda a da versão anterior.
  try {
    guardarCopiaDaVersaoAnterior();
  } catch (erro) {
    console.error("Cópia da versão anterior falhou:", erro);
  }

  segunda = lerSegunda();
  criarJanela();
  anotarUso();
  janela.on("focus", anotarUso);
  ligarLembreteNaPrimeiraVez();
  Menu.setApplicationMenu(montarMenu());
  iniciarAtualizacoes();

  // Cópia de segurança: pouco depois de abrir e a cada 6 horas.
  setTimeout(() => backupAutomatico().catch(console.error), 15000);
  setInterval(() => backupAutomatico().catch(console.error), 6 * 60 * 60 * 1000);
  // Segunda cópia que não saiu (sem o pendrive, por exemplo): sai quando ele for conectado.
  setInterval(() => tentarSegunda().catch(console.error), 60 * 1000);

  // O Chromium pode demorar minutos para gravar o localStorage no disco. Se o
  // programa for encerrado à força nesse meio-tempo, o que foi anotado se perde.
  setInterval(() => session.defaultSession.flushStorageData(), 10000);
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 760,
    minHeight: 600,
    title: "Coffree",
    backgroundColor: "#FBF5EC",
    show: false,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  janela.loadFile(path.join(__dirname, "app", "index.html"));

  // O Coffree foi pensado para a janela maximizada (barra lateral + cartões).
  janela.once("ready-to-show", () => {
    janela.maximize();
    janela.show();
  });

  // Links externos abrem no navegador, nunca dentro do programa.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  janela.webContents.on("will-navigate", (evento, url) => {
    if (!url.startsWith("file://")) {
      evento.preventDefault();
      shell.openExternal(url);
    }
  });

  // Ao fechar, faz o backup antes de sair.
  janela.on("close", async (evento) => {
    if (janela.__podeFechar) return;
    evento.preventDefault();
    try {
      await backupAutomatico();
    } catch (erro) {
      console.error("Backup ao fechar falhou:", erro);
    }
    session.defaultSession.flushStorageData();
    anotarUso();
    janela.__podeFechar = true;
    janela.close();
  });
  janela.on("closed", () => {
    janela = null;
  });
}

// ---------------------------------------------------------------------------
// Backups
// ---------------------------------------------------------------------------
function pastaBackups() {
  const pasta = path.join(app.getPath("userData"), "backups");
  fs.mkdirSync(pasta, { recursive: true });
  return pasta;
}

const dataHoje = () => copias.dataDe();

// Lê, como texto, os dados que o app guardou (o mesmo texto do "Copiar backup").
async function lerDados() {
  if (!janela || janela.isDestroyed()) return null;
  try {
    return await janela.webContents.executeJavaScript(`localStorage.getItem(${JSON.stringify(CHAVE)})`);
  } catch {
    return null;
  }
}

// Grava a última cópia e a do dia (veja os tipos de arquivo em copias.js).
async function backupAutomatico() {
  if (recuperando) return; // não troca uma cópia boa por dados que não abriram
  const dados = await lerDados();
  if (!dados) return;
  let falha = null;
  try {
    copias.gravarCopias(pastaBackups(), dados);
  } catch (erro) {
    falha = erro;
  }
  mudarFalhaCopia(falha && { quando: Date.now(), motivo: motivoDoErro(falha) });
  await gravarSegunda(dados); // mesmo se a primeira falhou: aí ela faz ainda mais falta
  if (falha) throw falha;
}

// ---------------------------------------------------------------------------
// Segunda cópia, na pasta que a pessoa escolheu em Ajustes (OneDrive, pendrive…).
// Um problema nela nunca atrapalha a cópia do computador.
//
// segunda-copia.json: { pasta, ok (ms da última que deu certo) }, ou null (desligada)
// ---------------------------------------------------------------------------
const arquivoSegunda = () => path.join(app.getPath("userData"), "segunda-copia.json");

function lerSegunda() {
  try {
    const s = JSON.parse(fs.readFileSync(arquivoSegunda(), "utf8"));
    return s && typeof s.pasta === "string" && s.pasta ? { pasta: s.pasta, ok: s.ok || null } : null;
  } catch {
    return null;
  }
}

function infoSegunda() {
  if (!segunda) return null;
  const { pasta, ok, falta, motivo } = segunda;
  return { ...copias.ondeFica(pasta, app.getPath("userData")), caminho: pasta, ok: ok || null, falta: falta || null, motivo: motivo || null };
}

function mudarSegunda(nova) {
  const antes = JSON.stringify(segunda);
  const salvo = (s) => s && JSON.stringify({ pasta: s.pasta, ok: s.ok || null });
  const gravar = salvo(nova) !== salvo(segunda);
  segunda = nova;
  try {
    if (gravar) fs.writeFileSync(arquivoSegunda(), salvo(nova) || "null", "utf8");
  } catch (erro) {
    console.error("Segunda cópia:", erro);
  }
  if (JSON.stringify(nova) !== antes && janela && !janela.isDestroyed()) janela.webContents.send("segunda-copia", infoSegunda());
}

// Devolve true se gravou.
async function gravarSegunda(dados) {
  if (!segunda || !copias.lerCopia(dados)) return false;
  const { pasta } = segunda;
  // Uma pasta de rede desligada pode demorar para responder: não espera mais de 4 segundos.
  const falta = await Promise.race([copias.oQueFalta(pasta), new Promise((r) => setTimeout(() => r("pasta"), 4000))]);
  if (!segunda || segunda.pasta !== pasta) return false; // trocou ou parou enquanto conferia
  if (falta) {
    mudarSegunda({ pasta, ok: segunda.ok, falta });
    return false;
  }
  try {
    copias.gravarCopias(pasta, dados);
  } catch (erro) {
    console.error("Segunda cópia:", erro);
    mudarSegunda({ pasta, ok: segunda.ok, motivo: motivoDoErro(erro) });
    return false;
  }
  mudarSegunda({ pasta, ok: Date.now() });
  return true;
}

// Só quando a última não saiu.
async function tentarSegunda() {
  if (!segunda || recuperando || !(segunda.falta || segunda.motivo)) return;
  const dados = await lerDados();
  if (dados) await gravarSegunda(dados);
}

async function escolherPastaSegunda() {
  const r = await dialog.showOpenDialog(janela, {
    title: "Onde guardar a segunda cópia",
    buttonLabel: "Usar esta pasta",
    defaultPath: segunda ? path.dirname(segunda.pasta) : process.env.OneDrive || app.getPath("home"),
    properties: ["openDirectory", "createDirectory"],
  });
  if (r.canceled || !r.filePaths[0]) return false;
  const pasta = copias.destinoDe(r.filePaths[0]);
  // A pasta do programa é apagada nas atualizações, e a dos dados já tem a primeira cópia.
  if ([app.getPath("userData"), path.dirname(process.execPath)].some((dono) => copias.dentroDe(pasta, dono))) {
    dialog.showMessageBox(janela, { type: "info", message: "Escolha outra pasta.", detail: "Esta é do próprio Coffree. Prefira o OneDrive, o Google Drive ou um pendrive." });
    return false;
  }
  const dados = await lerDados();
  try {
    copias.ligarSegunda(pasta, dados);
  } catch (erro) {
    dialog.showMessageBox(janela, { type: "error", message: "Não consegui gravar nesta pasta.", detail: motivoDoErro(erro) + " Nada mudou: escolha outra pasta ou tente de novo." });
    return false;
  }
  mudarSegunda({ pasta, ok: dados ? Date.now() : null });
  return true;
}

ipcMain.handle("escolher-pasta-copia", () => escolherPastaSegunda());
ipcMain.handle("tentar-segunda-copia", async () => {
  const dados = await lerDados();
  return dados ? gravarSegunda(dados) : false;
});
// Para de copiar; os arquivos que já estão na pasta continuam lá.
ipcMain.handle("parar-segunda-copia", () => {
  mudarSegunda(null);
  return true;
});

// Avisa a tela (canto do app e Ajustes) quando a cópia automática falha ou volta a funcionar.
function mudarFalhaCopia(falha) {
  if (!falha && !falhaCopia) return;
  falhaCopia = falha;
  if (janela && !janela.isDestroyed()) janela.webContents.send("falha-copia", falhaCopia);
}

function motivoDoErro(erro) {
  const codigo = erro && erro.code;
  if (codigo === "ENOSPC") return "O disco está cheio.";
  if (codigo === "EACCES" || codigo === "EPERM" || codigo === "EROFS") return "O computador não deixou gravar na pasta das cópias.";
  if (codigo === "EBUSY") return "Outro programa está usando a pasta das cópias.";
  return "Erro ao gravar o arquivo" + (codigo ? " (" + codigo + ")" : "") + ".";
}

// Cópia de antes de atualizar. Ao fechar ou clicar em "Reiniciar agora", a versão
// antiga grava financas-ultimo.json; só que a nova o troca 15 s depois de abrir.
// Por isso, na primeira vez que uma versão abre, ele é guardado com outro nome:
//  - financas-antes-da-X.Y.Z-AAAA-MM-DD.json (guardamos as 10 mais recentes).
let versaoAnterior = ""; // de qual versão veio, quando esta abre pela primeira vez (para o quadro de novidades)
function guardarCopiaDaVersaoAnterior() {
  const versao = app.getVersion();
  const marca = path.join(app.getPath("userData"), "ultima-versao.txt");
  let anterior = "";
  try {
    anterior = fs.readFileSync(marca, "utf8").trim();
  } catch {
    // primeira vez que o app anota a versão
  }
  if (anterior === versao) return;
  versaoAnterior = anterior;

  const pasta = pastaBackups();
  const ultimo = path.join(pasta, "financas-ultimo.json");
  if (fs.existsSync(ultimo)) {
    fs.copyFileSync(ultimo, path.join(pasta, `financas-antes-da-${versao}-${dataHoje()}.json`));
    const antigas = fs
      .readdirSync(pasta)
      .filter((nome) => /^financas-antes-da-.+\.json$/.test(nome))
      .map((nome) => ({ nome, t: fs.statSync(path.join(pasta, nome)).mtimeMs }))
      .sort((a, b) => a.t - b.t);
    while (antigas.length > 10) fs.unlinkSync(path.join(pasta, antigas.shift().nome));
  }
  fs.writeFileSync(marca, versao, "utf8"); // por último: se a cópia falhar, tenta de novo
}

async function exportarBackup() {
  const dados = await lerDados();
  if (!dados) {
    dialog.showMessageBox(janela, { type: "info", message: "Ainda não há dados para exportar." });
    return;
  }
  const r = await dialog.showSaveDialog(janela, {
    title: "Exportar backup",
    defaultPath: `financas-backup-${dataHoje()}.json`,
    filters: [{ name: "Backup", extensions: ["json"] }],
  });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, dados, "utf8");
  pastaDoArquivo = path.dirname(r.filePath);
  return true;
}

async function importarBackup() {
  const r = await dialog.showOpenDialog(janela, {
    title: "Importar backup",
    // Sem isto, o Electron abre sempre em Downloads.
    defaultPath: recuperando ? pastaBackups() : pastaDoArquivo || app.getPath("documents"),
    properties: ["openFile"],
    filters: [{ name: "Backup", extensions: ["json", "txt"] }],
  });
  if (r.canceled || !r.filePaths[0]) return;
  pastaDoArquivo = path.dirname(r.filePaths[0]);

  let texto;
  try {
    texto = fs.readFileSync(r.filePaths[0], "utf8").trim();
    if (!copias.lerCopia(texto)) throw new Error("formato inesperado");
  } catch {
    dialog.showMessageBox(janela, { type: "error", message: "Este arquivo não parece ser um backup do Coffree." });
    return;
  }

  const c = await dialog.showMessageBox(janela, {
    type: "warning",
    buttons: ["Importar", "Cancelar"],
    defaultId: 1,
    cancelId: 1,
    message: recuperando ? "Abrir o Coffree com os dados deste arquivo?" : "Importar este backup vai substituir os dados atuais.",
    detail: recuperando ? "As cópias continuam na pasta." : "Uma cópia dos dados atuais fica guardada na pasta de backups automáticos.",
  });
  if (c.response !== 0) return;

  await backupAutomatico(); // guarda o estado atual antes de substituir
  const antes = recuperando;
  recuperando = false; // a tela recarrega e, se este também não abrir, avisa de novo
  try {
    // Até a tela recarregar, nada mais grava: senão um salvamento atrasado passaria por cima do backup.
    await janela.webContents.executeJavaScript(
      `localStorage.setItem(${JSON.stringify(CHAVE)}, ${JSON.stringify(texto)}); Storage.prototype.setItem = () => {}; location.reload();`
    );
  } catch {
    recuperando = antes;
    dialog.showMessageBox(janela, { type: "error", message: "Não consegui gravar os dados deste backup.", detail: "Nada foi trocado. Confira se há espaço no disco. Ih, derramou. Tenta de novo?" });
  }
}

// ---------------------------------------------------------------------------
// Avisos ao ligar o computador (só no Windows): o que há na Agenda e, para quem
// está há dias sem abrir o programa, o convite para voltar.
//
// Fechado, o programa não avisa nada. Por isso o Windows o abre com "--lembrete"
// ao ligar o computador: ele confere a Agenda e a última vez de uso, sem abrir
// janela, e fecha sozinho (ou mostra a notificação, uma vez por dia).
//
// lembrete.json: { dias (0 = desligado), uso, aviso, exe (já registrado),
//   agenda (false = desligada; sem ele, ligada se "dias" não estiver desligado),
//   visto (último dia em que a Agenda avisou) }
// agenda.json: { l } = a lista que a tela montou (avisos-agenda.js)
// ---------------------------------------------------------------------------
function lerLembrete() {
  try {
    const l = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "lembrete.json"), "utf8"));
    return { dias: 7, ...l };
  } catch {
    return { dias: 7 };
  }
}

function mudarLembrete(mudancas) {
  try {
    const l = { ...lerLembrete(), ...mudancas };
    fs.writeFileSync(path.join(app.getPath("userData"), "lembrete.json"), JSON.stringify(l), "utf8");
  } catch (erro) {
    console.error("Lembrete:", erro);
  }
}

const agendaLigada = (l) => l.agenda ?? l.dias > 0;
const precisaLigar = (l) => l.dias > 0 || agendaLigada(l);

function lerAgenda() {
  try {
    return JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "agenda.json"), "utf8")).l;
  } catch {
    return [];
  }
}

function anotarUso() {
  mudarLembrete({ uso: Date.now() });
}

// Dias de calendário, para "ontem à noite" contar como 1.
function diasDesde(ms) {
  const dia = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((dia(new Date()) - dia(new Date(ms))) / 864e5);
}

function registrarLembrete(ligado) {
  if (process.platform !== "win32" || !app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: ligado, name: "Coffree", path: process.execPath, args: [ARG_LEMBRETE] });
  mudarLembrete({ exe: process.execPath });
}

// Só uma vez: se a pessoa desligar o Coffree nos aplicativos de inicialização do
// Windows, o programa não o liga de novo.
function ligarLembreteNaPrimeiraVez() {
  const l = lerLembrete();
  if (precisaLigar(l) && l.exe !== process.execPath) registrarLembrete(true);
}

// Mudou em Ajustes: o Windows só abre o programa ao ligar se algum dos dois avisos estiver ligado.
function acertarInicio(antes) {
  const agora = precisaLigar(lerLembrete());
  if (precisaLigar(antes) !== agora) registrarLembrete(agora);
}

function lembrar() {
  const l = lerLembrete();
  const passou = () => {
    const dias = l.dias && l.uso ? diasDesde(l.uso) : 0;
    return dias >= l.dias && dias > 0 && !(l.aviso > l.uso && diasDesde(l.aviso) < 3);
  };
  const hoje = dataHoje();
  const daAgenda = agendaLigada(l) && l.visto !== hoje ? avisosAgenda.textoDoAviso(lerAgenda(), hoje) : null;
  if ((!daAgenda && !passou()) || !Notification.isSupported()) {
    app.quit();
    return;
  }
  // Espera o Windows terminar de ligar. Se a pessoa abrir o programa antes, não avisa.
  setTimeout(() => {
    if (iniciado) return;
    const dias = diasDesde(l.uso);
    aviso = new Notification({
      ...(daAgenda || {
        title: `Faz ${dias} ${dias === 1 ? "dia" : "dias"} que você não abre o Coffree`,
        body: "Quer anotar os gastos desse tempo? Clique para abrir.",
      }),
      icon: path.join(__dirname, "build", "icon.png"),
    });
    aviso.on("click", abrirOuFocar);
    aviso.show();
    mudarLembrete(daAgenda ? { visto: hoje } : { aviso: Date.now() });
    // Continua em segundo plano por 1 hora, para o clique na notificação funcionar.
    // Depois disso ela sai da central de notificações, onde não abriria mais nada.
    setTimeout(() => {
      if (iniciado) return;
      aviso.close();
      setTimeout(() => iniciado || app.quit(), 2000);
    }, 60 * 60 * 1000);
  }, 20000);
}

ipcMain.handle("mudar-lembrete", (_e, dias) => {
  if (![0, 3, 7, 15, 30].includes(dias)) return false;
  const antes = lerLembrete();
  mudarLembrete({ dias, agenda: agendaLigada(antes) }); // desligar um não desliga o outro
  acertarInicio(antes);
  return true;
});
ipcMain.handle("mudar-aviso-agenda", (_e, ligado) => {
  const antes = lerLembrete();
  mudarLembrete({ agenda: ligado === true });
  acertarInicio(antes);
  return true;
});
// A lista do que vem por aí, montada pela tela. Só textos e datas, conferidos antes de guardar.
ipcMain.handle("guardar-agenda", (_e, lista) => {
  if (process.platform !== "win32") return false;
  try {
    fs.writeFileSync(path.join(app.getPath("userData"), "agenda.json"), JSON.stringify({ l: avisosAgenda.limpar(lista) }), "utf8");
    return true;
  } catch (erro) {
    console.error("Agenda:", erro);
    return false;
  }
});

// Pedidos da página Ajustes (veja preload.js). Nenhum deles recebe caminho
// de arquivo da tela: quem escolhe onde salvar ou o que abrir é sempre a
// janela do sistema.
ipcMain.handle("info-app", () => {
  let ultimaCopia = null;
  let copias = 0;
  try {
    const pasta = pastaBackups();
    const ultimo = path.join(pasta, "financas-ultimo.json");
    if (fs.existsSync(ultimo)) ultimaCopia = fs.statSync(ultimo).mtimeMs;
    copias = fs.readdirSync(pasta).filter((nome) => /^financas-\d{4}-\d{2}-\d{2}\.json$/.test(nome)).length;
  } catch {
    // sem pasta ainda
  }
  return { versao: app.getVersion(), anterior: versaoAnterior, instalado: app.isPackaged, ultimaCopia, copias, falhaCopia, segunda: infoSegunda(), lembrete: process.platform === "win32" ? lerLembrete().dias : null, avisoAgenda: agendaLigada(lerLembrete()) };
});
ipcMain.handle("salvar-copia", async () => {
  try {
    await backupAutomatico();
  } catch {
    // a falha já aparece na tela; o arquivo escolhido pela pessoa ainda pode dar certo
  }
  return exportarBackup();
});
ipcMain.handle("restaurar-copia", () => importarBackup());
// Os dados não abriram (ou sumiram): guarda o arquivo estragado e procura a última cópia boa.
ipcMain.handle("copia-boa", async () => {
  recuperando = true;
  let guardado = false;
  try {
    const texto = await lerDados();
    if (texto) {
      copias.guardarEstragado(pastaBackups(), texto);
      guardado = true;
    }
  } catch (erro) {
    console.error("Guardar o arquivo estragado falhou:", erro);
  }
  return { copia: copias.melhorCopia(pastaBackups()), guardado };
});
ipcMain.handle("recuperado", () => {
  recuperando = false;
});
ipcMain.handle("abrir-pasta-copias", () => shell.openPath(pastaBackups()));
ipcMain.handle("verificar-atualizacoes", () => verificarManual());
ipcMain.handle("salvar-planilha", async (_e, nome, texto) => {
  if (typeof texto !== "string" || texto.length > 50e6) return false;
  const base = path.basename(String(nome || "lancamentos.csv")).replace(/[^\w .()-]/g, "");
  const r = await dialog.showSaveDialog(janela, {
    title: "Exportar para planilha",
    defaultPath: base.endsWith(".csv") ? base : base + ".csv",
    filters: [{ name: "Planilha (CSV)", extensions: ["csv"] }],
  });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, texto, "utf8");
  return true;
});

// Comanda de cobrança: a tela só manda os bytes da imagem; aqui confere se é mesmo um PNG.
function pngDaTela(bytes, maximo = 20e6) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 8 || bytes.length > maximo) return null;
  const b = Buffer.from(bytes);
  return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? b : null;
}
ipcMain.handle("copiar-imagem", async (_e, bytes) => {
  const png = pngDaTela(bytes);
  if (!png || nativeImage.createFromBuffer(png).isEmpty()) return false;
  await clipboard.write([new ClipboardItem({ "image/png": new Blob([new Uint8Array(png)], { type: "image/png" }) })]);
  return true;
});
ipcMain.handle("salvar-imagem", async (_e, nome, bytes) => {
  const png = pngDaTela(bytes);
  if (!png) return false;
  const base = path.basename(String(nome || "comanda.png")).replace(/[^\w .()-]/g, "");
  const r = await dialog.showSaveDialog(janela, {
    title: "Salvar imagem",
    defaultPath: base.endsWith(".png") ? base : base + ".png",
    filters: [{ name: "Imagem (PNG)", extensions: ["png"] }],
  });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, png);
  return true;
});

// ---------------------------------------------------------------------------
// Ler o print de uma fatura (Importar)
//
// A tela manda só a imagem (PNG, em bytes) e recebe as palavras, com a posição de cada uma.
// Quem lê é o leitor.js, num processo à parte: a janela não trava e dá para cancelar.
// ---------------------------------------------------------------------------
let leitor = null;
let descanso = null;
let pedidos = 0;
const esperando = new Map(); // id do pedido -> quem espera a resposta

function fecharLeitor() {
  clearTimeout(descanso);
  const p = leitor;
  leitor = null;
  for (const responder of esperando.values()) responder(null);
  esperando.clear();
  if (p) p.kill();
}
function abrirLeitor() {
  if (leitor) return leitor;
  const p = utilityProcess.fork(path.join(__dirname, "leitor.js"), [], { serviceName: "Coffree: leitor de imagem" });
  p.on("message", ({ id, palavras, erro }) => {
    if (erro) console.error("Leitor de imagem:", erro);
    if (esperando.has(id)) esperando.get(id)(palavras || null);
    esperando.delete(id);
  });
  p.on("exit", () => {
    if (leitor === p) fecharLeitor();
  });
  leitor = p;
  return p;
}
ipcMain.handle("ler-imagem", (_e, bytes) => {
  const png = pngDaTela(bytes, 150e6); // uma foto ampliada, sem compactar, passa fácil de 20 MB
  if (!png) return null;
  clearTimeout(descanso);
  // Parado por 2 minutos, devolve a memória
  descanso = setTimeout(fecharLeitor, 2 * 60 * 1000);
  return new Promise((responder) => {
    const id = ++pedidos;
    esperando.set(id, responder);
    abrirLeitor().postMessage({ id, png });
  });
});
ipcMain.handle("parar-leitura", () => fecharLeitor());

// "Colar print": só a imagem que a pessoa copiou, e só quando ela clica no botão.
ipcMain.handle("imagem-copiada", async () => {
  for (const item of await clipboard.read()) {
    if (item.types.includes("image/png")) return new Uint8Array(await (await item.getType("image/png")).arrayBuffer());
  }
  return null;
});

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
const pedirAjuda = (qual) => janela && janela.webContents.send("abrir-ajuda", qual);

function montarMenu() {
  const modelo = [
    {
      label: "Arquivo",
      submenu: [
        { label: "Exportar backup…", click: exportarBackup },
        { label: "Importar backup…", click: importarBackup },
        { label: "Abrir pasta dos backups automáticos", click: () => shell.openPath(pastaBackups()) },
        { type: "separator" },
        { label: "Sair", role: "quit" },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { label: "Desfazer", role: "undo" },
        { label: "Refazer", role: "redo" },
        { type: "separator" },
        { label: "Recortar", role: "cut" },
        { label: "Copiar", role: "copy" },
        { label: "Colar", role: "paste" },
        { label: "Selecionar tudo", role: "selectAll" },
      ],
    },
    {
      label: "Exibir",
      submenu: [
        { label: "Aumentar zoom", role: "zoomIn" },
        { label: "Diminuir zoom", role: "zoomOut" },
        { label: "Tamanho normal", role: "resetZoom" },
        { type: "separator" },
        { label: "Tela cheia", role: "togglefullscreen" },
        ...(app.isPackaged ? [] : [{ type: "separator" }, { label: "Ferramentas de desenvolvedor", role: "toggleDevTools" }]),
      ],
    },
    {
      label: "Ajuda",
      submenu: [
        { label: "Primeiros passos", click: () => pedirAjuda("passos") },
        { label: "Novidades", click: () => pedirAjuda("novidades") },
        { type: "separator" },
        { label: "Verificar atualizações", click: verificarManual },
        {
          label: "Sobre",
          click: () =>
            dialog.showMessageBox(janela, {
              type: "info",
              title: "Sobre",
              message: "Coffree",
              detail: `Versão ${app.getVersion()}\nSeus dados ficam salvos neste computador.`,
            }),
        },
      ],
    },
  ];
  return Menu.buildFromTemplate(modelo);
}

// ---------------------------------------------------------------------------
// Atualização automática
//
// Funciona só no programa instalado (não em "npm start"). O endereço de onde
// vêm as atualizações está em package.json, em build.publish.
//
// No macOS a instalação automática exige que o programa seja assinado com um
// certificado pago da Apple. Como o programa não é assinado, no Mac ele apenas
// AVISA que há versão nova e abre a página de download.
// ---------------------------------------------------------------------------
const NO_MAC = process.platform === "darwin";
const PAGINA_DOWNLOAD = "https://github.com/henrique-luc/minhas-financas/releases/latest";
let versaoJaAvisada = null; // no Mac, avisa uma vez só por versão (a cada abertura)

autoUpdater.autoDownload = !NO_MAC; // Windows: baixa sozinho em segundo plano
autoUpdater.autoInstallOnAppQuit = !NO_MAC; // Windows: instala ao fechar, se você escolher "Depois"

// Aviso de atualização dentro do app (veja preload.js e src/ui/Atualizacao.jsx).
let estadoAtualizacao = null; // { fase, versao, pct }
function avisarTela(estado) {
  estadoAtualizacao = estado;
  if (janela && !janela.isDestroyed()) janela.webContents.send("atualizacao", estado);
}
ipcMain.handle("estado-atualizacao", () => estadoAtualizacao);
ipcMain.handle("instalar-agora", async () => {
  if (!estadoAtualizacao || estadoAtualizacao.fase !== "pronta") return false;
  try {
    await backupAutomatico();
  } catch (erro) {
    // Sem cópia, não atualiza.
    console.error(erro);
    dialog.showMessageBox(janela, {
      type: "error",
      message: "Não consegui guardar a cópia dos seus dados, então não atualizei.",
      detail: "Confira se há espaço no disco e tente de novo.",
    });
    return false;
  }
  session.defaultSession.flushStorageData();
  if (janela) janela.__podeFechar = true;
  autoUpdater.quitAndInstall();
  return true;
});

async function avisarVersaoNoMac(info) {
  if (!verificacaoManual && versaoJaAvisada === info.version) return;
  versaoJaAvisada = info.version;
  verificacaoManual = false;
  const r = await dialog.showMessageBox(janela, {
    type: "info",
    buttons: ["Baixar agora", "Depois"],
    defaultId: 0,
    cancelId: 1,
    title: "Nova versão disponível",
    message: `A versão ${info.version} do Coffree está disponível.`,
    detail:
      `Clique em "Baixar agora" para abrir a página de download. Baixe o arquivo que termina em ${process.arch === "arm64" ? "arm64.dmg" : "x64.dmg"} (o certo para este Mac), abra-o e arraste o programa para a pasta Aplicativos, substituindo o antigo. Seus dados não são afetados.`,
  });
  if (r.response === 0) shell.openExternal(PAGINA_DOWNLOAD);
}

autoUpdater.on("update-available", (info) => {
  if (NO_MAC) {
    avisarVersaoNoMac(info).catch(console.error);
    return;
  }
  // No Windows o aviso aparece dentro do app (xícara girando), não em diálogo.
  verificacaoManual = false;
  avisarTela({ fase: "baixando", versao: info.version, pct: 0 });
});

autoUpdater.on("download-progress", (p) => {
  if (NO_MAC || !estadoAtualizacao) return;
  avisarTela({ ...estadoAtualizacao, pct: Math.round(p.percent || 0) });
});

autoUpdater.on("update-not-available", () => {
  if (verificacaoManual) {
    dialog.showMessageBox(janela, { type: "info", message: "Você já está na versão mais recente." });
  }
  verificacaoManual = false;
});

autoUpdater.on("update-downloaded", (info) => {
  verificacaoManual = false;
  // O app mostra "Pronta! Reinicie quando quiser" com o botão "Reiniciar agora".
  // Se a pessoa não reiniciar, ela é instalada ao fechar o programa.
  avisarTela({ fase: "pronta", versao: info.version, pct: 100 });
});

autoUpdater.on("error", (erro) => {
  console.error("Erro na atualização:", erro);
  if (verificacaoManual) {
    dialog.showMessageBox(janela, {
      type: "error",
      message: "Não consegui verificar as atualizações agora.",
      detail: "Confira sua conexão com a internet e tente de novo mais tarde.",
    });
  }
  verificacaoManual = false;
});

function iniciarAtualizacoes() {
  if (!app.isPackaged) return;
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 10000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 4 * 60 * 60 * 1000);
}

function verificarManual() {
  if (!app.isPackaged) {
    dialog.showMessageBox(janela, { type: "info", message: "A verificação de atualizações só funciona no programa instalado." });
    return;
  }
  verificacaoManual = true;
  autoUpdater.checkForUpdates().catch(() => {});
}

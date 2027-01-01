// Ponte mínima entre o Electron e a tela (roda com sandbox e contextIsolation).
// Só expõe o aviso de atualização e os botões da página Ajustes. A tela nunca
// passa caminhos de arquivo: quem escolhe é sempre a janela do sistema.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("coffree", {
  // Recebe { fase: 'baixando' | 'pronta', versao, pct } sempre que algo muda.
  aoAtualizar: (cb) => {
    const ouvinte = (_e, dados) => cb(dados);
    ipcRenderer.on("atualizacao", ouvinte);
    return () => ipcRenderer.removeListener("atualizacao", ouvinte);
  },
  // Estado atual (caso a tela abra depois que o download começou).
  estadoAtualizacao: () => ipcRenderer.invoke("estado-atualizacao"),
  instalarAgora: () => ipcRenderer.invoke("instalar-agora"),
  // Recebe { quando, motivo } quando a cópia automática falha, e null quando volta a funcionar.
  aoFalharCopia: (cb) => {
    const ouvinte = (_e, dados) => cb(dados);
    ipcRenderer.on("falha-copia", ouvinte);
    return () => ipcRenderer.removeListener("falha-copia", ouvinte);
  },
  // Segunda cópia: recebe { tipo, servico, nome, caminho, ok, falta, motivo } quando muda, e null quando para.
  aoMudarSegundaCopia: (cb) => {
    const ouvinte = (_e, dados) => cb(dados);
    ipcRenderer.on("segunda-copia", ouvinte);
    return () => ipcRenderer.removeListener("segunda-copia", ouvinte);
  },
  escolherPastaCopia: () => ipcRenderer.invoke("escolher-pasta-copia"),
  tentarSegundaCopia: () => ipcRenderer.invoke("tentar-segunda-copia"),
  pararSegundaCopia: () => ipcRenderer.invoke("parar-segunda-copia"),
  // Menu Ajuda: recebe 'passos' ou 'novidades'.
  aoPedirAjuda: (cb) => {
    const ouvinte = (_e, qual) => cb(qual);
    ipcRenderer.on("abrir-ajuda", ouvinte);
    return () => ipcRenderer.removeListener("abrir-ajuda", ouvinte);
  },
  // Página Ajustes
  infoApp: () => ipcRenderer.invoke("info-app"),
  salvarCopia: () => ipcRenderer.invoke("salvar-copia"),
  restaurarCopia: () => ipcRenderer.invoke("restaurar-copia"),
  // Os dados não abriram: guarda o arquivo estragado e devolve { copia, guardado }.
  copiaBoa: () => ipcRenderer.invoke("copia-boa"),
  recuperado: () => ipcRenderer.invoke("recuperado"),
  abrirPastaCopias: () => ipcRenderer.invoke("abrir-pasta-copias"),
  mudarLembrete: (dias) => ipcRenderer.invoke("mudar-lembrete", dias),
  mudarAvisoAgenda: (ligado) => ipcRenderer.invoke("mudar-aviso-agenda", ligado),
  // Agenda: [{ de, dt, t, v }], o que o Windows avisa ao ligar o computador (avisos-agenda.js)
  guardarAgenda: (lista) => ipcRenderer.invoke("guardar-agenda", lista),
  verificarAtualizacoes: () => ipcRenderer.invoke("verificar-atualizacoes"),
  salvarPlanilha: (nome, texto) => ipcRenderer.invoke("salvar-planilha", nome, texto),
  // Comanda de cobrança: a imagem (PNG, em bytes) que a tela desenhou
  copiarImagem: (png) => ipcRenderer.invoke("copiar-imagem", png),
  salvarImagem: (nome, png) => ipcRenderer.invoke("salvar-imagem", nome, png),
  // Importar: a imagem (PNG, em bytes) vira [{ t, x, y, w, h, c }], ou null se não deu para ler
  lerImagem: (png) => ipcRenderer.invoke("ler-imagem", png),
  pararLeitura: () => ipcRenderer.invoke("parar-leitura"),
  imagemCopiada: () => ipcRenderer.invoke("imagem-copiada"),
});

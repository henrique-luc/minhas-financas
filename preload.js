// Ponte mínima entre o Electron e a tela (roda com sandbox e contextIsolation).
// Só expõe o aviso de atualização: nada de acesso a arquivos ou ao Node.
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
});

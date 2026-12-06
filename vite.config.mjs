// Configuração do Vite (a ferramenta que transforma o código React em app/).
//
//   npm run dev    -> abre o app no navegador, atualizando a cada mudança no código
//   npm run build  -> gera a pasta app/ que vai dentro do programa
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Política de segurança da página no programa instalado: só usa arquivos do
// próprio programa e NÃO consegue acessar a internet. Assim, mesmo que algum dia
// entre um código estranho no app, ele não teria como enviar seus dados para fora.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; " +
  "img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'";

function politicaDeSeguranca() {
  return {
    name: 'politica-de-seguranca',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
  };
}

export default defineConfig({
  plugins: [react(), politicaDeSeguranca()],
  base: './', // caminhos relativos: o programa abre o app direto do disco (file://)
  build: {
    outDir: 'app',
    emptyOutDir: true,
    target: 'chrome130', // o Chromium do Electron 33
  },
});

// Configuração do Vite para o app do celular (Android e iPhone). Gera celular/www, que o
// Capacitor põe dentro dos dois aplicativos.
//
//   npm --prefix celular run dev    -> abre no navegador, para ver as telas
//   npm --prefix celular run build  -> gera celular/www
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const aqui = fileURLToPath(new URL('.', import.meta.url));
const versao = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

// A mesma regra do computador: só usa arquivos do próprio app e não acessa a internet.
// O endereço capacitor:// é o do próprio app no iPhone.
const CSP =
  "default-src 'none'; script-src 'self' capacitor:; style-src 'self' capacitor:; font-src 'self' capacitor:; " +
  "img-src 'self' capacitor: data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";

export default defineConfig({
  root: aqui,
  base: './',
  define: { __VERSAO__: JSON.stringify(versao) },
  plugins: [
    react(),
    {
      name: 'politica-de-seguranca',
      apply: 'build',
      transformIndexHtml: (html) =>
        html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
    },
  ],
  // As contas e as janelas são as mesmas do computador (../src): um React só para as duas pastas.
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5199, strictPort: true, fs: { allow: ['..'] } },
  build: {
    outDir: 'www',
    emptyOutDir: true,
    target: ['chrome111', 'safari16.4'], // o mínimo está também em capacitor.config.json e no projeto do iPhone
    chunkSizeWarningLimit: 2000,
  },
});

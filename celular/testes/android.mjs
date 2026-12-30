// Abre o app num Android de verdade (emulador do GitHub) e usa como uma pessoa usaria: traz a cópia
// do computador, anota um gasto, fecha à força, perde a memória do navegador, atualiza o app.
// Se um número não bater, falha. As fotos ficam em celular/testes/fotos.
//   node celular/testes/android.mjs <app-debug.apk> <app-release.apk>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { SOBRA, dadosDeMentira } from './dados.mjs';

const [debug, release] = process.argv.slice(2);
const APP = 'app.coffree.celular.teste';
const FOTOS = new URL('./fotos/', import.meta.url);
mkdirSync(FOTOS, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 64e6 });
const sh = (c) => adb('shell', c).toString().trim();
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const foto = (nome) => writeFileSync(new URL('android-' + nome + '.png', FOTOS), adb('exec-out', 'screencap', '-p'));
const ate = async (o, f, vezes = 40) => {
  for (let i = 0; i < vezes; i++) {
    const r = await Promise.resolve().then(f).catch(() => null);
    if (r) return r;
    await esp(500);
  }
  foto('parou');
  throw new Error('Não aconteceu: ' + o);
};

/** Fala com a página pelo mesmo caminho do Chrome (só existe no app de teste) */
let pagina;
async function conectar() {
  const pid = await ate('o app abrir', () => sh('pidof ' + APP));
  adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid);
  const alvo = await ate('a página responder', async () => (await (await fetch('http://localhost:9222/json')).json()).find((x) => x.type === 'page'));
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  const espera = new Map();
  let n = 0;
  ws.onmessage = (e) => {
    const r = JSON.parse(e.data);
    espera.get(r.id)?.(r.result);
    espera.delete(r.id);
  };
  pagina = async (codigo) => {
    const r = await new Promise((ok) => {
      espera.set(++n, ok);
      ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async () => { ${codigo} })()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
}
const texto = () => pagina('return document.body.innerText');
const mostra = (t) => ate('aparecer “' + t + '”', async () => (await texto()).replace(/\u00a0/g, ' ').includes(t));
/** Toca com o dedo, no lugar em que o botão está na tela (e não por dentro da página) */
async function tocar(nome, dentro = 'body') {
  const [x, y] = await ate('ter o botão “' + nome + '”', () => pagina(`
    const l = [...document.querySelector('${dentro}').querySelectorAll('button, label, input')].filter((b) => b.getClientRects().length && ((b.getAttribute('aria-label') || '') + ' ' + b.textContent).includes(${JSON.stringify(nome)}));
    if (!l.length) return null;
    l[0].scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 250));
    const r = l[0].getBoundingClientRect();
    return [(r.x + r.width / 2) * devicePixelRatio, (r.y + r.height / 2) * devicePixelRatio]`));
  sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
  await esp(700);
}
const abrir = async () => {
  sh(`am start -W -n ${APP}/app.coffree.celular.MainActivity`);
  await conectar();
};
const fechar = () => sh('am force-stop ' + APP);
const salvos = () => pagina(`return JSON.parse(localStorage.getItem('fin_v1')).tx.length`);
/** O texto que está na tela do Android, de qualquer app */
const naTela = async (t) => {
  sh('uiautomator dump /sdcard/tela.xml');
  const xml = sh('cat /sdcard/tela.xml');
  const no = xml.split('<node').find((x) => x.includes(t));
  const m = no && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(no);
  return m && [(+m[1] + +m[3]) / 2, (+m[2] + +m[4]) / 2];
};

sh('settings put system user_rotation 0');
adb('install', '-r', '-g', debug);

// 1. A primeira vez: traz a cópia do computador pela janela de arquivos do Android
const copia = new URL('coffree-teste.json', FOTOS);
writeFileSync(copia, JSON.stringify(dadosDeMentira()));
adb('push', copia.pathname, '/sdcard/Download/coffree-teste.json');
sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/coffree-teste.json');
await abrir();
await mostra('Começar do zero');
await esp(3500);
foto('1-comecar');
await tocar('Trazer do computador');
await tocar('Escolher a cópia');
await esp(2500);
foto('2-escolher-arquivo');
const [ax, ay] = await ate('achar o arquivo na janela do Android', () => naTela('coffree-teste.json'), 12);
sh(`input tap ${ax} ${ay}`);
await mostra('Chegou tudo');
foto('3-chegou');
await tocar('Está igual, começar');
await mostra(SOBRA);
await esp(600);
foto('4-mes');

// 2. Anota um gasto com o teclado do celular
await tocar('Anotar', '.c-bar');
await pagina(`document.querySelector('.c-valor input').focus()`);
await tocar('', '.c-valor');
sh('input text 25');
await esp(900);
foto('5-teclado');
const salvar = await pagina(`const b = [...document.querySelectorAll('.c-tela button')].find((x) => x.textContent === 'Salvar').getBoundingClientRect(); return [b.bottom, innerHeight]`);
assert.ok(salvar[0] <= salvar[1] + 1, 'o Salvar ficou atrás do teclado: ' + salvar);
await pagina(`const i = document.querySelectorAll('.c-tela .fl input')[0]; i.scrollIntoView({ block: 'center' }); i.focus()`);
sh('input text Padaria');
await esp(400);
sh('input keyevent 4'); // o voltar fecha só o teclado
await esp(700);
await tocar('Pix', '.c-tela');
await tocar('Salvar', '.c-tela');
await mostra('R$ 2.357,50');
foto('6-anotado');
assert.equal(await salvos(), 7);

// 3. O voltar do Android: fecha a janela, volta para o Mês, sai do app
await tocar('Mais', '.c-bar');
await tocar('Dívidas', '.c-rl');
sh('input keyevent 4');
await mostra('Celular e computador');
sh('input keyevent 4');
await mostra('Sobra do mês');
sh('input keyevent 4');
await esp(1200);
assert.ok(!sh('dumpsys activity activities | grep -E "ResumedActivity"').includes(APP), 'o voltar não saiu do app');

// 4. Fecha à força e apaga a memória do navegador, como o Android faz quando falta espaço
await esp(800);
fechar();
sh(`run-as ${APP} rm -rf "app_webview/Default/Local Storage"`);
await abrir();
await mostra('R$ 2.357,50');
assert.equal(await salvos(), 7, 'os dados não voltaram do arquivo');
foto('7-voltou');

// 5. Manda uma cópia: tem de abrir a janela de compartilhar
await tocar('Mais', '.c-bar');
await tocar('Celular e computador', '.c-rl');
await mostra('Cópias guardadas aqui');
await tocar('Mandar uma cópia');
await esp(2500);
foto('8-mandar');
assert.match(sh('dumpsys activity activities | grep -E "ResumedActivity"'), /Chooser|Resolver|intentresolver/i);
sh('input keyevent 4');
await esp(800);

// 6. Tema escuro do celular
await tocar('Mais', '.c-bar');
await tocar('Tema', '.c-rl');
await tocar('O do celular', '.c-folha');
sh('cmd uimode night yes');
await esp(1500);
await tocar('Mês', '.c-bar');
await esp(600);
foto('9-escuro');
assert.equal(await pagina(`return document.documentElement.dataset.tema`), 'escuro');

// 7. Atualiza para o app que vai para o celular (menor e sem as ferramentas de teste): os dados ficam
fechar();
adb('logcat', '-c');
adb('install', '-r', release);
sh(`am start -W -n ${APP}/app.coffree.celular.MainActivity`);
await ate('o app atualizado mostrar os dados', () => naTela('2.357,50'));
foto('10-atualizado');
assert.doesNotMatch(adb('logcat', '-d', '-s', 'AndroidRuntime:E').toString(), /FATAL EXCEPTION/);
console.log('Android: tudo certo.');
process.exit(0);

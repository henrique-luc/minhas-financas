// Abre o app num Android de verdade (emulador do GitHub) e usa como uma pessoa usaria: traz a cópia
// do computador, anota um gasto, fecha à força, perde a memória do navegador, atualiza o app.
// Se um número não bater, falha. Uma parte que falha não impede as outras: no fim sai a lista do que
// não deu certo. As fotos ficam em celular/testes/fotos.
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
/** Onde a página começa na tela: nos aparelhos com o navegador interno antigo, só abaixo do relógio */
let alto = 0;
/** Toca com o dedo, no lugar em que o botão está na tela (e não por dentro da página) */
async function tocar(nome, dentro = 'body') {
  const [x, y] = await ate('ter o botão “' + nome + '”', () => pagina(`
    const l = [...document.querySelector('${dentro}').querySelectorAll('button, label, input')].filter((b) => b.getClientRects().length && ((b.getAttribute('aria-label') || '') + ' ' + b.textContent).includes(${JSON.stringify(nome)}));
    if (!l.length) return null;
    l[0].scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 250));
    const r = l[0].getBoundingClientRect();
    return [(r.x + r.width / 2) * devicePixelRatio, (r.y + r.height / 2) * devicePixelRatio]`));
  sh(`input tap ${Math.round(x)} ${Math.round(y + alto)}`);
  await esp(700);
}
const abrir = async () => {
  sh(`am start -W -n ${APP}/app.coffree.celular.MainActivity`);
  await conectar();
};
const fechar = () => sh('am force-stop ' + APP);
const salvos = () => pagina(`return JSON.parse(localStorage.getItem('fin_v1')).tx.length`);
/** Os cantos [x1, y1, x2, y2] do que tem este texto (ou este tipo) na tela do Android, de qualquer app */
const cantos = async (t) => {
  sh('rm -f /sdcard/tela.xml; uiautomator dump /sdcard/tela.xml');
  const no = sh('cat /sdcard/tela.xml').split('<node').find((x) => x.includes(t));
  const m = no && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(no);
  return m && m.slice(1).map(Number);
};
const naTela = async (t) => {
  const c = await cantos(t);
  return c && [Math.round((c[0] + c[2]) / 2), Math.round((c[1] + c[3]) / 2)];
};
const tocarNaTela = async (t, vezes) => {
  const [x, y] = await ate('achar “' + t + '” na tela do Android', () => naTela(t), vezes);
  sh(`input tap ${x} ${y}`);
  await esp(1500);
};
const naFrente = () => sh('dumpsys activity activities | grep -E "ResumedActivity" || true');
const comTeclado = () => /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown || true'));

const falhas = [];
process.on('uncaughtException', (erro) => {
  foto('parou');
  console.error(erro);
  process.exit(1);
});
async function parte(nome, f) {
  try {
    await f();
    console.log('ok:', nome);
  } catch (erro) {
    foto('parou-' + falhas.length);
    falhas.push(nome + ': ' + erro.message);
    console.log('FALHOU:', nome, '\n ', erro.message, '\n ', naFrente());
    // Recomeça do Mês, para a próxima parte não herdar a tela desta
    fechar();
    await abrir().catch(() => {});
    await esp(3000);
  }
}

sh('settings put system user_rotation 0');
sh('settings put secure show_ime_with_hard_keyboard 1'); // o teclado da tela aparece, como num celular
console.log(sh('dumpsys webviewupdate | grep "Current WebView package" || true'));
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
alto = (await ate('achar a página na tela', () => cantos('android.webkit.WebView')))[1];
console.log('A página começa em', alto);
await parte('trazer a cópia do computador', async () => {
  await tocar('Trazer do computador');
  await tocar('Escolher a cópia');
  await ate('abrir a janela de arquivos', () => naFrente().includes('documentsui'));
  await esp(2500);
  foto('2-escolher-arquivo');
  const arquivo = 'text="coffree-teste.json"'; // o nome, e não o botão de ampliar, que também fala o nome
  if (!(await naTela(arquivo).catch(() => null))) {
    // Não está em "Recentes": vai pela pasta Downloads
    await tocarNaTela('content-desc="Show roots"');
    await tocarNaTela('text="Downloads"');
  }
  await tocarNaTela(arquivo);
  await mostra('Chegou tudo');
  foto('3-chegou');
  await tocar('Está igual, começar');
  await mostra(SOBRA);
  await esp(600);
  foto('4-mes');
});
if (falhas.length) {
  // As outras partes precisam dos dados
  await pagina(`localStorage.setItem('fin_v1', ${JSON.stringify(JSON.stringify(dadosDeMentira()))}); localStorage.setItem('fin_v1_n', '5000'); setTimeout(() => location.reload(), 100)`);
  await esp(4000);
  await mostra(SOBRA);
}

// 2. Anota um gasto com o teclado do celular
await parte('anotar um gasto com o teclado', async () => {
  await tocar('Anotar', '.c-bar');
  await pagina(`document.querySelector('.c-valor input').focus()`);
  await tocar('', '.c-valor');
  sh('input text 25');
  await esp(900);
  foto('5-teclado');
  assert.ok(comTeclado(), 'o teclado não abriu');
  const salvar = await pagina(`const b = [...document.querySelectorAll('.c-tela button')].find((x) => x.textContent === 'Salvar').getBoundingClientRect(); return [b.bottom, innerHeight]`);
  assert.ok(salvar[0] <= salvar[1] + 1, 'o Salvar ficou atrás do teclado: ' + salvar);
  await pagina(`const i = document.querySelectorAll('.c-tela .fl input')[0]; i.scrollIntoView({ block: 'center' }); i.focus()`);
  sh('input text Padaria');
  await esp(400);
  if (comTeclado()) sh('input keyevent 4'); // o voltar fecha só o teclado
  await esp(700);
  foto('5-preenchido');
  await tocar('Pix', '.c-tela');
  await tocar('Salvar', '.c-tela');
  await mostra('R$ 2.357,50');
  foto('6-anotado');
  assert.equal(await salvos(), 7);
});
const antes = { n: await salvos(), sobra: /Sobra do mês\s*(R\$\s[\d.,]+)/.exec(await texto())[1].replace(/\s/, ' ') };
console.log('Antes de fechar:', antes.n, antes.sobra);

// 3. O voltar do Android: fecha a janela, volta para o Mês, sai do app
await parte('o voltar do Android', async () => {
  await tocar('Mais', '.c-bar');
  await tocar('Dívidas', '.c-rl');
  sh('input keyevent 4');
  await mostra('Celular e computador');
  sh('input keyevent 4');
  await mostra('Sobra do mês');
  sh('input keyevent 4');
  await esp(1200);
  assert.ok(!sh('dumpsys activity activities | grep -E "ResumedActivity"').includes(APP), 'o voltar não saiu do app');
});

// 4. Fecha à força e apaga a memória do navegador, como o Android faz quando falta espaço
await parte('os dados voltam do arquivo', async () => {
  await esp(800);
  fechar();
  sh(`run-as ${APP} rm -rf "app_webview/Default/Local Storage"`);
  await abrir();
  await mostra(antes.sobra);
  assert.equal(await salvos(), antes.n, 'os dados não voltaram do arquivo');
  foto('7-voltou');
});

// 5. Manda uma cópia: tem de abrir a janela de compartilhar
await parte('mandar uma cópia', async () => {
  await tocar('Mais', '.c-bar');
  await tocar('Celular e computador', '.c-rl');
  await mostra('Cópias guardadas aqui');
  await tocar('Mandar uma cópia');
  await esp(2500);
  foto('8-mandar');
  assert.match(sh('dumpsys activity activities | grep -E "ResumedActivity"'), /Chooser|Resolver|intentresolver/i);
  sh('input keyevent 4');
  await esp(800);
});

// 6. Tema escuro do celular
await parte('tema escuro do celular', async () => {
  await tocar('Mais', '.c-bar');
  await tocar('Tema', '.c-rl');
  await tocar('O do celular', '.c-folha');
  sh('cmd uimode night yes');
  await esp(1500);
  await tocar('Mês', '.c-bar');
  await esp(600);
  foto('9-escuro');
  assert.equal(await pagina(`return document.documentElement.dataset.tema`), 'escuro');
});

// 7. Atualiza para o app que vai para o celular (menor e sem as ferramentas de teste): os dados ficam
await parte('atualizar o app sem perder os dados', async () => {
  fechar();
  adb('logcat', '-c');
  adb('install', '-r', release);
  sh(`am start -W -n ${APP}/app.coffree.celular.MainActivity`);
  await ate('o app atualizado mostrar os dados', () => naTela(antes.sobra.slice(3)));
  foto('10-atualizado');
  assert.doesNotMatch(adb('logcat', '-d', '-s', 'AndroidRuntime:E').toString(), /FATAL EXCEPTION/);
});

console.log(falhas.length ? 'Não deu certo:\n- ' + falhas.join('\n- ') : 'Android: tudo certo.');
process.exit(falhas.length ? 1 : 0);

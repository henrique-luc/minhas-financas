// Teste de ponta a ponta da atualização, com o programa INSTALADO e dados de mentira.
// Só roda numa máquina do GitHub: ele instala o Coffree e escreve na pasta de dados de quem o executa.
//   velho/  = instalador da versão publicada     novo1/, novo2/ = versões de teste, montadas na hora
const { spawn, spawnSync, execFileSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LOCAL = process.env.COFFREE_TESTE_LOCAL; // ensaio: "electron|arquivo.cjs", com outra pasta de dados
if (process.env.GITHUB_ACTIONS !== 'true' && !LOCAL) {
  console.error('Este teste só roda no GitHub: ele instala o programa e escreve na pasta de dados.');
  process.exit(1);
}
const WIN = process.platform === 'win32';
const PORTA = 9333;
const DADOS = process.env.COFFREE_TESTE_DADOS || (WIN ? path.join(process.env.APPDATA, 'Minhas Finanças') : path.join(os.homedir(), 'Library', 'Application Support', 'Minhas Finanças'));
const FOTOS = path.join(process.cwd(), 'fotos');
fs.mkdirSync(FOTOS, { recursive: true });

const esp = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
const diz = (t) => console.log(t);
function confere(nome, ok, extra = '') {
  if (!ok) falhas++;
  console.log((ok ? '  ok    ' : '  FALHA ') + nome + (extra === '' ? '' : ' | ' + extra));
}
async function ate(nome, seg, f) {
  const fim = Date.now() + seg * 1000;
  while (Date.now() < fim) {
    const r = await f().catch(() => null);
    if (r) return r;
    await esp(700);
  }
  throw new Error('Passou do tempo: ' + nome);
}
const ps = (c) => spawnSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).stdout.trim();
const rodando = () => (WIN ? execFileSync('tasklist', ['/FI', 'IMAGENAME eq Coffree.exe', '/NH'], { encoding: 'utf8' }).includes('Coffree.exe') : spawnSync('pgrep', ['-x', 'Coffree']).status === 0);

// Abre o programa e conversa com a tela dele
async function abrir(exe, args = []) {
  const p = spawn(exe, [...args, '--remote-debugging-port=' + PORTA, '--remote-allow-origins=*'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = '';
  p.stdout.on('data', (d) => (saida += d));
  p.stderr.on('data', (d) => (saida += d));
  const fim = new Promise((r) => p.on('exit', (c) => r(c)));
  const alvo = await ate('abrir a janela', 60, async () => (await (await fetch('http://127.0.0.1:' + PORTA + '/json/list')).json()).find((t) => t.type === 'page' && t.url.startsWith('file:'))).catch((e) => {
    console.log(saida.slice(0, 1500));
    throw e;
  });
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = () => x(new Error('sem conversa com a tela')))));
  let n = 0;
  const espera = new Map();
  ws.onmessage = (m) => {
    const o = JSON.parse(m.data);
    if (espera.has(o.id)) (espera.get(o.id)(o), espera.delete(o.id));
  };
  const manda = (method, params = {}) => new Promise((r) => { const id = ++n; espera.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (c) => {
    const o = await Promise.race([manda('Runtime.evaluate', { expression: '(async()=>{' + c + '})()', awaitPromise: true, returnByValue: true, userGesture: true }), esp(20000).then(() => ({ result: { exceptionDetails: 'demorou' } }))]);
    if (o.error || o.result.exceptionDetails) throw new Error(JSON.stringify(o.error || o.result.exceptionDetails).slice(0, 300));
    return o.result.result.value;
  };
  const foto = async (nome) => {
    const o = await Promise.race([manda('Page.captureScreenshot', { format: 'png' }), esp(8000)]);
    if (o?.result?.data) fs.writeFileSync(path.join(FOTOS, nome + '.png'), Buffer.from(o.result.data, 'base64'));
  };
  await ate('a tela aparecer', 30, () => js('return !!document.querySelector("main")&&!!window.coffree'));
  await esp(1500);
  return {
    js, foto, fim,
    fechar: async () => {
      // Como a pessoa fecha: X no Windows, Sair no Mac. (No ensaio, pela página, que não faz a cópia.)
      if (LOCAL) js('window.close()').catch(() => {});
      else if (WIN) spawnSync('taskkill', ['/PID', String(p.pid)]);
      else p.kill('SIGTERM');
      const c = await Promise.race([fim, esp(20000).then(() => 'não fechou')]);
      ws.close();
      if (c === 'não fechou') throw new Error('O programa não fechou');
      await esp(800);
      return c;
    },
  };
}

function dadosDeMentira() {
  const tx = [];
  const hoje = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 5);
    const m = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    tx.push({ id: 'e' + i, k: 'in', v: 3000, date: m + '-05', m, d: 'Salário', c: '', pay: '', par: '', paid: false });
    for (let j = 0; j < 40; j++) tx.push({ id: 'g' + i + '-' + j, k: j % 5 ? 'var' : 'fixo', v: 10 + j + 0.35, date: m + '-' + String(1 + (j % 27)).padStart(2, '0'), m, d: 'Compra ação nº ' + j, c: ['Supermercado', 'Lazer', 'Transporte'][j % 3], pay: j % 2 ? 'Pix' : 'Banco Azul', par: '', paid: false });
  }
  const mm = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  return { tx, cards: [{ n: 'Banco Azul', c: '#1f57d6', vc: 10, cl: 3 }], goals: [], subs: [], debts: [], tema: 'escuro', gasPerg: 1, coado: '2099-12', carimbo: '2099-12', ab: { [mm + '|Ana']: [] }, pessoas: ['Ana', 'Bia', 'Caio'] };
}

const LE = 'return localStorage.getItem("fin_v1")';
async function retrato(a) {
  const info = await a.js('return await window.coffree.infoApp()');
  return { texto: await a.js(LE), tela: await a.js('return document.querySelector(".hero .big")?.textContent'), tema: await a.js('return document.documentElement.dataset.tema||document.documentElement.className||getComputedStyle(document.body).backgroundColor'), versao: info.versao, lembrete: info.lembrete, motor: await a.js('return navigator.userAgent.match(/Electron\\/[\\d.]+/)?.[0]||navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]') };
}
function compara(antes, depois, versao, motor) {
  confere('versão ' + versao, depois.versao === versao, depois.versao);
  confere('motor', depois.motor.includes(motor), depois.motor);
  confere('dados idênticos', depois.texto === antes.texto, JSON.parse(depois.texto || '{"tx":[]}').tx.length + ' lançamentos, ' + (depois.texto || '').length + ' letras');
  confere('mesmo saldo na tela', depois.tela === antes.tela, depois.tela);
  confere('mesmo tema', depois.tema === antes.tema, depois.tema);
  confere('mesmo lembrete', depois.lembrete === antes.lembrete, String(depois.lembrete));
}
const copias = () => fs.readdirSync(path.join(DADOS, 'backups')).sort();

async function semear(exe) {
  let a = await abrir(exe);
  const d = JSON.stringify(dadosDeMentira());
  await a.js('localStorage.setItem("fin_v1",' + JSON.stringify(d) + ');Storage.prototype.setItem=()=>{};setTimeout(()=>location.reload(),50)');
  await esp(4000);
  if (WIN) await a.js('await window.coffree.mudarLembrete(15)');
  await a.fechar();
  a = await abrir(exe); // de novo, para comparar com algo que já veio do disco
  const r = await retrato(a);
  await a.foto('1-versao-antiga');
  await a.fechar();
  confere('dados de mentira gravados', JSON.parse(r.texto).tx.length === 14 * 41, r.versao + ', ' + r.motor + ', ' + r.tela + ', tema ' + r.tema);
  return r;
}

async function passear(a, pref) {
  const paginas = ['Mês', 'Próximos meses', 'Ano', 'Metas', 'Dívidas', 'Assinaturas', 'Ajustes'];
  const ruins = [];
  await a.js('window.__erros=[];addEventListener("error",(e)=>window.__erros.push(e.message))');
  for (const p of paginas) {
    await a.js(`[...document.querySelectorAll('.lado a')].find((x)=>x.title.startsWith(${JSON.stringify(p)})).click()`);
    await esp(700);
    if (!(await a.js('return document.querySelector("main").innerText.length>40'))) ruins.push(p);
  }
  await a.foto(pref + '-ajustes');
  await a.js(`[...document.querySelectorAll('.lado a')].find((x)=>x.title.startsWith('Mês')).click()`);
  await esp(700);
  await a.foto(pref + '-mes');
  confere('sete páginas abrem', !ruins.length && !(await a.js('return window.__erros.length')), ruins.join(', '));
}

function servir(porta) {
  let pasta = '';
  const pedidos = [];
  http.createServer((q, r) => {
    const nome = decodeURIComponent(q.url.split('?')[0].slice(1));
    const achado = [nome, nome.replace(/-/g, ' ')].map((n) => path.join(pasta, path.basename(n))).find((f) => fs.existsSync(f)) || path.join(pasta, (fs.readdirSync(pasta).find((f) => f.replace(/ /g, '-') === path.basename(nome))) || 'nada');
    pedidos.push(nome + (q.headers.range ? ' (parte)' : ''));
    if (!fs.existsSync(achado)) return r.writeHead(404).end();
    const tam = fs.statSync(achado).size;
    const f = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '');
    if (f) {
      const fim = f[2] ? +f[2] : tam - 1;
      r.writeHead(206, { 'Content-Range': `bytes ${f[1]}-${fim}/${tam}`, 'Content-Length': fim - f[1] + 1 });
      return fs.createReadStream(achado, { start: +f[1], end: fim }).pipe(r);
    }
    r.writeHead(200, { 'Content-Length': tam });
    fs.createReadStream(achado).pipe(r);
  }).listen(porta, '127.0.0.1');
  return { usar: (p) => ((pasta = path.resolve(p)), (pedidos.length = 0)), pedidos };
}

async function windows() {
  const instalador = fs.readdirSync('velho').find((f) => f.endsWith('.exe'));
  diz('Instalando ' + instalador);
  const progs = path.join(process.env.LOCALAPPDATA, 'Programs');
  const achar = () => (fs.existsSync(progs) ? fs.readdirSync(progs) : []).map((p) => path.join(progs, p, 'Coffree.exe')).find((f) => fs.existsSync(f));
  // Se o Windows ainda estiver conferindo o arquivo que acabou de chegar, o instalador pode não abrir: tenta de novo e anota.
  for (let i = 1; i <= 3 && !achar(); i++) {
    const r = spawnSync(path.resolve('velho', instalador), ['/S'], { stdio: 'inherit' });
    diz('  tentativa ' + i + ': saída ' + r.status + (r.error ? ', ' + r.error.message : '') + ', ' + fs.statSync(path.join('velho', instalador)).size + ' bytes');
    await ate('instalar', 40, async () => achar()).catch(() => diz('  pastas em Programs: ' + (fs.existsSync(progs) ? fs.readdirSync(progs).join(', ') : 'não existe')));
  }
  const exe = achar();
  if (!exe) throw new Error('A versão publicada não se instalou');
  await esp(3000);
  diz('Instalado em ' + exe);
  const antes = await semear(exe);
  confere('cópia ao fechar', copias().includes('financas-ultimo.json'), copias().join(', '));
  const inicio = () => ps('(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run).Coffree');
  const inicioAntes = inicio();
  const versaoExe = () => ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`);
  const serv = servir(8123);
  const apontar = () => fs.writeFileSync(path.join(path.dirname(exe), 'resources', 'app-update.yml'), 'provider: generic\nurl: http://127.0.0.1:8123\nupdaterCacheDirName: minhas-financas-updater\n');
  const pronta = (a, v) => ate('baixar a ' + v, 240, async () => { const e = await a.js('return await window.coffree.estadoAtualizacao()'); return e && e.fase === 'pronta' && e.versao === v; });

  diz('\n1) Do Electron 33 para o 45, em "Reiniciar agora"');
  serv.usar('novo1');
  apontar();
  let a = await abrir(exe);
  await pronta(a, '2.18.1');
  await esp(800);
  await a.foto('2-pronta-para-atualizar');
  confere('baixou', true, serv.pedidos.join(', '));
  await a.js(`[...document.querySelectorAll('button')].find((b)=>b.textContent.trim()==='Reiniciar agora').click()`);
  await a.fim;
  await ate('instalar a 2.18.1', 180, async () => fs.existsSync(exe) && versaoExe().startsWith('2.18.1'));
  const voltou = await ate('abrir sozinho', 60, async () => rodando()).catch(() => false);
  confere('abriu sozinho depois de atualizar', !!voltou);
  await esp(6000);
  spawnSync('taskkill', ['/IM', 'Coffree.exe']); // como clicar no X
  await ate('fechar', 30, async () => !rodando());
  a = await abrir(exe);
  let d = await retrato(a);
  compara(antes, d, '2.18.1', '45.');
  confere('cópia de antes da atualização', copias().some((f) => f.startsWith('financas-antes-da-2.18.1')), copias().join(', '));
  confere('início com o Windows igual', inicio() === inicioAntes && !!inicioAntes, inicio());
  confere('atalhos', ps(`(Get-ChildItem "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs","$env:USERPROFILE\\Desktop" -Filter Coffree.lnk -Recurse | % { (New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName).TargetPath })`).split(/\r?\n/).filter((l) => l.trim() === exe).length === 2);
  await passear(a, '3-depois');
  const copiou = await a.js(`const c=document.createElement('canvas');c.width=321;c.height=123;c.getContext('2d').fillRect(0,0,99,99);const b=await new Promise((r)=>c.toBlob(r,'image/png'));return await window.coffree.copiarImagem(new Uint8Array(await b.arrayBuffer()))`);
  const colou = spawnSync('powershell', ['-NoProfile', '-STA', '-Command', 'Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $i=[Windows.Forms.Clipboard]::GetImage(); "$($i.Width)x$($i.Height)"'], { encoding: 'utf8' }).stdout.trim();
  confere('imagem copiada chega ao Windows', copiou === true && colou === '321x123', colou);
  await a.fechar();

  diz('\n2) Do 45 para o 45, fechando o programa');
  serv.usar('novo2');
  apontar();
  a = await abrir(exe);
  await pronta(a, '2.18.2');
  confere('baixou', true, serv.pedidos.slice(0, 6).join(', '));
  await a.fechar();
  await ate('instalar a 2.18.2', 180, async () => fs.existsSync(exe) && versaoExe().startsWith('2.18.2'));
  await esp(5000);
  confere('não abre sozinho', !rodando());
  a = await abrir(exe);
  compara(antes, await retrato(a), '2.18.2', '45.');
  await a.fechar();

  diz('\n3) Lembrete');
  const arq = path.join(DADOS, 'lembrete.json');
  const l = JSON.parse(fs.readFileSync(arq, 'utf8'));
  fs.writeFileSync(arq, JSON.stringify({ ...l, uso: Date.now() - 20 * 864e5, aviso: 0 }));
  const p = spawn(exe, ['--lembrete'], { stdio: 'ignore' });
  let saiu = null;
  p.on('exit', (c) => (saiu = c));
  await esp(27000); // o programa espera 20 segundos
  const l2 = JSON.parse(fs.readFileSync(arq, 'utf8'));
  confere('mostra o aviso e anota', l2.aviso > Date.now() - 60000, JSON.stringify({ ...l2, exe: undefined }) + ', saída ' + saiu);
  if (saiu === null) spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']);
}

async function mac() {
  const ARQ = process.arch === 'arm64' ? 'arm64' : 'x64';
  const abre = (zip, dest) => (fs.mkdirSync(dest, { recursive: true }), execFileSync('ditto', ['-xk', zip, dest]), path.join(path.resolve(dest), 'Coffree.app'));
  const acha = (p, fim) => path.join(p, fs.readdirSync(p).find((f) => f.endsWith(fim)));
  const roda = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8', timeout: 45000, killSignal: 'SIGKILL' }); return { ok: r.status === 0, t: ((r.error ? r.error.code + ' ' : '') + (r.stdout || '') + (r.stderr || '')).trim().replace(/\/\S*\//g, '').replace(/\s*\n\s*/g, ' · ') }; };
  const apps = {};
  diz('Esta máquina: ' + ARQ + ', macOS ' + roda('sw_vers', ['-productVersion']).t + ', ' + roda('spctl', ['--status']).t);
  for (const arq of ['x64', 'arm64']) {
    for (const [nome, pasta] of [['velho', 'velho'], ['novo', 'novo1']]) {
      const app = (apps[nome + arq] = abre(acha(pasta, arq + '.zip'), 'app-' + nome + '-' + arq));
      const v = roda('codesign', ['--verify', '--deep', '--strict', app]);
      // O que o Mac acha de um programa baixado da internet (só avalia, não abre)
      const g = roda('spctl', ['--assess', '--type', 'execute', '-vv', app]);
      diz('  ' + nome + ' ' + arq + ': ' + (roda('codesign', ['-dv', app]).t.match(/Signature=\w+|not signed at all/) || ['?'])[0] + ' | ' + (v.ok ? 'completa' : v.t.slice(0, 120)) + ' | spctl: ' + g.t.slice(0, 160));
      if (nome === 'novo') {
        confere('assinatura completa ' + arq, v.ok, v.t.slice(0, 160));
        confere('programa certo ' + arq, roda('lipo', ['-archs', path.join(app, 'Contents/MacOS/Coffree')]).t === (arq === 'x64' ? 'x86_64' : 'arm64'));
      }
    }
  }
  const novo = apps['novo' + ARQ];
  const velho = apps['velho' + ARQ];
  diz('macOS mínimo: ' + execFileSync('plutil', ['-extract', 'LSMinimumSystemVersion', 'raw', path.join(novo, 'Contents/Info.plist')], { encoding: 'utf8' }).trim());
  const dentro = (app) => path.join(app, 'Contents', 'MacOS', 'Coffree');
  const antes = await semear(dentro(velho));
  diz('\nTroca pelo programa novo');
  let a = await abrir(dentro(novo));
  compara(antes, await retrato(a), '2.18.1', '45.');
  confere('cópia de antes da atualização', copias().some((f) => f.startsWith('financas-antes-da-2.18.1')), copias().join(', '));
  await passear(a, '3-depois');
  await a.fechar();

  // O instalador (.dmg) deste Mac
  const dmg = acha('novo1', ARQ + '.dmg');
  fs.mkdirSync('dentro-do-dmg', { recursive: true });
  const m = roda('hdiutil', ['attach', dmg, '-nobrowse', '-readonly', '-mountpoint', path.resolve('dentro-do-dmg')]);
  confere('o .dmg abre', m.ok, m.ok ? fs.readdirSync('dentro-do-dmg').filter((f) => !f.startsWith('.')).join(', ') : m.t.slice(0, 160));
  if (m.ok) {
    confere('assinatura completa no .dmg', roda('codesign', ['--verify', '--deep', '--strict', 'dentro-do-dmg/Coffree.app']).ok);
    fs.mkdirSync('instalado', { recursive: true });
    execFileSync('ditto', ['dentro-do-dmg/Coffree.app', 'instalado/Coffree.app']); // como arrastar para Aplicativos
    roda('hdiutil', ['detach', path.resolve('dentro-do-dmg')]);
    a = await abrir(dentro(path.resolve('instalado/Coffree.app')));
    confere('o que saiu do .dmg abre com os mesmos dados', (await retrato(a)).texto === antes.texto);
    await a.fechar();
  }

  // Que aviso aparece em quem baixou pela internet: marca como baixado, abre e fotografa a tela
  for (const [nome, app] of [['antes', velho], ['agora', novo]]) {
    roda('xattr', ['-r', '-w', 'com.apple.quarantine', '0083;' + Math.floor(Date.now() / 1000).toString(16) + ';Safari;', app]);
    // Sem esperar: o "open" só volta quando alguém responde ao aviso
    const o = spawn('open', [app], { stdio: 'ignore' });
    let saida = null;
    o.on('exit', (c) => (saida = c));
    await esp(12000);
    const f = roda('screencapture', ['-x', path.join(FOTOS, 'aviso-' + nome + '.png')]);
    diz('aviso ' + nome + ': open ' + (saida === null ? 'esperando resposta' : 'saiu com ' + saida) + ' | rodando: ' + rodando() + ' | foto: ' + (f.ok ? 'sim' : f.t.slice(0, 100)));
    roda('killall', ['CoreServicesUIAgent']);
    if (saida === null) o.kill('SIGKILL');
    if (rodando()) spawnSync('pkill', ['-x', 'Coffree']);
    await esp(1500);
  }
}

async function ensaio() {
  const [velho, novo, arq] = LOCAL.split('|');
  const antes = await semear2(velho, arq);
  const a = await abrir(novo, [arq]);
  const d = await retrato(a);
  compara(antes, d, d.versao, '45.');
  confere('cópias', true, copias().join(', '));
  await passear(a, 'ensaio');
  await a.fechar();
}
async function semear2(exe, arq) {
  const velhoAbrir = abrir;
  abrir = (e) => velhoAbrir(e, [arq]); // eslint-disable-line no-func-assign
  try { return await semear(exe); } finally { abrir = velhoAbrir; } // eslint-disable-line no-func-assign
}

const limite = setTimeout(() => (console.error('Passou de 12 minutos'), process.exit(1)), 12 * 60000);
(LOCAL ? ensaio() : WIN ? windows() : mac())
  .catch((e) => (falhas++, console.error('\nERRO', e)))
  .finally(() => {
    clearTimeout(limite);
    console.log(falhas ? '\n' + falhas + ' falha(s)' : '\nTudo certo');
    process.exit(falhas ? 1 : 0);
  });

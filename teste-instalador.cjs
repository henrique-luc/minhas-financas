// Instala e desinstala várias vezes a versão publicada e a nova, e conta quantas falham. Só roda no GitHub.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
if (process.env.GITHUB_ACTIONS !== 'true') process.exit(1);
const progs = path.join(process.env.LOCALAPPDATA, 'Programs');
const pasta = path.join(progs, 'minhas-financas');
const esp = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const ps = (c) => spawnSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).stdout.trim();
const exes = { velho: 'velho', novo: 'novo1' };
for (const n of Object.keys(exes)) exes[n] = path.resolve(exes[n], fs.readdirSync(exes[n]).find((f) => f.endsWith('.exe')));
const ordem = +process.argv[2] % 2 ? ['velho', 'novo'] : ['novo', 'velho'];
const conta = { velho: [], novo: [] };
const fim = Date.now() + 6 * 60000;
for (let i = 0; i < 12 && Date.now() < fim; i++) {
  for (const n of ordem) {
    const arq = path.resolve(`copia-${n}-${i}.exe`); // arquivo novo a cada vez, como um que acabou de ser baixado
    fs.copyFileSync(exes[n], arq);
    const t = Date.now();
    const r = spawnSync(arq, ['/S'], { timeout: 90000 });
    const ok = fs.existsSync(path.join(pasta, 'Coffree.exe'));
    conta[n].push(r.status);
    console.log(`${n} ${i + 1}: saída ${r.status === null ? r.error && r.error.code : '0x' + (r.status >>> 0).toString(16)}, instalou ${ok}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
    const un = path.join(pasta, 'Uninstall Coffree.exe');
    if (fs.existsSync(un)) {
      spawnSync(un, ['/S'], { timeout: 60000 });
      for (let k = 0; k < 40 && fs.existsSync(path.join(pasta, 'Coffree.exe')); k++) esp(500);
      esp(1000);
    }
    fs.rmSync(arq, { force: true });
  }
}
for (const n of ordem) console.log(`RESUMO ${n}: ${conta[n].filter((s) => s !== 0).length} falha(s) em ${conta[n].length}`);
console.log('REGISTRO DO WINDOWS\n' + ps("Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'copia-|Coffree' } | Select-Object -First 12 | ForEach-Object { $p=$_.Properties; $_.TimeCreated.ToString('HH:mm:ss') + ' ' + $p[0].Value + ' | modulo ' + $p[3].Value + ' ' + $p[4].Value + ' | codigo ' + $p[6].Value + ' | posicao ' + $p[7].Value + ' | ' + $p[11].Value }"));

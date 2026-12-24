// Segunda cópia dos dados, em outra pasta: onde grava, o que protege e quando avisa.
import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import copias from '../copias.js';
import { avisos } from '../src/lib/avisos.js';
import { mudarSegundaCopia, segundaCopiaParada } from '../src/lib/segundaCopia.js';
import { dados, hojeE, voltarRelogio } from './ajuda.mjs';

const pastas = [];
const pastaNova = () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'coffree-segunda-'));
  pastas.push(p);
  return p;
};
after(() => pastas.forEach((p) => fs.rmSync(p, { recursive: true, force: true })));
afterEach(() => {
  mudarSegundaCopia(null);
  voltarRelogio();
});
const texto = (n) => JSON.stringify({ tx: Array.from({ length: n }, (_, i) => ({ id: 'c' + i, v: 1 })) });
const ler = (p, nome) => fs.readFileSync(path.join(p, nome), 'utf8');

test('grava numa pasta Coffree dentro da escolhida, com os mesmos arquivos da primeira', () => {
  const escolhida = pastaNova();
  const p = copias.destinoDe(escolhida);
  assert.equal(p, path.join(escolhida, 'Coffree'));
  assert.equal(copias.destinoDe(p), p); // escolheu a própria pasta Coffree: não cria outra dentro
  assert.equal(copias.ligarSegunda(p, texto(3), new Date(2026, 11, 2)), true);
  assert.deepEqual(fs.readdirSync(p).sort(), ['financas-2026-12-02.json', 'financas-ultimo.json']);
  assert.equal(ler(p, 'financas-ultimo.json'), texto(3));
});

test('ao escolher uma pasta com cópias de outro computador, guarda o que estava lá', () => {
  const p = path.join(pastaNova(), 'Coffree');
  copias.ligarSegunda(p, texto(40), new Date(2026, 9, 1));
  copias.ligarSegunda(p, texto(2), new Date(2026, 11, 2));
  assert.equal(ler(p, 'financas-antes-de-ligar-2026-12-02.json'), texto(40));
  assert.equal(ler(p, 'financas-ultimo.json'), texto(2));
  // Escolher de novo no mesmo dia não passa por cima do que foi guardado.
  copias.ligarSegunda(p, texto(5), new Date(2026, 11, 2, 18));
  assert.equal(ler(p, 'financas-antes-de-ligar-2026-12-02.json'), texto(40));
});

test('sem dados ainda, só confere a pasta; e não cria uma escolhida que sumiu', () => {
  const p = path.join(pastaNova(), 'Coffree');
  assert.equal(copias.ligarSegunda(p, null), false);
  assert.deepEqual(fs.readdirSync(p), []);
  assert.throws(() => copias.ligarSegunda(path.join(pastaNova(), 'sumiu', 'Coffree'), texto(1)));
});

test('sabe se falta só a pasta ou o pendrive inteiro', async () => {
  const p = path.join(pastaNova(), 'Coffree');
  assert.equal(await copias.oQueFalta(p), 'pasta');
  fs.mkdirSync(p);
  assert.equal(await copias.oQueFalta(p), null);
  if (process.platform !== 'win32') return;
  const livre = [...'BQRSTUVWXYZ'].find((l) => !fs.existsSync(l + ':\\'));
  assert.equal(await copias.oQueFalta(livre + ':\\Coffree'), 'disco');
});

test('reconhece OneDrive, Google Drive, pendrive, rede e o mesmo computador', () => {
  const casa = 'C:\\Users\\Ana\\AppData\\Roaming\\X';
  const onde = (p, d = casa) => {
    const { tipo, servico, nome } = copias.ondeFica(p, d);
    return [tipo, servico, nome];
  };
  assert.deepEqual(onde('C:\\Users\\Ana\\OneDrive\\Coffree'), ['nuvem', 'OneDrive', 'OneDrive › Coffree']);
  assert.deepEqual(onde('C:\\Users\\Ana\\OneDrive - Empresa\\Documentos\\Coffree'), ['nuvem', 'OneDrive', 'OneDrive › Documentos › Coffree']);
  assert.deepEqual(onde('G:\\Meu Drive\\Coffree'), ['nuvem', 'Google Drive', 'Google Drive › Coffree']);
  assert.deepEqual(onde('E:\\Coffree'), ['disco', null, 'E: › Coffree']);
  assert.deepEqual(onde('\\\\casa\\publico\\Coffree'), ['rede', null, 'casa › publico › Coffree']);
  assert.deepEqual(onde('C:\\Users\\Ana\\Documentos\\Coffree'), ['aqui', null, 'Documentos › Coffree']);
  const mac = '/Users/ana/Library/Application Support/X';
  assert.deepEqual(onde('/Volumes/PENDRIVE/Coffree', mac), ['disco', null, 'PENDRIVE › Coffree']);
  assert.deepEqual(onde('/Users/ana/Library/CloudStorage/OneDrive-Personal/Coffree', mac), ['nuvem', 'OneDrive', 'OneDrive › Coffree']);
  assert.deepEqual(onde('/Users/ana/Documents/Coffree', mac), ['aqui', null, 'Documents › Coffree']);
});

test('não aceita a pasta do próprio programa', () => {
  const dono = path.join(os.tmpdir(), 'programa');
  assert.equal(copias.dentroDe(dono, dono), true);
  assert.equal(copias.dentroDe(path.join(dono, 'backups', 'Coffree'), dono), true);
  assert.equal(copias.dentroDe(path.join(os.tmpdir(), 'programa2'), dono), false);
  assert.equal(copias.dentroDe(path.join(dono, '..', 'Coffree'), dono), false);
});

test('só avisa no Mês depois de 30 dias parada', () => {
  dados();
  hojeE('2026-12-31');
  const parada = (dia, outros) => mudarSegundaCopia({ tipo: 'disco', nome: 'E: › Coffree', caminho: 'E:\\Coffree', ok: new Date(2026, 11, dia, 18, 40).getTime(), falta: 'disco', motivo: null, ...outros });
  parada(2);
  assert.equal(segundaCopiaParada(), null); // 29 dias
  parada(1);
  assert.deepEqual(segundaCopiaParada(), { dias: 30, tipo: 'disco' });
  assert.deepEqual(avisos().filter((a) => a.tipo === 'copia'), [{ tipo: 'copia', id: 'copia', dias: 30, onde: 'disco' }]);
  parada(1, { falta: null }); // funcionando: ficou 30 dias sem abrir o app, e a cópia sai já já
  assert.equal(segundaCopiaParada(), null);
  mudarSegundaCopia(null);
  assert.equal(avisos().length, 0);
});

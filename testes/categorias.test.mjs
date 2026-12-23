// Ícones das categorias: o padrão, o escolhido pelo nome e o trocado à mão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dados } from './ajuda.mjs';
import { CATEGORIAS_INICIAIS, S } from '../src/lib/store.js';
import { ICONES, definirIcone, iconeDe, iconePeloNome, nomeDoIcone, procurarIcones } from '../src/lib/categorias.js';
import { trocarCategoria } from '../src/lib/ajustes.js';

test('todas as categorias do app têm ícone próprio, e todo ícone tem desenho', () => {
  const l = CATEGORIAS_INICIAIS.map(iconePeloNome);
  assert.equal(new Set(l).size, CATEGORIAS_INICIAIS.length);
  assert.ok(!l.includes('etiqueta'));
  const jsx = readFileSync(new URL('../src/ui/IconeCategoria.jsx', import.meta.url), 'utf8');
  const desenhos = [...jsx.matchAll(/^ {2}(\w+): (<.+>),$/gm)].map((x) => [x[1], x[2]]);
  const ids = ICONES.flatMap(([, l]) => l.map(([id]) => id));
  assert.deepEqual(desenhos.map(([id]) => id), ids);
  assert.equal(new Set(ids).size, 104);
  assert.equal(new Set(desenhos.map(([, d]) => d)).size, 104); // nenhum desenho repetido
  assert.equal(new Set(ids.map(nomeDoIcone)).size, 104); // nem nome repetido
  assert.deepEqual(l.filter((x) => !ids.includes(x)), []);
  // Fileiras de 8: nenhum assunto termina com a fileira pela metade
  assert.deepEqual(ICONES.filter(([, l]) => l.length % 8).map(([a]) => a), []);
});

test('os ícones que já existiam continuam com o mesmo nome guardado nos dados', () => {
  const antigos = 'casa mercado bomba talher repete luz gota wifi fone escudo saude livro ingresso mala presente roupa outros etiqueta onibus carro pata bebe tesoura peso cafe chave banco nota tela sofa';
  const ids = ICONES.flatMap(([, l]) => l.map(([id]) => id));
  assert.deepEqual(antigos.split(' ').filter((x) => !ids.includes(x)), []);
});

test('palavras dos ícones: sem acento, sem repetir em dois, e cada uma leva ao seu', () => {
  const vistas = new Map();
  ICONES.forEach(([, l]) => l.forEach(([id, , palavras]) => palavras.split('|').forEach((p) => {
    assert.ok(/^[a-z0-9 ?-]+$/.test(p), p);
    assert.ok(!vistas.has(p), p + ' em ' + id + ' e ' + vistas.get(p));
    vistas.set(p, id);
    assert.equal(iconePeloNome(p.replace(/.\?/g, '')), id, p);
  })));
});

test('busca de ícones: pelo nome, por outras palavras, no plural e sem acento', () => {
  assert.deepEqual(procurarIcones('farm'), ['remedio']);
  assert.equal(procurarIcones('Dentista')[0], 'dente');
  assert.equal(procurarIcones('cachorros')[0], 'pata');
  assert.equal(procurarIcones('AÇOUGUE')[0], 'carne');
  assert.equal(procurarIcones('video game')[0], 'controle');
  assert.deepEqual(procurarIcones('ouvido'), ['ouvido']);
  assert.ok(procurarIcones('banho').includes('cama'));
  assert.deepEqual(procurarIcones('xyz'), []);
  assert.equal(procurarIcones(' ').length, 104);
});

test('categoria criada pela pessoa: o ícone sai do nome', () => {
  const casos = {
    Feira: 'fruta', Uber: 'carro', Dentista: 'dente', Cachorro: 'pata', 'Ração dos gatos': 'osso', 'Seguro do carro': 'escudo', 'Conserto do carro': 'chave',
    'Café': 'cafe', Bar: 'cerveja', Barbearia: 'tesoura', 'Aluguel do apê': 'chaves', Viagens: 'mala', Filhos: 'bebe', IPTU: 'banco', 'Cartório': 'conta', Mesada: 'dinheiro',
    Barco: 'etiqueta', Escolha: 'etiqueta', '': 'etiqueta', constructor: 'etiqueta', Gastos: 'etiqueta',
    // Empate no começo: vale a palavra mais comprida
    'Compras do mês': 'mercado', 'Artes marciais': 'peso', 'Mercado Livre': 'caixa', 'Banho e tosa': 'pata', 'Reserva de emergência': 'guardachuva',
    // Assunto vago só vale sozinho
    'Contas da casa': 'casa', 'Conta de luz': 'luz', Contas: 'conta', Compras: 'sacola', 'Outras viagens': 'mala', 'Gastos pessoais': 'pessoa',
  };
  Object.keys(casos).forEach((n) => assert.equal(iconePeloNome(n), casos[n], n));
});

test('ícone trocado à mão: guarda só o que mudou, e segue a categoria', () => {
  dados({ cats: ['Lazer', 'Mesada', 'Outros'] });
  definirIcone('Lazer', 'ingresso'); // o mesmo de sempre
  assert.equal(S.icones, undefined);
  definirIcone('Lazer', 'nota');
  assert.deepEqual([iconeDe('Lazer'), S.icones], ['nota', { Lazer: 'nota' }]);
  definirIcone('Lazer', 'ingresso');
  assert.deepEqual(S.icones, {});
  // Junta com outra: vale o ícone da outra
  definirIcone('Mesada', 'bebe');
  trocarCategoria('Mesada', 'Outros');
  assert.deepEqual([iconeDe('Outros'), S.icones], ['outros', {}]);
});

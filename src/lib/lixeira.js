// Apagar um lançamento da lista com volta: devolve a função do botão "Desfazer".

import { S } from './store.js';
import { conferirEstornos, estornosSoDe } from './estornos.js';
import { acharMeta, apagarGuardado } from './metas.js';

/**
 * Apaga o lançamento e devolve desfazer() (true se voltou), ou null se ele não existe. O estorno de uma
 * compra vai junto com ela: desfazer.estornos diz quantos foram.
 */
export function apagarLancamento(id) {
  const dados = S;
  const t = S.tx.find((x) => x.id === id);
  if (!t) return null;
  const estornos = estornosSoDe(t);
  const fora = [t, ...estornos];
  const lugar = S.tx.map((x, i) => [x, i]).filter(([x]) => fora.includes(x)); // onde cada um estava
  const meta = t.meta && acharMeta(t.meta);
  const fim = meta && meta.fim;
  if (t.k === 'inv') apagarGuardado(id);
  else S.tx = S.tx.filter((x) => !fora.includes(x));
  conferirEstornos(fora);

  const desfazer = () => {
    // Um backup restaurado nesse meio-tempo trocou tudo: não mistura os dois.
    if (S !== dados || S.tx.some((x) => x.id === id)) return false;
    if (t.meta && !acharMeta(t.meta)) delete t.meta; // a meta foi excluída depois
    const l = S.tx.slice();
    lugar.forEach(([x, i]) => l.splice(i, 0, x));
    S.tx = l;
    conferirEstornos(fora);
    if (fim && acharMeta(meta.id)) meta.fim = fim;
    return true;
  };
  desfazer.estornos = estornos.length;
  return desfazer;
}

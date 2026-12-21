// Apagar um lançamento da lista com volta: devolve a função do botão "Desfazer".

import { S } from './store.js';
import { acharMeta, apagarGuardado } from './metas.js';

/** Apaga o lançamento e devolve desfazer() (true se voltou), ou null se ele não existe. */
export function apagarLancamento(id) {
  const dados = S;
  const i = S.tx.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const t = S.tx[i];
  const meta = t.meta && acharMeta(t.meta);
  const fim = meta && meta.fim;
  if (t.k === 'inv') apagarGuardado(id);
  else S.tx = S.tx.filter((x) => x !== t);

  return () => {
    // Um backup restaurado nesse meio-tempo trocou tudo: não mistura os dois.
    if (S !== dados || S.tx.some((x) => x.id === id)) return false;
    if (t.meta && !acharMeta(t.meta)) delete t.meta; // a meta foi excluída depois
    S.tx = [...S.tx.slice(0, i), t, ...S.tx.slice(i)];
    if (fim && acharMeta(meta.id)) meta.fim = fim;
    return true;
  };
}

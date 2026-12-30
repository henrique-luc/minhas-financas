// As datas como se fala: "Hoje, 28 de dezembro", "Ontem", "24 de dezembro".

import { MN, addM, fd, hoje } from '../../src/lib/util.js';

const ontem = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return fd(d);
};

/** "24 de dezembro" (com o ano, se não for este) */
export const porExtenso = (dt) => +dt.slice(8) + (dt.slice(8) === '01' ? 'º' : '') + ' de ' + MN[+dt.slice(5, 7) - 1].toLowerCase() + (dt.slice(0, 4) === hoje().slice(0, 4) ? '' : ' de ' + dt.slice(0, 4));

export const diaFalado = (dt) => (dt === hoje() ? 'Hoje, ' + porExtenso(dt) : dt === ontem() ? 'Ontem' : porExtenso(dt));

export const ANTES = 'De meses anteriores';

/** Os lançamentos já em ordem, juntos por dia: [{ titulo, itens }]. As parcelas de compras antigas ficam juntas no fim (ou no começo). */
export function porDia(l, ym) {
  const limite = addM(ym, -1);
  const r = [];
  l.forEach((t) => {
    const titulo = (t.date || '').slice(0, 7) < limite ? ANTES : diaFalado(t.date);
    if (r.length && r[r.length - 1].titulo === titulo) r[r.length - 1].itens.push(t);
    else r.push({ titulo, itens: [t] });
  });
  return r;
}

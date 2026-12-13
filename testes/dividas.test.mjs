import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { dividaSaldo, dividaTotal, pagamentosDivida, parcelas } from '../src/lib/calc.js';
import { agendaMes, pagar, quitada, quitadaEm } from '../src/lib/dividas.js';
import { dados, hojeE, voltarRelogio } from './ajuda.mjs';

afterEach(voltarRelogio);

const parcelado = (extra = {}) => ({ id: 'p', pessoa: 'Banco', tipo: 'parc', itens: [], pagamentos: [], parc: { n: 10, v: 420, ini: '2026-10', dia: 20, antes: 0, auto: true, autoDesde: '2026-10', ...extra } });

test('parcela automática só conta como paga a partir do dia dela', () => {
  hojeE('2026-12-12');
  const S = dados({ dividas: [parcelado()] });
  const dv = S.dividas[0];
  const l = parcelas(dv);
  assert.deepEqual(l.slice(0, 3).map((x) => x.pago), ['auto', 'auto', null]); // out, nov pagas; dez vence dia 20
  assert.equal(dividaSaldo(dv), 8 * 420);

  hojeE('2026-12-20');
  assert.equal(parcelas(dv)[2].pago, 'auto');
  assert.equal(dividaSaldo(dv), 7 * 420);
});

test('dia 31 em mês curto vence no último dia do mês', () => {
  hojeE('2027-02-28');
  const S = dados({ dividas: [parcelado({ ini: '2027-02', autoDesde: '2027-02', dia: 31 })] });
  assert.equal(parcelas(S.dividas[0])[0].pago, 'auto');
  assert.equal(pagamentosDivida(S.dividas[0])[0].dt, '2027-02-28');
});

test('parcelas pagas antes de cadastrar e pagamento à mão', () => {
  hojeE('2026-12-12');
  const S = dados({ dividas: [parcelado({ auto: false, antes: 2 })] });
  const dv = S.dividas[0];
  assert.equal(dividaTotal(dv), 4200);
  assert.equal(dividaSaldo(dv), 8 * 420);
  const item = agendaMes('2026-12').find((x) => x.dv === dv);
  assert.equal(item.feito, false);
  pagar(item, '2026-12');
  assert.equal(dv.pagamentos[0].dt, '2026-12-12');
  assert.deepEqual(dv.pagamentos[0].ps, ['2026-12']);
  assert.equal(dividaSaldo(dv), 7 * 420);
  assert.equal(agendaMes('2026-12').find((x) => x.dv === dv).feito, true);
});

test('empréstimo com valor combinado: agenda do mês e quitação', () => {
  hojeE('2026-12-12');
  const S = dados({ dividas: [{ id: 'e', pessoa: 'Mãe', itens: [{ id: 'i', v: 700, dt: '2026-11-01' }], pagamentos: [], mensal: 500, dia: 5 }] });
  const dv = S.dividas[0];
  let item = agendaMes('2026-12')[0];
  assert.equal(item.v, 500);
  assert.equal(item.dia, 5);
  pagar(item, '2026-12');
  assert.equal(agendaMes('2026-12')[0].feito, true);
  // Em janeiro sobra só o que falta (200), não o combinado (500).
  item = agendaMes('2027-01')[0];
  assert.equal(item.v, 200);
  pagar(item, '2027-01');
  assert.equal(quitada(dv), true);
  // Antes do empréstimo existir, não aparece.
  assert.equal(agendaMes('2026-10').length, 0);
});

test('"pagou por você" aparece como quando puder (livre)', () => {
  hojeE('2026-12-12');
  dados({ dividas: [{ id: 'b', pessoa: 'Bia', tipo: 'pagou', itens: [{ id: 'i', v: 150, dt: '2026-12-01' }], pagamentos: [] }] });
  const [item] = agendaMes('2026-12');
  assert.equal(item.livre, true);
  assert.equal(item.v, 150);
});

test('empréstimo sem valor combinado não entra na agenda', () => {
  hojeE('2026-12-12');
  dados({ dividas: [{ id: 'e', pessoa: 'Tio', itens: [{ id: 'i', v: 300, dt: '2026-11-01' }], pagamentos: [] }] });
  assert.equal(agendaMes('2026-12').length, 0);
});

test('data de quitação: último pagamento, ou a última parcela se já estava tudo pago', () => {
  hojeE('2026-12-12');
  const S = dados({
    dividas: [
      parcelado({ n: 4, v: 100, ini: '2026-05', auto: false, antes: 4 }),
      { id: 'e', pessoa: 'Júlia', itens: [{ id: 'i', v: 200, dt: '2026-08-01' }], pagamentos: [{ id: 'p1', v: 50, dt: '2026-08-20', m: '2026-08' }, { id: 'p2', v: 150, dt: '2026-09-15', m: '2026-09' }] },
    ],
  });
  assert.equal(quitada(S.dividas[0]), true);
  assert.equal(quitadaEm(S.dividas[0]), '2026-08');
  assert.equal(quitadaEm(S.dividas[1]), '2026-09');
});

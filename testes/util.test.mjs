import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addM, arrumarData, mIdx, mkm, sum } from '../src/lib/util.js';

test('arrumarData: ano digitado pela metade vira 20xx', () => {
  assert.equal(arrumarData('0026-10-22'), '2026-10-22');
  assert.equal(arrumarData('2026-10-22'), '2026-10-22');
  assert.equal(arrumarData('1850-10-22'), '');
  assert.equal(arrumarData('0005-10-22'), '');
  assert.equal(arrumarData('texto'), '');
});

test('addM: soma meses atravessando o ano', () => {
  assert.equal(addM('2026-11', 1), '2026-12');
  assert.equal(addM('2026-12', 1), '2027-01');
  assert.equal(addM('2026-01', -1), '2025-12');
  assert.equal(addM('2026-03', 24), '2028-03');
  assert.equal(mkm(mIdx('2026-07')), '2026-07');
});

test('sum: soma o campo v', () => {
  assert.equal(sum([{ v: 10 }, { v: 2.5 }]), 12.5);
  assert.equal(sum([]), 0);
});

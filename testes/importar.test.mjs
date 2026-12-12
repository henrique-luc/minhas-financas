import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, numero } from '../src/lib/importar.js';

test('numero: formatos de valor dos extratos', () => {
  assert.equal(numero('R$ 1.234,56'), 1234.56);
  assert.equal(numero('-1234.56'), -1234.56);
  assert.equal(numero('1.234,56-'), -1234.56);
  assert.equal(numero('(50,00)'), -50);
  assert.equal(numero('1,234.56'), 1234.56);
  assert.equal(numero('1.000'), 1000);
  assert.equal(numero('12,5'), 12.5);
  assert.ok(Number.isNaN(numero('abc')));
  assert.ok(Number.isNaN(numero('')));
});

test('data: formatos de data dos extratos', () => {
  assert.equal(data('31/12/2026'), '2026-12-31');
  assert.equal(data('31/12/26'), '2026-12-31');
  assert.equal(data('2026-12-31'), '2026-12-31');
  assert.equal(data('05/03', 2027), '2027-03-05');
  assert.equal(data('05/03'), ''); // sem ano, não adivinha
  assert.equal(data('32/01/2026'), '');
  assert.equal(data('10/13/2026'), '');
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeUnitPriceTry, inferSocketType } from '../scripts/lib/charge-metrics.mjs';

describe('computeUnitPriceTry', () => {
  it('returns rounded total/energy when unit price is empty', () => {
    assert.equal(computeUnitPriceTry({ unitPriceTry: null, totalCostTry: 100, energyKwh: 12.5 }), 8);
    assert.equal(computeUnitPriceTry({ unitPriceTry: undefined, totalCostTry: 10, energyKwh: 3 }), 3.3333);
  });

  it('keeps an explicit unit price', () => {
    assert.equal(computeUnitPriceTry({ unitPriceTry: 9.1, totalCostTry: 100, energyKwh: 10 }), 9.1);
  });

  it('returns null when energy is missing or not positive', () => {
    assert.equal(computeUnitPriceTry({ unitPriceTry: null, totalCostTry: 50, energyKwh: 0 }), null);
    assert.equal(computeUnitPriceTry({ unitPriceTry: null, totalCostTry: 50, energyKwh: null }), null);
    assert.equal(computeUnitPriceTry({ unitPriceTry: null, totalCostTry: null, energyKwh: 10 }), null);
  });
});

describe('inferSocketType', () => {
  it('fills AC/DC from connector prefix when socket type is empty', () => {
    assert.equal(inferSocketType(null, 'AC_TYPE2'), 'AC');
    assert.equal(inferSocketType('', 'DC_CCS'), 'DC');
    assert.equal(inferSocketType(undefined, 'DC_CHADEMO'), 'DC');
  });

  it('keeps an explicit socket type', () => {
    assert.equal(inferSocketType('DC', 'AC_TYPE2'), 'DC');
  });

  it('returns null when neither value can determine the type', () => {
    assert.equal(inferSocketType(null, null), null);
    assert.equal(inferSocketType(null, 'TYPE2'), null);
  });
});

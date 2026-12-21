import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../src/lib/demo-store.mjs';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

describe('demo deposu', () => {
  let store;

  beforeEach(() => {
    store = createDemoStore(memoryStorage());
  });

  it('gerçekçi EPDK istasyonları ve topluluk kayıtlarıyla açılır', () => {
    const stations = store.listStations();
    assert.ok(stations.length >= 8);
    assert.ok(stations.some((s) => s.name === 'Park Türk Kadıköy'));
    const detail = store.getStationDetail('demo-park-turk');
    assert.ok(detail.checkins.length >= 4);
    assert.ok(detail.checkins.some((c) => c.status === 'issue'));
  });

  it('araç kaydı, şarj ekleme ve özet güncellemesi çalışır', () => {
    const vehicle = store.saveVehicle({
      brand: 'Togg',
      model: 'T10X',
      batteryKwh: 88,
      sockets: 'DC CCS + AC Type 2',
    });
    store.addCheckin({
      stationNo: 'demo-park-turk',
      vehicleId: vehicle.id,
      connectorType: 'DC_CCS',
      energyKwh: 112,
      totalCostTry: 320,
      status: 'success',
    });
    const summary = store.getSpendingSummary();
    assert.equal(summary[0].totalEnergyKwh, 112);
    assert.equal(summary[0].totalCostTry, 320);
    const history = store.getHistory();
    assert.equal(history[0].energyKwh, 112);
    const detail = store.getStationDetail('demo-park-turk');
    assert.equal(detail.checkins[0].energyKwh, 112);
  });

  it('araç düzenleme kayıtlı marka/modeli günceller', () => {
    const vehicle = store.saveVehicle({ brand: 'Togg', model: 'T10X', sockets: 'DC CCS' });
    store.saveVehicle({ id: vehicle.id, brand: 'Tesla', model: 'Model Y', sockets: 'DC CCS + AC Type 2' });
    assert.equal(store.getVehicles()[0].brand, 'Tesla');
    assert.equal(store.getPrimaryVehicle().model, 'Model Y');
  });
});

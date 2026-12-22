import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../src/lib/demo-store.mjs';
import { canManageCheckin, assertOwnCheckinId } from '../src/lib/checkin-mutate.mjs';
import { chargeFormFromCheckin, chargeFormValues } from '../src/lib/charge-form.mjs';
import { parseTryAmount } from '../src/lib/format.mjs';
import {
  clampSwipeOffset,
  lockSwipeAxis,
  shouldSnapSwipeOpen,
  swipeRestOffset,
  SWIPE_ACTIONS_WIDTH,
} from '../src/lib/swipe-actions.mjs';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

describe('şarj kaydı güncelleme ve silme', () => {
  let store;
  let vehicle;

  beforeEach(() => {
    store = createDemoStore(memoryStorage());
    vehicle = store.saveVehicle({
      brand: 'Togg',
      model: 'T10X',
      batteryKwh: 88,
      sockets: 'DC CCS + AC Type 2',
    });
  });

  it('güncelleme aynı kaydı değiştirir, yeni kayıt açmaz', () => {
    const created = store.addCheckin({
      stationNo: 'demo-park-turk',
      vehicleId: vehicle.id,
      connectorType: 'DC_CCS',
      energyKwh: 12.5,
      totalCostTry: 320.5,
      status: 'success',
    });
    store.updateCheckin(created.id, {
      connectorType: 'AC_TYPE2',
      energyKwh: 22,
      totalCostTry: 148.75,
      status: 'issue',
      issueTags: ['ariza'],
      note: 'Arıza. Soket çalışmadı',
    });
    const history = store.getHistory();
    assert.equal(history.length, 1);
    assert.equal(history[0].id, created.id);
    assert.equal(history[0].connectorType, 'AC_TYPE2');
    assert.equal(history[0].energyKwh, 22);
    assert.equal(history[0].totalCostTry, 148.75);
    assert.equal(history[0].status, 'issue');
    const summary = store.getSpendingSummary();
    assert.equal(summary[0].totalEnergyKwh, 22);
    assert.equal(summary[0].totalCostTry, 148.75);
    assert.equal(summary[0].checkinCount, 1);
  });

  it('silme kaydı ve özet toplamlarını düşürür', () => {
    const first = store.addCheckin({
      stationNo: 'demo-park-turk',
      vehicleId: vehicle.id,
      connectorType: 'DC_CCS',
      energyKwh: 10,
      totalCostTry: 100,
      status: 'success',
    });
    store.addCheckin({
      stationNo: 'demo-park-turk',
      vehicleId: vehicle.id,
      connectorType: 'DC_CCS',
      energyKwh: 20,
      totalCostTry: 50,
      status: 'success',
    });
    store.deleteCheckin(first.id);
    const history = store.getHistory();
    assert.equal(history.length, 1);
    assert.equal(history[0].energyKwh, 20);
    const summary = store.getSpendingSummary();
    assert.equal(summary[0].totalEnergyKwh, 20);
    assert.equal(summary[0].totalCostTry, 50);
    const detail = store.getStationDetail('demo-park-turk');
    assert.equal(
      detail.checkins.some((item) => item.id === first.id),
      false,
    );
  });

  it('silinen kaydı geri yükler', () => {
    const created = store.addCheckin({
      stationNo: 'demo-park-turk',
      vehicleId: vehicle.id,
      connectorType: 'DC_CCS',
      energyKwh: 18,
      totalCostTry: 210,
      status: 'success',
    });
    const removed = store.deleteCheckin(created.id);
    store.restoreCheckin(removed);
    assert.equal(store.getHistory()[0].id, created.id);
    assert.equal(store.getSpendingSummary()[0].totalCostTry, 210);
  });

  it('topluluk kaydını güncellemez veya silmez', () => {
    assert.throws(() => store.updateCheckin('seed-1', { connectorType: 'DC_CCS', status: 'success' }));
    assert.throws(() => store.deleteCheckin('seed-1'));
  });
});

describe('düzenleme formu ön doldurma', () => {
  it('fiyat maskesi kayıtlı tutarı geri getirir', () => {
    const form = chargeFormFromCheckin({
      connectorType: 'DC_CCS',
      energyKwh: 12.5,
      totalCostTry: 1234.5,
      status: 'success',
      note: '',
    });
    assert.equal(form.energy, '12,5');
    assert.equal(form.price, '1.234,50');
    const parsed = chargeFormValues({ energy: form.energy, price: form.price, status: 'success' });
    assert.equal(parsed.error, '');
    assert.equal(parsed.energyKwh, 12.5);
    assert.equal(parsed.totalCostTry, 1234.5);
    assert.equal(parseTryAmount(form.price), 1234.5);
  });

  it('sorun notundan nedeni ayırır', () => {
    const form = chargeFormFromCheckin({
      connectorType: 'AC_TYPE2',
      energyKwh: 22,
      totalCostTry: 148,
      status: 'issue',
      issueTags: ['yer_dolu'],
      note: 'Yer dolu. 2. soket kapalıydı',
    });
    assert.equal(form.status, 'issue');
    assert.equal(form.issueReason, 'yer_dolu');
    assert.equal(form.note, '2. soket kapalıydı');
  });
});

describe('kaydırma eşiği', () => {
  it('küçük harekette eksen kilitlemez', () => {
    assert.equal(lockSwipeAxis(4, 3), null);
  });

  it('yatay hareketi dikey kaydırmadan ayırır', () => {
    assert.equal(lockSwipeAxis(-24, 6), 'x');
    assert.equal(lockSwipeAxis(4, 30), 'y');
  });

  it('yalnızca sola kaydırır ve işlem genişliğini aşmaz', () => {
    assert.equal(clampSwipeOffset(0, 40), 0);
    assert.equal(clampSwipeOffset(0, -40), -40);
    assert.equal(clampSwipeOffset(0, -400), -SWIPE_ACTIONS_WIDTH);
  });

  it('eşik üstünde açılır, altında kapanır', () => {
    assert.equal(shouldSnapSwipeOpen(-20), false);
    assert.equal(shouldSnapSwipeOpen(-80), true);
    assert.equal(swipeRestOffset(true), -SWIPE_ACTIONS_WIDTH);
    assert.equal(swipeRestOffset(false), 0);
  });
});

describe('kayıt yetkisi', () => {
  it('yalnızca kullanıcının kendi kaydını yönetmesine izin verir', () => {
    assert.equal(canManageCheckin({ id: 'chk-1', mine: true }), true);
    assert.equal(canManageCheckin({ id: 'seed-1', mine: false }), false);
    assert.equal(assertOwnCheckinId(' chk-1 '), 'chk-1');
    assert.throws(() => assertOwnCheckinId(''));
  });
});

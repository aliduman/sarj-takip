import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERIODS,
  filterStationCheckins,
  isOwnVehicle,
  matchesVehicleQuery,
  periodStart,
} from '../src/lib/filters.mjs';
import { formatDistance, formatChargeTime, connectorLabel, pinKind } from '../src/lib/format.mjs';
import { haversineMeters, sortByDistance } from '../src/lib/geo.mjs';

const NOW = new Date('2026-12-21T15:00:00+03:00');

const RECORDS = [
  { id: '1', vehicleBrand: 'Togg', vehicleModel: 'T10X', chargedAt: '2026-12-21T14:32:00+03:00' },
  { id: '2', vehicleBrand: 'Tesla', vehicleModel: 'Model Y', chargedAt: '2026-12-20T19:05:00+03:00' },
  { id: '3', vehicleBrand: 'BYD', vehicleModel: 'Atto 3', chargedAt: '2026-12-19T11:00:00+03:00' },
  { id: '4', vehicleBrand: 'Togg', vehicleModel: 'T10X', chargedAt: '2026-12-17T09:10:00+03:00' },
  { id: '5', vehicleBrand: 'Hyundai', vehicleModel: 'Ioniq 5', chargedAt: '2026-11-02T08:00:00+03:00' },
];

describe('istasyon detay filtreleri (§7.2)', () => {
  it('günlük filtre yalnızca bugünün kayıtlarını bırakır', () => {
    const list = filterStationCheckins(RECORDS, { period: 'day', query: '', now: NOW });
    assert.deepEqual(list.map((r) => r.id), ['1']);
  });

  it('aylık filtre son 30 günü kapsar', () => {
    const list = filterStationCheckins(RECORDS, { period: 'month', query: '', now: NOW });
    assert.deepEqual(list.map((r) => r.id), ['1', '2', '3', '4']);
  });

  it('marka veya model araması büyük/küçük harf duyarsızdır', () => {
    const list = filterStationCheckins(RECORDS, { period: 'year', query: 'tesla', now: NOW });
    assert.equal(list.length, 1);
    assert.equal(list[0].vehicleModel, 'Model Y');
    assert.equal(matchesVehicleQuery(RECORDS[0], 't10x'), true);
  });

  it('kendi araç vurgusu marka ve modeli birlikte eşler', () => {
    assert.equal(isOwnVehicle(RECORDS[0], { brand: 'Togg', model: 'T10X' }), true);
    assert.equal(isOwnVehicle(RECORDS[1], { brand: 'Togg', model: 'T10X' }), false);
    assert.equal(isOwnVehicle(RECORDS[0], { brand: 'Togg', model: 'T10F' }), false);
  });

  it('zaman pencereleri günlük/haftalık/aylık/yıllık olarak tanımlıdır', () => {
    assert.deepEqual(PERIODS.map((p) => p.id), ['day', 'week', 'month', 'year']);
    assert.ok(periodStart('week', NOW) < NOW);
  });
});

describe('biçimlendirme ve mesafe', () => {
  it('mesafeyi metre ve kilometre olarak yazar', () => {
    assert.equal(formatDistance(80), '80 m');
    assert.equal(formatDistance(1200), '1,2 km');
  });

  it('şarj zamanını Bugün / Dün / gün ay olarak yazar', () => {
    assert.equal(formatChargeTime('2026-12-21T14:32:00+03:00', NOW), 'Bugün 14:32');
    assert.equal(formatChargeTime('2026-12-20T19:05:00+03:00', NOW), 'Dün 19:05');
    assert.equal(formatChargeTime('2026-12-19T11:00:00+03:00', NOW), '19 Ara');
  });

  it('soket etiketlerini DC CCS ve AC Type 2 olarak gösterir', () => {
    assert.equal(connectorLabel('DC_CCS'), 'DC CCS');
    assert.equal(connectorLabel('AC_TYPE2'), 'AC Type 2');
  });

  it('pin türünü DC / AC / nötr olarak seçer', () => {
    assert.equal(pinKind({ hasDc: true, hasAc: true }), 'dc');
    assert.equal(pinKind({ hasDc: false, hasAc: true }), 'ac');
    assert.equal(pinKind({ hasDc: false, hasAc: false }), '');
  });

  it('yakın istasyonları mesafeye göre sıralar', () => {
    const origin = { lat: 40.9905, lng: 29.0285 };
    const stations = [
      { stationNo: 'b', lat: 40.996, lng: 29.04 },
      { stationNo: 'a', lat: 40.9906, lng: 29.0286 },
    ];
    const sorted = sortByDistance(stations, origin);
    assert.equal(sorted[0].stationNo, 'a');
    assert.ok(haversineMeters(origin, stations[1]) < 50);
  });
});

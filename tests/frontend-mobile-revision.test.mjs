import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENT_FILTERS,
  filterStationsByCurrent,
  groupCheckinsByDay,
  filterCheckinsByDateRange,
  matchesCurrentFilter,
} from '../src/lib/filters.mjs';
import {
  formatTryInput,
  parseTryAmount,
  formatTryDisplay,
  pinKind,
  connectorKind,
} from '../src/lib/format.mjs';

const STATIONS = [
  { stationNo: 'ac', hasAc: true, hasDc: false },
  { stationNo: 'dc', hasAc: false, hasDc: true },
  { stationNo: 'both', hasAc: true, hasDc: true },
  { stationNo: 'none', hasAc: false, hasDc: false },
];

const HISTORY = [
  { id: '1', chargedAt: '2026-12-21T14:32:00+03:00' },
  { id: '2', chargedAt: '2026-12-21T09:05:00+03:00' },
  { id: '3', chargedAt: '2026-12-20T19:05:00+03:00' },
  { id: '4', chargedAt: '2026-12-18T11:00:00+03:00' },
];

describe('AC / DC istasyon filtresi', () => {
  it('Tümü / AC / DC seçeneklerini tanımlar', () => {
    assert.deepEqual(
      CURRENT_FILTERS.map((item) => item.id),
      ['all', 'ac', 'dc'],
    );
  });

  it('AC filtresi AC soketi olan istasyonları bırakır', () => {
    assert.deepEqual(
      filterStationsByCurrent(STATIONS, 'ac').map((item) => item.stationNo),
      ['ac', 'both'],
    );
    assert.equal(matchesCurrentFilter(STATIONS[1], 'ac'), false);
  });

  it('DC filtresi DC soketi olan istasyonları bırakır', () => {
    assert.deepEqual(
      filterStationsByCurrent(STATIONS, 'dc').map((item) => item.stationNo),
      ['dc', 'both'],
    );
  });

  it('Tümü tüm istasyonları bırakır', () => {
    assert.equal(filterStationsByCurrent(STATIONS, 'all').length, 4);
  });
});

describe('pin türü ve soket seçimi', () => {
  it('AC filtresinde karma istasyonu AC pin gösterir', () => {
    assert.equal(pinKind({ hasDc: true, hasAc: true }, 'ac'), 'ac');
    assert.equal(pinKind({ hasDc: true, hasAc: true }, 'dc'), 'dc');
    assert.equal(pinKind({ hasDc: true, hasAc: true }), 'dc');
  });

  it('konektör türünü AC veya DC olarak ayırır', () => {
    assert.equal(connectorKind('AC_TYPE2'), 'ac');
    assert.equal(connectorKind('DC_CCS'), 'dc');
  });
});

describe('Türkçe fiyat maskesi', () => {
  it('yazarken virgüllü ondalık maske üretir', () => {
    assert.equal(formatTryInput('12'), '12');
    assert.equal(formatTryInput('12,5'), '12,5');
    assert.equal(formatTryInput('12.5'), '12,5');
    assert.equal(formatTryInput('12,509'), '12,50');
    assert.equal(formatTryInput('abc12,5x'), '12,5');
    assert.equal(formatTryInput('1234'), '1.234');
    assert.equal(formatTryInput('1234,5'), '1.234,5');
  });

  it('gösterimi 12,50 TL biçiminde tamamlar', () => {
    assert.equal(formatTryDisplay('12,5'), '12,50');
    assert.equal(formatTryDisplay('12'), '12,00');
    assert.equal(formatTryDisplay(''), '');
  });

  it('kayıt için sayısal değeri doğru çözer', () => {
    assert.equal(parseTryAmount('12,50'), 12.5);
    assert.equal(parseTryAmount('12,5'), 12.5);
    assert.equal(parseTryAmount('12.50'), 12.5);
    assert.equal(parseTryAmount('1.250,50'), 1250.5);
    assert.equal(parseTryAmount('12.345'), 12345);
    assert.equal(Number.isNaN(parseTryAmount('')), true);
  });
});

describe('şarj kayıtları takvim filtresi', () => {
  it('kayıtları güne göre gruplar', () => {
    const groups = groupCheckinsByDay(HISTORY, new Date('2026-12-21T15:00:00+03:00'));
    assert.deepEqual(
      groups.map((group) => group.day),
      ['2026-12-21', '2026-12-20', '2026-12-18'],
    );
    assert.equal(groups[0].label, 'Bugün');
    assert.equal(groups[1].label, 'Dün');
    assert.deepEqual(
      groups[0].records.map((item) => item.id),
      ['1', '2'],
    );
  });

  it('tek tarih seçilince yalnızca o günü bırakır', () => {
    const list = filterCheckinsByDateRange(HISTORY, { from: '2026-12-21', to: '2026-12-21' });
    assert.deepEqual(
      list.map((item) => item.id),
      ['1', '2'],
    );
  });

  it('tarih aralığı seçilince aralıktaki günleri bırakır', () => {
    const list = filterCheckinsByDateRange(HISTORY, { from: '2026-12-18', to: '2026-12-20' });
    assert.deepEqual(
      list.map((item) => item.id),
      ['3', '4'],
    );
  });

  it('filtre boşken tüm kayıtları bırakır', () => {
    assert.equal(filterCheckinsByDateRange(HISTORY, { from: '', to: '' }).length, 4);
  });
});

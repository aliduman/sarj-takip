import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STATION_HISTORY_PREVIEW_COUNT,
  filterCheckinsByDateRange,
  filterStationCheckins,
  hasMoreStationCheckins,
  previewStationCheckins,
} from '../src/lib/filters.mjs';

const NOW = new Date('2026-12-21T15:00:00+03:00');

const RECORDS = [
  { id: '1', vehicleBrand: 'Togg', vehicleModel: 'T10X', chargedAt: '2026-12-21T14:32:00+03:00' },
  { id: '2', vehicleBrand: 'Tesla', vehicleModel: 'Model Y', chargedAt: '2026-12-20T19:05:00+03:00' },
  { id: '3', vehicleBrand: 'BYD', vehicleModel: 'Atto 3', chargedAt: '2026-12-19T11:00:00+03:00' },
  { id: '4', vehicleBrand: 'Togg', vehicleModel: 'T10X', chargedAt: '2026-12-17T09:10:00+03:00' },
];

describe('istasyon geçmişi önizlemesi', () => {
  it('yalnızca en yeni 2 kaydı gösterir', () => {
    assert.equal(STATION_HISTORY_PREVIEW_COUNT, 2);
    assert.deepEqual(
      previewStationCheckins(RECORDS).map((item) => item.id),
      ['1', '2'],
    );
  });

  it('2 veya daha az kayıtta Tümünü gör gizlenir', () => {
    assert.equal(hasMoreStationCheckins(RECORDS.slice(0, 2)), false);
    assert.equal(hasMoreStationCheckins(RECORDS.slice(0, 1)), false);
    assert.equal(hasMoreStationCheckins([]), false);
  });

  it('2 kayıttan fazlasında Tümünü gör gösterilir', () => {
    assert.equal(hasMoreStationCheckins(RECORDS), true);
  });

  it('tam listede arama, dönem ve tarih birlikte uygulanır', () => {
    const searched = filterStationCheckins(RECORDS, { period: 'month', query: 'togg', now: NOW });
    const dated = filterCheckinsByDateRange(searched, { from: '2026-12-17', to: '2026-12-17' });
    assert.deepEqual(
      dated.map((item) => item.id),
      ['4'],
    );
  });
});

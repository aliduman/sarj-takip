import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  extractStationRecords,
  parsePowerKw,
  parseCoordinate,
  normalizeStation,
  normalizeSnapshot,
  chunkArray,
} from '../scripts/lib/epdk-parse.mjs';

const fixturePath = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/epdk.sample.json');

describe('extractStationRecords', () => {
  it('reads the official envelope with data array', () => {
    const records = extractStationRecords({
      statusCode: 200,
      numRows: 1,
      data: [{ sarjIstasyonuNo: 'ŞRJ/1' }],
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].sarjIstasyonuNo, 'ŞRJ/1');
  });

  it('accepts a bare array payload', () => {
    const records = extractStationRecords([{ sarjIstasyonuNo: 'ŞRJ/2' }]);
    assert.equal(records[0].sarjIstasyonuNo, 'ŞRJ/2');
  });

  it('rejects unknown envelopes', () => {
    assert.throws(() => extractStationRecords({ statusCode: 200 }), /istasyon/i);
  });
});

describe('parsePowerKw and parseCoordinate', () => {
  it('parses numeric strings including comma decimals', () => {
    assert.equal(parsePowerKw('180'), 180);
    assert.equal(parsePowerKw('22,5'), 22.5);
    assert.equal(parsePowerKw(60), 60);
    assert.equal(parseCoordinate('41,0082'), 41.0082);
  });

  it('returns null for empty or invalid values', () => {
    assert.equal(parsePowerKw(''), null);
    assert.equal(parsePowerKw('abc'), null);
    assert.equal(parseCoordinate(null), null);
  });
});

describe('normalizeStation', () => {
  it('maps EPDK fields, green flag, sockets and aggregates', () => {
    const station = normalizeStation({
      sarjIstasyonuNo: 'ŞRJ/8005',
      sarjIstasyonuAdi: 'Örnek İstasyon',
      marka: 'Örnek Enerji',
      sarjIstasyonuIsletmecisi: 'Örnek İşletmeci',
      adres: 'İstanbul',
      hizmetSekli: 'HALKA_ACIK',
      yesilSarjIstasyonuMu: 'EVET',
      enlem: '41,015',
      boylam: '28.979',
      soketler: [
        { soketNo: 'SKT/1', soketTipi: 'AC', soketTuru: 'AC_TYPE2', soketGucu: '22' },
        { soketNo: 'SKT/2', soketTipi: 'DC', soketTuru: 'DC_CCS', soketGucu: '180' },
      ],
    });

    assert.equal(station.station_no, 'ŞRJ/8005');
    assert.equal(station.name, 'Örnek İstasyon');
    assert.equal(station.network_brand, 'Örnek Enerji');
    assert.equal(station.is_green, true);
    assert.equal(station.lat, 41.015);
    assert.equal(station.lng, 28.979);
    assert.equal(station.has_ac, true);
    assert.equal(station.has_dc, true);
    assert.equal(station.ac_socket_count, 1);
    assert.equal(station.dc_socket_count, 1);
    assert.equal(station.max_power_kw, 180);
    assert.equal(station.sockets.length, 2);
    assert.equal(station.sockets[1].power_kw, 180);
    assert.equal(station.sockets[1].connector_type, 'DC_CCS');
  });

  it('treats non-EVET green flag as false and skips invalid coordinates', () => {
    const skipped = normalizeStation({
      sarjIstasyonuNo: 'ŞRJ/9',
      sarjIstasyonuAdi: 'Eksik',
      yesilSarjIstasyonuMu: 'HAYIR',
      enlem: 'x',
      boylam: '29',
      soketler: [],
    });
    assert.equal(skipped, null);
  });
});

describe('normalizeSnapshot', () => {
  it('normalizes the local fixture and applies --limit', async () => {
    const payload = JSON.parse(await readFile(fixturePath, 'utf8'));
    const all = normalizeSnapshot(payload);
    assert.ok(all.stations.length >= 3);
    assert.ok(all.sockets.length >= 3);
    const limited = normalizeSnapshot(payload, { limit: 1 });
    assert.equal(limited.stations.length, 1);
  });
});

describe('chunkArray', () => {
  it('splits rows into 500-1000 sized batches', () => {
    const rows = Array.from({ length: 1250 }, (_, i) => i);
    const chunks = chunkArray(rows, 750);
    assert.equal(chunks.length, 2);
    assert.equal(chunks[0].length, 750);
    assert.equal(chunks[1].length, 500);
  });
});

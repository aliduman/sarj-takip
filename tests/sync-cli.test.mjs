import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseArgs,
  resolveSource,
  buildEpdkListRequest,
  formatEpdkHttpError,
} from '../scripts/sync-epdk.mjs';

describe('sync CLI', () => {
  it('parses dry-run, limit and file flags', () => {
    const args = parseArgs(['--dry-run', '--limit', '10', '--file', 'data/epdk.sample.json']);
    assert.equal(args.dryRun, true);
    assert.equal(args.limit, 10);
    assert.equal(args.file, 'data/epdk.sample.json');
  });

  it('prefers --file, then EPDK_LOCAL_JSON, then remote URL', () => {
    assert.deepEqual(
      resolveSource({ file: 'local.json' }, { EPDK_LOCAL_JSON: 'env.json' }),
      { type: 'file', path: 'local.json' },
    );
    assert.deepEqual(
      resolveSource({}, { EPDK_LOCAL_JSON: 'env.json' }),
      { type: 'file', path: 'env.json' },
    );
    assert.equal(resolveSource({}, {}).type, 'remote');
  });
});

describe('EPDK liste isteği', () => {
  it('Swagger ile uyumlu GET, JSON başlıkları ve zorunlu gövde üretir', () => {
    const request = buildEpdkListRequest('https://apigateway.epdk.gov.tr/sarjIstasyonlari/');
    assert.equal(request.method, 'GET');
    assert.equal(request.url, 'https://apigateway.epdk.gov.tr/sarjIstasyonlari/');
    assert.equal(request.headers.Accept, 'application/json');
    assert.equal(request.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.body), {
      lisansNo: '?',
      sarjIstasyonuNo: '?',
      markaAdi: '?',
      yesilSarjIstasyonuMu: '?',
      sarjIstasyonuAdi: '?',
      hizmetSekli: '?',
    });
  });

  it('hata mesajına yanıt gövdesinin kısaltılmış halini ekler', () => {
    const body = `{"message":"${'x'.repeat(400)}"}`;
    const message = formatEpdkHttpError(400, body);
    assert.match(message, /HTTP 400/);
    assert.ok(message.length < 360);
    assert.match(message, /\{"message":"/);
    assert.doesNotMatch(message, /SUPABASE_SERVICE_ROLE_KEY/);
  });
});

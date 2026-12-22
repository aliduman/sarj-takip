#!/usr/bin/env node
/**
 * İdempotent EPDK -> Supabase senkronizasyonu.
 * EPDK liste servisi saatte 1 istekle sınırlıdır; bu script tek GET yapar ve yeniden denemez.
 */

import { readFile } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { chunkArray, normalizeSnapshot } from './lib/epdk-parse.mjs';

const DEFAULT_EPDK_URL = 'https://apigateway.epdk.gov.tr/sarjIstasyonlari/';
const DEFAULT_BATCH_SIZE = 750;
const EPDK_ERROR_BODY_LIMIT = 300;

// Swagger: GET /sarjIstasyonlari/ gövdesi zorunlu JSON filtredir. "?" tüm kayıtları ister.
export const EPDK_LIST_FILTER = {
  lisansNo: '?',
  sarjIstasyonuNo: '?',
  markaAdi: '?',
  yesilSarjIstasyonuMu: '?',
  sarjIstasyonuAdi: '?',
  hizmetSekli: '?',
};

export function parseArgs(argv) {
  const args = {
    dryRun: false,
    limit: null,
    file: null,
    batchSize: DEFAULT_BATCH_SIZE,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dry-run') args.dryRun = true;
    else if (token === '--limit') args.limit = Number(argv[++i]);
    else if (token === '--file') args.file = argv[++i];
    else if (token === '--batch-size') args.batchSize = Number(argv[++i]);
    else if (token === '--help' || token === '-h') args.help = true;
  }

  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit <= 0)) {
    throw new Error('--limit pozitif bir tamsayı olmalıdır');
  }

  args.batchSize = Math.min(1000, Math.max(500, Number(args.batchSize) || DEFAULT_BATCH_SIZE));
  return args;
}

export function resolveSource(args, env = process.env) {
  if (args.file) return { type: 'file', path: args.file };
  if (env.EPDK_LOCAL_JSON) return { type: 'file', path: env.EPDK_LOCAL_JSON };
  return { type: 'remote', url: env.EPDK_API_URL || DEFAULT_EPDK_URL };
}

export function buildEpdkListRequest(url) {
  return {
    url,
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(EPDK_LIST_FILTER),
  };
}

export function formatEpdkHttpError(status, bodyText) {
  const snippet = String(bodyText ?? '').replace(/\s+/g, ' ').trim().slice(0, EPDK_ERROR_BODY_LIMIT);
  return snippet
    ? `EPDK isteği başarısız: HTTP ${status}: ${snippet}`
    : `EPDK isteği başarısız: HTTP ${status}`;
}

// Node fetch GET/HEAD ile gövde göndermez; EPDK Swagger ise GET + JSON body ister.
function requestEpdkJson(request) {
  return new Promise((resolve, reject) => {
    const target = new URL(request.url);
    const transport = target.protocol === 'https:' ? https : http;
    const req = transport.request(
      target,
      {
        method: request.method,
        headers: {
          ...request.headers,
          'Content-Length': Buffer.byteLength(request.body),
        },
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.end(request.body);
  });
}

async function loadPayload(source) {
  if (source.type === 'file') {
    const raw = await readFile(path.resolve(source.path), 'utf8');
    return JSON.parse(raw);
  }

  const response = await requestEpdkJson(buildEpdkListRequest(source.url));
  if (response.status < 200 || response.status >= 300) {
    throw new Error(formatEpdkHttpError(response.status, response.text));
  }

  return JSON.parse(response.text);
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} tanımlı değil`);
  return value;
}

async function upsertBatches(client, table, rows, batchSize, onConflict) {
  for (const chunk of chunkArray(rows, batchSize)) {
    const { error } = await client.from(table).upsert(chunk, { onConflict });
    if (error) throw new Error(`${table} upsert hatası: ${error.message}`);
  }
}

async function deactivateMissing(client, table, key, activeKeys, batchSize) {
  const { data, error } = await client.from(table).select(key).eq('is_active', true);
  if (error) throw new Error(`${table} aktif kayıtlar okunamadı: ${error.message}`);

  const activeSet = new Set(activeKeys);
  const stale = (data ?? []).map((row) => row[key]).filter((id) => !activeSet.has(id));

  for (const chunk of chunkArray(stale, batchSize)) {
    const { error: updateError } = await client.from(table).update({ is_active: false }).in(key, chunk);
    if (updateError) throw new Error(`${table} pasifleştirme hatası: ${updateError.message}`);
  }

  return stale.length;
}

export async function syncEpdk(options = {}) {
  const args = { ...parseArgs([]), ...options };
  const source = resolveSource(args, process.env);
  const payload = await loadPayload(source);
  const snapshot = normalizeSnapshot(payload, { limit: args.limit ?? undefined });
  const syncedAt = new Date().toISOString();
  const stations = snapshot.stations.map((station) => ({ ...station, synced_at: syncedAt, is_active: true }));
  const sockets = snapshot.sockets.map((socket) => ({ ...socket, is_active: true }));
  const partial = Boolean(args.limit);

  const summary = {
    source,
    sourceCount: snapshot.sourceCount,
    stationCount: stations.length,
    socketCount: sockets.length,
    skippedCount: snapshot.skipped.length,
    deactivatedStations: 0,
    deactivatedSockets: 0,
    dryRun: Boolean(args.dryRun),
    partial,
  };

  if (args.dryRun) {
    return { ...summary, skipped: snapshot.skipped };
  }

  const client = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await upsertBatches(client, 'stations', stations, args.batchSize, 'station_no');
  await upsertBatches(client, 'station_sockets', sockets, args.batchSize, 'socket_no');

  if (!partial) {
    summary.deactivatedStations = await deactivateMissing(
      client,
      'stations',
      'station_no',
      stations.map((row) => row.station_no),
      args.batchSize,
    );
    summary.deactivatedSockets = await deactivateMissing(
      client,
      'station_sockets',
      'socket_no',
      sockets.map((row) => row.socket_no),
      args.batchSize,
    );
  }

  return summary;
}

function printHelp() {
  console.log(`Kullanım: node scripts/sync-epdk.mjs [--dry-run] [--limit N] [--file yol] [--batch-size 750]

Kaynak sırası: --file, EPDK_LOCAL_JSON, EPDK_API_URL veya ${DEFAULT_EPDK_URL}
Tam senkronizasyonda listede olmayan istasyon/soketler silinmez, is_active=false yapılır.
--limit kullanıldığında pasifleştirme yapılmaz.`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }

  syncEpdk(args)
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
    })
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}

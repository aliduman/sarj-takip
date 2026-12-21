import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'supabase/migrations');

async function loadMigrations() {
  const files = (await readdir(migrationsDir)).filter((name) => name.endsWith('.sql')).sort();
  assert.ok(files.length >= 1, 'en az bir migration dosyası olmalı');
  const sql = (await Promise.all(files.map((file) => readFile(path.join(migrationsDir, file), 'utf8')))).join('\n');
  return { files, sql };
}

describe('migration doğrulaması', () => {
  it('enables PostGIS and required tables', async () => {
    const { sql } = await loadMigrations();
    assert.match(sql, /create extension if not exists postgis/i);
    for (const table of ['stations', 'station_sockets', 'profiles', 'user_vehicles', 'charge_checkins', 'station_flags']) {
      assert.match(sql, new RegExp(`create table(?: if not exists)? public\\.${table}`, 'i'));
      assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    }
  });

  it('defines station geography, gist index and soft-delete flag', async () => {
    const { sql } = await loadMigrations();
    assert.match(sql, /geography\s*\(\s*point\s*,\s*4326\s*\)/i);
    assert.match(sql, /using gist\s*\(\s*location\s*\)/i);
    assert.match(sql, /is_active boolean not null default true/i);
    assert.match(sql, /station_no text primary key/i);
  });

  it('adds RLS ownership policies and vehicle ownership check', async () => {
    const { sql } = await loadMigrations();
    assert.match(sql, /auth\.uid\(\)/i);
    assert.match(sql, /user_vehicles_one_default/i);
    assert.match(sql, /vehicle_id is null or exists/i);
    assert.match(sql, /to anon,\s*authenticated/i);
  });

  it('defines community RPCs without returning user_id in result columns', async () => {
    const { sql } = await loadMigrations();
    assert.match(sql, /create or replace function public\.get_stations_in_bounds/i);
    assert.match(sql, /create or replace function public\.get_station_detail/i);
    assert.match(sql, /create or replace function public\.get_my_vehicle_spending_summary/i);
    assert.match(sql, /create or replace function public\.get_my_station_spending_history/i);
    assert.match(sql, /security definer/i);
    assert.match(sql, /set search_path = public, extensions/i);

    const detailMatch = sql.match(/create or replace function public\.get_station_detail[\s\S]*?\$\$;/i);
    assert.ok(detailMatch, 'get_station_detail gövdesi bulunamadı');
    assert.doesNotMatch(detailMatch[0], /'user_id'/);
    assert.doesNotMatch(detailMatch[0], /"user_id"/);
  });

  it('computes unit price and socket type in a trigger', async () => {
    const { sql } = await loadMigrations();
    assert.match(sql, /round\s*\(\s*new\.total_cost_try\s*\/\s*new\.energy_kwh\s*,\s*4\s*\)/i);
    assert.match(sql, /like 'AC%'/i);
    assert.match(sql, /like 'DC%'/i);
  });
});

/**
 * EPDK şarj istasyonu yanıtını uygulama şemasına dönüştürür.
 */

const ENVELOPE_KEYS = ['data', 'stations', 'sarjIstasyonlari', 'items', 'results'];

export function parseNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const parsed = Number(value.trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function parsePowerKw(value) {
  return parseNumber(value);
}

export function parseCoordinate(value) {
  return parseNumber(value);
}

export function extractStationRecords(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') {
    throw new Error('EPDK yanıtı nesne veya dizi olmalıdır');
  }

  for (const key of ENVELOPE_KEYS) {
    if (Array.isArray(payload[key])) return payload[key];
  }

  throw new Error('EPDK yanıtında istasyon listesi bulunamadı');
}

function text(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function normalizeSocketType(value, connectorType) {
  const raw = text(value)?.toUpperCase() ?? '';
  if (raw === 'AC' || raw === 'DC') return raw;
  const connector = text(connectorType)?.toUpperCase() ?? '';
  if (connector.startsWith('AC')) return 'AC';
  if (connector.startsWith('DC')) return 'DC';
  return raw || null;
}

function normalizeSocket(raw, stationNo) {
  const socketNo = text(raw?.soketNo ?? raw?.socket_no);
  if (!socketNo) return null;

  const connectorType = text(raw?.soketTuru ?? raw?.connector_type);
  const socketType = normalizeSocketType(raw?.soketTipi ?? raw?.socket_type, connectorType);

  return {
    socket_no: socketNo,
    station_no: stationNo,
    socket_type: socketType,
    connector_type: connectorType,
    power_kw: parsePowerKw(raw?.soketGucu ?? raw?.power_kw),
    is_active: true,
  };
}

export function normalizeStation(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const stationNo = text(raw.sarjIstasyonuNo ?? raw.station_no);
  const name = text(raw.sarjIstasyonuAdi ?? raw.name);
  const lat = parseCoordinate(raw.enlem ?? raw.lat);
  const lng = parseCoordinate(raw.boylam ?? raw.lng);

  if (!stationNo || !name || lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const sockets = Array.isArray(raw.soketler) ? raw.soketler : [];
  const normalizedSockets = sockets
    .map((socket) => normalizeSocket(socket, stationNo))
    .filter(Boolean);

  const acSockets = normalizedSockets.filter((socket) => socket.socket_type === 'AC');
  const dcSockets = normalizedSockets.filter((socket) => socket.socket_type === 'DC');
  const powers = normalizedSockets
    .map((socket) => socket.power_kw)
    .filter((value) => value !== null);

  const green = text(raw.yesilSarjIstasyonuMu ?? raw.is_green);
  const isGreen = green === true || String(green ?? '').toLocaleUpperCase('tr') === 'EVET';

  return {
    station_no: stationNo,
    name,
    network_brand: text(raw.marka ?? raw.network_brand),
    operator_name: text(raw.sarjIstasyonuIsletmecisi ?? raw.operator_name),
    address: text(raw.adres ?? raw.address),
    service_type: text(raw.hizmetSekli ?? raw.service_type),
    is_green: isGreen,
    lat,
    lng,
    has_ac: acSockets.length > 0,
    has_dc: dcSockets.length > 0,
    ac_socket_count: acSockets.length,
    dc_socket_count: dcSockets.length,
    max_power_kw: powers.length ? Math.max(...powers) : null,
    is_active: true,
    sockets: normalizedSockets,
  };
}

export function normalizeSnapshot(payload, { limit } = {}) {
  const records = extractStationRecords(payload);
  const sliced = Number.isInteger(limit) && limit > 0 ? records.slice(0, limit) : records;
  const stations = [];
  const sockets = [];
  const skipped = [];
  const seenStations = new Set();
  const seenSockets = new Set();

  for (const [index, raw] of sliced.entries()) {
    const station = normalizeStation(raw);
    if (!station) {
      skipped.push({ index, station_no: raw?.sarjIstasyonuNo ?? null, reason: 'eksik veya geçersiz alan' });
      continue;
    }
    if (seenStations.has(station.station_no)) {
      skipped.push({ index, station_no: station.station_no, reason: 'yinelenen istasyon' });
      continue;
    }
    seenStations.add(station.station_no);

    const { sockets: stationSockets, ...stationRow } = station;
    stations.push(stationRow);

    for (const socket of stationSockets) {
      if (seenSockets.has(socket.socket_no)) continue;
      seenSockets.add(socket.socket_no);
      sockets.push(socket);
    }
  }

  return {
    stations,
    sockets,
    skipped,
    sourceCount: records.length,
  };
}

export function chunkArray(rows, size) {
  const batchSize = Math.min(1000, Math.max(1, Number(size) || 750));
  const chunks = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    chunks.push(rows.slice(i, i + batchSize));
  }
  return chunks;
}

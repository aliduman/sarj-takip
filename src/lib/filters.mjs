export const PERIODS = [
  { id: 'day', label: 'Günlük' },
  { id: 'week', label: 'Haftalık' },
  { id: 'month', label: 'Aylık' },
  { id: 'year', label: 'Yıllık' },
];

export const CURRENT_FILTERS = [
  { id: 'all', label: 'Tümü' },
  { id: 'ac', label: 'AC' },
  { id: 'dc', label: 'DC' },
];

const ISTANBUL = 'Europe/Istanbul';
const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function istanbulYmd(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ISTANBUL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function chargeDayKey(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return istanbulYmd(date);
}

export function formatDayHeading(ymd, now = new Date()) {
  if (!ymd) return '';
  const current = now instanceof Date ? now : new Date(now);
  const today = istanbulYmd(current);
  if (ymd === today) return 'Bugün';
  const yesterday = istanbulYmd(new Date(current.getTime() - 24 * 60 * 60 * 1000));
  if (ymd === yesterday) return 'Dün';
  const [year, month, day] = ymd.split('-');
  return `${Number(day)} ${MONTHS_TR[Number(month) - 1]} ${year}`;
}

export function matchesCurrentFilter(station, filter = 'all') {
  if (filter === 'ac') return Boolean(station?.hasAc || station?.has_ac);
  if (filter === 'dc') return Boolean(station?.hasDc || station?.has_dc);
  return true;
}

export function filterStationsByCurrent(stations, filter = 'all') {
  return (stations || []).filter((station) => matchesCurrentFilter(station, filter));
}

export function filterCheckinsByDateRange(records, { from = '', to = '' } = {}) {
  if (!from && !to) return records || [];
  const start = from || to;
  const end = to || from;
  const min = start <= end ? start : end;
  const max = start <= end ? end : start;
  return (records || []).filter((record) => {
    const day = chargeDayKey(record.chargedAt);
    return day && day >= min && day <= max;
  });
}

export function groupCheckinsByDay(records, now = new Date()) {
  const groups = [];
  const index = new Map();
  for (const record of records || []) {
    const day = chargeDayKey(record.chargedAt);
    if (!day) continue;
    if (!index.has(day)) {
      const group = { day, label: formatDayHeading(day, now), records: [] };
      index.set(day, group);
      groups.push(group);
    }
    index.get(day).records.push(record);
  }
  return groups;
}

export function periodStart(period, now = new Date()) {
  const current = now instanceof Date ? now : new Date(now);
  if (period === 'day') {
    const ymd = istanbulYmd(current);
    return new Date(`${ymd}T00:00:00+03:00`);
  }
  const days = period === 'week' ? 7 : period === 'year' ? 365 : 30;
  return new Date(current.getTime() - days * 24 * 60 * 60 * 1000);
}

export function normalizeQuery(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('tr');
}

export function vehicleLabel(record) {
  return [record.vehicleBrand, record.vehicleModel].filter(Boolean).join(' ');
}

export function matchesVehicleQuery(record, query) {
  const q = normalizeQuery(query);
  if (!q) return true;
  return normalizeQuery(vehicleLabel(record)).includes(q);
}

export function isOwnVehicle(record, vehicle) {
  if (!vehicle?.brand) return false;
  const brandMatch =
    normalizeQuery(record.vehicleBrand) === normalizeQuery(vehicle.brand);
  if (!brandMatch) return false;
  if (!vehicle.model) return true;
  return normalizeQuery(record.vehicleModel) === normalizeQuery(vehicle.model);
}

export function foldSearchText(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

function searchWords(value) {
  return foldSearchText(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function wordStartsWith(value, query) {
  return searchWords(value).some((word) => word.startsWith(query));
}

export function stationSearchScore(station, query) {
  const q = foldSearchText(query);
  if (!q) return 1;
  const brand = station?.networkBrand || station?.network_brand || '';
  const name = station?.name || '';
  const address = station?.address || '';
  const foldedBrand = foldSearchText(brand);
  if (foldedBrand === q || foldedBrand.startsWith(q) || wordStartsWith(brand, q)) return 100;
  if (foldSearchText(name).startsWith(q) || wordStartsWith(name, q)) return 50;
  if (wordStartsWith(address, q)) return 20;
  return 0;
}

export function searchStationsByQuery(stations, query) {
  const list = stations || [];
  const q = foldSearchText(query);
  if (!q) return [...list];
  return list
    .map((station, index) => ({ station, index, score: stationSearchScore(station, q) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.station);
}

export function defaultDetailCurrent() {
  return 'all';
}

export const STATION_HISTORY_PREVIEW_COUNT = 2;

export function previewStationCheckins(records, count = STATION_HISTORY_PREVIEW_COUNT) {
  return [...(records || [])]
    .sort((a, b) => new Date(b.chargedAt).getTime() - new Date(a.chargedAt).getTime())
    .slice(0, count);
}

export function hasMoreStationCheckins(records, count = STATION_HISTORY_PREVIEW_COUNT) {
  return (records || []).length > count;
}

export function summarizeBrandCheckins(records) {
  const groups = new Map();
  for (const record of records || []) {
    const brand = record.vehicleBrand || 'Diğer';
    if (!groups.has(brand)) groups.set(brand, { brand, success: 0, issue: 0 });
    const row = groups.get(brand);
    if (record.status === 'issue') row.issue += 1;
    else row.success += 1;
  }
  return [...groups.values()]
    .sort((a, b) => b.success + b.issue - (a.success + a.issue) || a.brand.localeCompare(b.brand, 'tr'))
    .map((row) => {
      const parts = [];
      if (row.success) parts.push(`${row.success} sorunsuz`);
      if (row.issue) parts.push(`${row.issue} sorun`);
      return { ...row, label: `${row.brand}: ${parts.join(', ')}` };
    });
}

export function filterStationCheckins(records, { period = 'month', query = '', now = new Date() } = {}) {
  const start = periodStart(period, now);
  return (records || []).filter((record) => {
    const charged = new Date(record.chargedAt);
    if (Number.isNaN(charged.getTime()) || charged < start) return false;
    return matchesVehicleQuery(record, query);
  });
}

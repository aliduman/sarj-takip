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

export function filterStationCheckins(records, { period = 'month', query = '', now = new Date() } = {}) {
  const start = periodStart(period, now);
  return (records || []).filter((record) => {
    const charged = new Date(record.chargedAt);
    if (Number.isNaN(charged.getTime()) || charged < start) return false;
    return matchesVehicleQuery(record, query);
  });
}

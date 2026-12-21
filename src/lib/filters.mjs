export const PERIODS = [
  { id: 'day', label: 'Günlük' },
  { id: 'week', label: 'Haftalık' },
  { id: 'month', label: 'Aylık' },
  { id: 'year', label: 'Yıllık' },
];

const ISTANBUL = 'Europe/Istanbul';

function istanbulYmd(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ISTANBUL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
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

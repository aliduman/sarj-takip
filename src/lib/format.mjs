const ISTANBUL = 'Europe/Istanbul';

const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function istanbulParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ISTANBUL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type)?.value;
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
  };
}

export function formatDistance(meters) {
  const value = Number(meters) || 0;
  if (value < 1000) return `${Math.round(value)} m`;
  const km = value / 1000;
  const text = km >= 10 ? String(Math.round(km)) : km.toFixed(1).replace('.', ',');
  return `${text} km`;
}

export function formatChargeTime(iso, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const current = now instanceof Date ? now : new Date(now);
  const a = istanbulParts(date);
  const b = istanbulParts(current);
  const time = `${a.hour}:${a.minute}`;
  if (a.year === b.year && a.month === b.month && a.day === b.day) {
    return `Bugün ${time}`;
  }
  const yesterday = new Date(current.getTime() - 24 * 60 * 60 * 1000);
  const y = istanbulParts(yesterday);
  if (a.year === y.year && a.month === y.month && a.day === y.day) {
    return `Dün ${time}`;
  }
  return `${Number(a.day)} ${MONTHS_TR[Number(a.month) - 1]}`;
}

export function connectorLabel(connector) {
  const value = String(connector || '').toUpperCase();
  if (value.includes('TYPE2') || value === 'AC') return 'AC Type 2';
  if (value.includes('CCS') || value === 'DC') return 'DC CCS';
  if (value.includes('CHADEMO')) return 'CHAdeMO';
  return connector || '';
}

export function connectorKind(connector) {
  const value = String(connector || '').toUpperCase();
  if (value.includes('TYPE2') || value === 'AC' || value.startsWith('AC')) return 'ac';
  if (value.includes('CCS') || value.includes('CHADEMO') || value === 'DC' || value.startsWith('DC')) return 'dc';
  return '';
}

export function pinKind(station, currentFilter = 'all') {
  const hasDc = Boolean(station?.hasDc || station?.has_dc);
  const hasAc = Boolean(station?.hasAc || station?.has_ac);
  if (currentFilter === 'ac' && hasAc) return 'ac';
  if (currentFilter === 'dc' && hasDc) return 'dc';
  if (hasDc) return 'dc';
  if (hasAc) return 'ac';
  return '';
}

export function formatTryInput(value) {
  const raw = String(value || '').replace(/[^\d.,]/g, '');
  if (!raw) return '';
  const normalized = raw.replace(/\./g, ',');
  const comma = normalized.indexOf(',');
  if (comma === -1) return normalized.replace(/,/g, '');
  const whole = normalized.slice(0, comma).replace(/,/g, '') || '0';
  const fraction = normalized
    .slice(comma + 1)
    .replace(/,/g, '')
    .slice(0, 2);
  return `${whole},${fraction}`;
}

export function parseTryAmount(value) {
  const text = String(value || '')
    .trim()
    .replace(/\s/g, '')
    .replace(/TL/gi, '');
  if (!text) return Number.NaN;
  let normalized = text;
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  }
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : Number.NaN;
}

export function formatTryDisplay(value) {
  if (value == null || String(value).trim() === '') return '';
  const amount = typeof value === 'number' ? value : parseTryAmount(value);
  if (!Number.isFinite(amount)) return formatTryInput(value);
  return amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatChargeClock(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = istanbulParts(date);
  return `${parts.hour}:${parts.minute}`;
}

export function formatNumber(value) {
  const n = Number(value) || 0;
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(n);
}

export function socketSummary(station) {
  const parts = [];
  if (station?.hasDc || station?.has_dc) parts.push('DC CCS');
  if (station?.hasAc || station?.has_ac) parts.push('AC Type 2');
  return parts.join(' · ') || 'Soket bilgisi yok';
}

export function mapsLinks(station) {
  const lat = station.lat;
  const lng = station.lng;
  const label = encodeURIComponent(station.name || 'Şarj istasyonu');
  return {
    apple: `https://maps.apple.com/?daddr=${lat},${lng}&q=${label}`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  };
}

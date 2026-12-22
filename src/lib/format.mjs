import { formatTryMoneyInput, parseTryMoneyRaw } from './try-money.mjs';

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
  return formatTryMoneyInput(value);
}

export function parseTryAmount(value) {
  const text = String(value || '')
    .trim()
    .replace(/\s/g, '')
    .replace(/TL/gi, '');
  if (!text) return Number.NaN;
  const { intDigits, fracDigits } = parseTryMoneyRaw(text);
  if (!intDigits && !fracDigits) return Number.NaN;
  const amount = fracDigits
    ? Number(`${intDigits || '0'}.${fracDigits}`)
    : Number(intDigits || '0');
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

export function normalizeConnectorType(value) {
  const raw = String(value || '').toUpperCase();
  if (raw.includes('CHADEMO')) return 'DC_CHADEMO';
  if (raw.includes('TYPE2') || raw === 'AC' || raw.startsWith('AC')) return 'AC_TYPE2';
  if (raw.includes('CCS') || raw === 'DC' || raw.startsWith('DC')) return 'DC_CCS';
  return '';
}

function stationConnectorTypes(station) {
  const fromSockets = (station?.sockets || [])
    .map((socket) => normalizeConnectorType(socket.connectorType || socket.connector_type || socket.socketType || socket.socket_type))
    .filter(Boolean);
  if (fromSockets.length) return [...new Set(fromSockets)];
  const types = [];
  if (station?.hasDc || station?.has_dc) types.push('DC_CCS');
  if (station?.hasAc || station?.has_ac) types.push('AC_TYPE2');
  return types;
}

function vehiclePreferredConnector(vehicle) {
  const sockets = vehicle?.sockets || '';
  if (sockets === 'AC Type 2') return 'AC_TYPE2';
  return 'DC_CCS';
}

export function defaultConnectorForStation(station, vehicle) {
  const available = stationConnectorTypes(station);
  if (!available.length) return vehiclePreferredConnector(vehicle);
  if (available.length === 1) return available[0];
  const preferred = vehiclePreferredConnector(vehicle);
  if (available.includes(preferred)) return preferred;
  if (available.includes('DC_CCS')) return 'DC_CCS';
  if (available.includes('DC_CHADEMO')) return 'DC_CHADEMO';
  return available[0];
}

export function formatCalendarDate(ymd) {
  if (!ymd) return '';
  const [year, month, day] = String(ymd).split('-');
  return `${Number(day)} ${MONTHS_TR[Number(month) - 1]} ${year}`;
}

export function formatCalendarRange(from, to) {
  if (!from && !to) return '';
  const start = from || to;
  const end = to || from;
  const min = start <= end ? start : end;
  const max = start <= end ? end : start;
  if (min === max) return formatCalendarDate(min);
  return `${formatCalendarDate(min)} – ${formatCalendarDate(max)}`;
}

export function groupStationSockets(station) {
  const sockets = station?.sockets || [];
  if (sockets.length) {
    const groups = [];
    const index = new Map();
    for (const socket of sockets) {
      const connectorType = normalizeConnectorType(socket.connectorType || socket.connector_type || socket.socketType || socket.socket_type) || 'DC_CCS';
      const powerKw = socket.powerKw ?? socket.power_kw ?? null;
      const key = `${connectorType}:${powerKw ?? ''}`;
      if (!index.has(key)) {
        const group = {
          connectorType,
          kind: connectorKind(connectorType),
          powerKw: powerKw == null ? null : Number(powerKw),
          count: 0,
          label: '',
        };
        index.set(key, group);
        groups.push(group);
      }
      index.get(key).count += 1;
    }
    return groups.map((group) => {
      const power = group.powerKw == null ? '' : ` · ${formatNumber(group.powerKw)} kW`;
      return {
        ...group,
        label: `${connectorLabel(group.connectorType)}${power} · ${group.count} soket`,
      };
    });
  }

  const fallback = [];
  const dcCount = Number(station?.dcSocketCount ?? station?.dc_socket_count ?? 0);
  const acCount = Number(station?.acSocketCount ?? station?.ac_socket_count ?? 0);
  const maxPower = station?.maxPowerKw ?? station?.max_power_kw ?? null;
  if (station?.hasDc || station?.has_dc || dcCount) {
    const count = dcCount || 1;
    const power = maxPower == null ? '' : ` · ${formatNumber(maxPower)} kW`;
    fallback.push({
      connectorType: 'DC_CCS',
      kind: 'dc',
      powerKw: maxPower == null ? null : Number(maxPower),
      count,
      label: `DC CCS${power} · ${count} soket`,
    });
  }
  if (station?.hasAc || station?.has_ac || acCount) {
    const count = acCount || 1;
    fallback.push({
      connectorType: 'AC_TYPE2',
      kind: 'ac',
      powerKw: null,
      count,
      label: `AC Type 2 · ${count} soket`,
    });
  }
  return fallback;
}

export function socketSummary(station) {
  const grouped = groupStationSockets(station);
  if (grouped.length) {
    return grouped.map((item) => connectorLabel(item.connectorType)).filter((label, index, all) => all.indexOf(label) === index).join(' · ');
  }
  const parts = [];
  if (station?.hasDc || station?.has_dc) parts.push('DC CCS');
  if (station?.hasAc || station?.has_ac) parts.push('AC Type 2');
  return parts.join(' · ') || 'Soket bilgisi yok';
}

export function googleMapsDirectionsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function appleMapsDirectionsUrl(lat, lng, name) {
  const label = encodeURIComponent(name || 'Şarj istasyonu');
  return `https://maps.apple.com/?daddr=${lat},${lng}&q=${label}`;
}

export function yandexNaviUrl(lat, lng) {
  return `yandexnavi://build_route_on_map?lat_to=${lat}&lon_to=${lng}`;
}

export function yandexMapsWebUrl(lat, lng) {
  return `https://yandex.com.tr/maps/?rtext=~${lat},${lng}&rtt=auto`;
}

export function wazeDirectionsUrl(lat, lng) {
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}

export function mapsLinks(station) {
  const lat = station.lat;
  const lng = station.lng;
  const name = station.name || 'Şarj istasyonu';
  return {
    google: googleMapsDirectionsUrl(lat, lng),
    apple: appleMapsDirectionsUrl(lat, lng, name),
    yandex: yandexMapsWebUrl(lat, lng),
    yandexApp: yandexNaviUrl(lat, lng),
    waze: wazeDirectionsUrl(lat, lng),
  };
}

/** @typedef {{ id: 'apple' | 'google' | 'yandex' | 'waze'; label: string }} DirectionAppOption */

/** @param {'ios' | 'android' | 'desktop' | 'unknown'} platform */
export function directionAppOptions(platform) {
  /** @type {DirectionAppOption} */
  const apple = { id: 'apple', label: 'Apple Haritalar' };
  /** @type {DirectionAppOption} */
  const google = { id: 'google', label: 'Google Haritalar' };
  /** @type {DirectionAppOption} */
  const yandex = { id: 'yandex', label: 'Yandex Haritalar' };
  /** @type {DirectionAppOption} */
  const waze = { id: 'waze', label: 'Waze' };
  if (platform === 'ios') return [apple, google, yandex, waze];
  return [google, apple, yandex, waze];
}

export function openMapDirections(optionId, links) {
  if (optionId === 'yandex') {
    const web = links.yandex;
    const app = links.yandexApp;
    let left = false;
    const onVis = () => {
      if (document.hidden) left = true;
    };
    document.addEventListener('visibilitychange', onVis);
    window.location.assign(app);
    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', onVis);
      if (!left) window.open(web, '_blank', 'noopener,noreferrer');
    }, 800);
    return;
  }
  const href =
    optionId === 'apple' ? links.apple : optionId === 'google' ? links.google : optionId === 'waze' ? links.waze : links.google;
  window.open(href, '_blank', 'noopener,noreferrer');
}

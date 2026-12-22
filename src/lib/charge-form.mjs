import { parseTryAmount } from './format.mjs';

export const ISSUE_REASONS = [
  { id: 'ariza', label: 'Arıza' },
  { id: 'qr_uygulama', label: 'QR/uygulama hatası' },
  { id: 'yer_dolu', label: 'Yer dolu' },
  { id: 'dusuk_guc', label: 'Düşük güç' },
];

export function parseEnergyKwh(value) {
  const text = String(value || '')
    .trim()
    .replace(',', '.');
  if (!text) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : Number.NaN;
}

export function chargeFormError({ energy = '', price = '', status = 'success' } = {}) {
  const energyText = String(energy || '').trim();
  const priceText = String(price || '').trim();
  const energyKwh = parseEnergyKwh(energyText);
  const totalCostTry = priceText ? parseTryAmount(priceText) : null;
  const energyOk = energyKwh != null && energyKwh > 0;
  const priceOk = totalCostTry != null && !Number.isNaN(totalCostTry) && totalCostTry >= 0;

  if (status === 'issue') {
    if (energyText && !energyOk) return 'Geçerli bir enerji (kWh) gir';
    if (priceText && !priceOk) return 'Geçerli bir fiyat gir';
    return '';
  }

  if (!energyOk || !priceOk) return 'kWh ve Fiyat (TL) gerekli';
  return '';
}

export function chargeFormValues({ energy = '', price = '', status = 'success' } = {}) {
  const error = chargeFormError({ energy, price, status });
  if (error) return { error, energyKwh: null, totalCostTry: null };
  const energyKwh = parseEnergyKwh(energy);
  const priceText = String(price || '').trim();
  return {
    error: '',
    energyKwh: energyKwh != null && energyKwh > 0 ? energyKwh : null,
    totalCostTry: priceText ? parseTryAmount(priceText) : null,
  };
}

export function composeIssueNote(reasonId, note) {
  const reason = ISSUE_REASONS.find((item) => item.id === reasonId);
  const text = String(note || '').trim();
  if (reason && text) return `${reason.label}. ${text}`;
  if (reason) return reason.label;
  return text;
}

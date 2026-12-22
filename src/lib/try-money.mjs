/**
 * Türk Lirası para maskeleme: yazarken 1.234,56 biçimi; kayıtta parseTryAmount ile sayı.
 */

/** @typedef {{ intDigits: string, fracDigits: string }} TryMoneyParts */

/**
 * Ham girişten tam sayı ve ondalık basamaklarını çıkarır.
 * Son ayırıcı en fazla 2 rakam takip ediyorsa ondalık; aksi halde binlik noktaları yok sayılır.
 * @param {string} raw
 * @returns {TryMoneyParts}
 */
export function parseTryMoneyRaw(raw) {
  const cleaned = String(raw || '').replace(/[^\d.,]/g, '');
  if (!cleaned) return { intDigits: '', fracDigits: '' };

  const commaIdx = cleaned.indexOf(',');
  if (commaIdx !== -1) {
    const intDigits = cleaned.slice(0, commaIdx).replace(/\D/g, '');
    const fracDigits = cleaned
      .slice(commaIdx + 1)
      .replace(/,/g, '')
      .replace(/\./g, '')
      .slice(0, 2);
    return { intDigits, fracDigits };
  }

  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot === -1) {
    return { intDigits: cleaned.replace(/\D/g, ''), fracDigits: '' };
  }

  const after = cleaned.slice(lastDot + 1);
  const hasDecimal = after.length <= 2 && /^\d*$/.test(after);

  if (hasDecimal) {
    const intDigits = cleaned.slice(0, lastDot).replace(/\D/g, '');
    return { intDigits, fracDigits: after.slice(0, 2) };
  }

  const allDigits = cleaned.replace(/\D/g, '');
  return { intDigits: allDigits, fracDigits: '' };
}

/**
 * @param {string} intDigits
 * @returns {string}
 */
export function formatTryMoneyGrouped(intDigits) {
  if (!intDigits) return '';
  const normalized = intDigits.replace(/^0+(?=\d)/, '') || (intDigits.includes('0') ? '0' : '');
  if (!normalized) return '';
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * @param {TryMoneyParts} parts
 * @returns {string}
 */
export function formatTryMoneyParts(parts) {
  const { intDigits, fracDigits } = parts;
  const grouped = formatTryMoneyGrouped(intDigits);
  if (!grouped && !fracDigits) return '';
  const whole = grouped || (fracDigits ? '0' : '');
  if (!fracDigits) return whole;
  return `${whole},${fracDigits}`;
}

/**
 * Yazarken uygulanan maske (binlik gruplama + virgüllü ondalık).
 * @param {string} value
 * @returns {string}
 */
export function formatTryMoneyInput(value) {
  const cleaned = String(value || '').replace(/[^\d.,]/g, '');
  const parts = parseTryMoneyRaw(value);
  let display = formatTryMoneyParts(parts);
  const trailingSep =
    cleaned.endsWith(',') || (cleaned.endsWith('.') && !cleaned.includes(','));
  if (trailingSep && !parts.fracDigits) {
    const grouped = formatTryMoneyGrouped(parts.intDigits);
    display = grouped ? `${grouped},` : ',';
  }
  return display;
}

/**
 * @param {string} str
 * @param {number} pos
 * @returns {number}
 */
export function countDigitsBefore(str, pos) {
  const limit = Math.max(0, Math.min(pos, str.length));
  let count = 0;
  for (let i = 0; i < limit; i += 1) {
    if (str[i] >= '0' && str[i] <= '9') count += 1;
  }
  return count;
}

/**
 * @param {string} str
 * @param {number} digitCount
 * @returns {number}
 */
export function caretAfterDigitCount(str, digitCount) {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] >= '0' && str[i] <= '9') {
      seen += 1;
      if (seen >= digitCount) return i + 1;
    }
  }
  return str.length;
}

/**
 * @param {string} rawValue
 * @param {number} caretPos
 * @returns {{ display: string, caret: number }}
 */
export function maskTryMoneyInput(rawValue, caretPos) {
  const safeCaret = caretPos == null ? rawValue.length : caretPos;
  const atEnd = safeCaret >= rawValue.length;
  const digitBefore = countDigitsBefore(rawValue, safeCaret);
  const display = formatTryMoneyInput(rawValue);
  if (atEnd) {
    return { display, caret: display.length };
  }
  let caret = caretAfterDigitCount(display, digitBefore);
  while (caret < display.length && display[caret] === '.') caret += 1;
  return { display, caret };
}

/**
 * Kayıtlı sayı veya metinden düzenleme alanına ön doldurma.
 * @param {number | string | null | undefined} value
 * @returns {string}
 */
export function formatTryMoneyPrefill(value) {
  if (value == null || String(value).trim() === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const fixed = value.toFixed(2);
    const [intPart, fracPart] = fixed.split('.');
    return formatTryMoneyParts({ intDigits: intPart, fracDigits: fracPart });
  }
  return formatTryMoneyInput(String(value));
}
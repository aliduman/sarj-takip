/** Kaydırarak işlem: eşik, eksen kilidi ve açılma kararı. */

export const SWIPE_ACTION_WIDTH = 88;
export const SWIPE_ACTIONS_WIDTH = SWIPE_ACTION_WIDTH * 2;
export const SWIPE_AXIS_LOCK_PX = 10;
export const SWIPE_OPEN_RATIO = 0.4;

/**
 * İlk harekette yatay / dikey ekseni kilitler. Eşik altındaysa henüz karar yok.
 * @param {number} dx
 * @param {number} dy
 * @param {number} [lockPx]
 * @returns {'x' | 'y' | null}
 */
export function lockSwipeAxis(dx, dy, lockPx = SWIPE_AXIS_LOCK_PX) {
  const ax = Math.abs(Number(dx) || 0);
  const ay = Math.abs(Number(dy) || 0);
  if (ax < lockPx && ay < lockPx) return null;
  return ax > ay ? 'x' : 'y';
}

/**
 * Satırı yalnızca sola kaydırır; sağa ve aşırı sola izin vermez.
 * @param {number} startOffset
 * @param {number} dx
 * @param {number} [maxOpen]
 * @returns {number}
 */
export function clampSwipeOffset(startOffset, dx, maxOpen = SWIPE_ACTIONS_WIDTH) {
  const next = (Number(startOffset) || 0) + (Number(dx) || 0);
  if (next > 0) return 0;
  if (next < -maxOpen) return -maxOpen;
  return next;
}

/**
 * Bırakınca açık mı kapalı mı kalacağını belirler.
 * @param {number} offset
 * @param {number} [maxOpen]
 * @param {number} [ratio]
 * @returns {boolean}
 */
export function shouldSnapSwipeOpen(offset, maxOpen = SWIPE_ACTIONS_WIDTH, ratio = SWIPE_OPEN_RATIO) {
  const threshold = Math.max(24, (Number(maxOpen) || SWIPE_ACTIONS_WIDTH) * (Number(ratio) || SWIPE_OPEN_RATIO));
  return Math.abs(Number(offset) || 0) >= threshold;
}

/**
 * Açık satırın hedef kayması.
 * @param {boolean} open
 * @param {number} [maxOpen]
 * @returns {number}
 */
export function swipeRestOffset(open, maxOpen = SWIPE_ACTIONS_WIDTH) {
  return open ? -(Number(maxOpen) || SWIPE_ACTIONS_WIDTH) : 0;
}

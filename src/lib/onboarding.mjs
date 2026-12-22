export const ONBOARDING_KEY = 'sarj-takip-onboarding-v1';
export const ONBOARDING_DONE = 'done';

export function isOnboardingDone(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(ONBOARDING_KEY) === ONBOARDING_DONE;
  } catch {
    return false;
  }
}

export function markOnboardingDone(storage = globalThis.localStorage) {
  try {
    storage?.setItem(ONBOARDING_KEY, ONBOARDING_DONE);
  } catch {
    /* depolama yoksa bir sonraki açılışta yeniden gösterilir */
  }
}

export function shouldShowOnboarding(storage = globalThis.localStorage) {
  return !isOnboardingDone(storage);
}

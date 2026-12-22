import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_DONE,
  ONBOARDING_KEY,
  isOnboardingDone,
  markOnboardingDone,
  shouldShowOnboarding,
} from '../src/lib/onboarding.mjs';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

describe('ilk ziyaret onboarding bayrağı', () => {
  it('bayrak yokken onboarding gösterilir', () => {
    const storage = memoryStorage();
    assert.equal(shouldShowOnboarding(storage), true);
    assert.equal(isOnboardingDone(storage), false);
  });

  it('Atla veya tamamlamadan sonra bayrak yazılır ve bir daha gösterilmez', () => {
    const storage = memoryStorage();
    markOnboardingDone(storage);
    assert.equal(storage.getItem(ONBOARDING_KEY), ONBOARDING_DONE);
    assert.equal(isOnboardingDone(storage), true);
    assert.equal(shouldShowOnboarding(storage), false);
  });

  it('kayıtlı bayrak sonraki açılışta onboardingi gizler', () => {
    const storage = memoryStorage({ [ONBOARDING_KEY]: ONBOARDING_DONE });
    assert.equal(shouldShowOnboarding(storage), false);
  });
});

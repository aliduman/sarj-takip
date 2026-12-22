import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/styles/app.css'), 'utf8');

function ruleBody(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  assert.ok(match, `${selector} kuralı bulunamadı`);
  return match[1];
}

describe('harita pin işaretçisi konumu', () => {
  it('konumlanan pin-marker MapLibre position/transform değerini ezmez', () => {
    const marker = ruleBody('.pin-marker');
    assert.equal(/\bposition\s*:/.test(marker), false);
    assert.equal(/\btransform\s*:/.test(marker), false);
    assert.match(marker, /width:\s*28px/);
    assert.match(marker, /height:\s*28px/);
  });

  it('seçili durumda işaretçi kutusu büyümez, görünüm iç pin üzerindedir', () => {
    const selectedWrap = ruleBody('.pin-marker.sel');
    assert.equal(/\bwidth\s*:/.test(selectedWrap), false);
    assert.equal(/\bheight\s*:/.test(selectedWrap), false);
    assert.equal(/\btransform\s*:/.test(selectedWrap), false);

    const selectedPin = ruleBody('.pin.sel');
    assert.match(selectedPin, /width:\s*44px/);
    assert.match(selectedPin, /height:\s*44px/);
    assert.match(selectedPin, /position:\s*absolute/);
    assert.match(selectedPin, /translate\(-50%,\s*-50%\)/);
  });
});

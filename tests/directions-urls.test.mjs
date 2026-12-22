import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appleMapsDirectionsUrl,
  directionAppOptions,
  googleMapsDirectionsUrl,
  mapsLinks,
  wazeDirectionsUrl,
  yandexMapsWebUrl,
  yandexNaviUrl,
} from '../src/lib/format.mjs';

const lat = 41.0082;
const lng = 28.9784;
const name = 'Demo İstasyon';

describe('yol tarifi URL üretici', () => {
  it('Google, Apple, Yandex ve Waze bağlantılarını koordinatlarla oluşturur', () => {
    assert.equal(googleMapsDirectionsUrl(lat, lng), `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
    assert.equal(
      appleMapsDirectionsUrl(lat, lng, name),
      `https://maps.apple.com/?daddr=${lat},${lng}&q=${encodeURIComponent(name)}`,
    );
    assert.equal(yandexNaviUrl(lat, lng), `yandexnavi://build_route_on_map?lat_to=${lat}&lon_to=${lng}`);
    assert.equal(yandexMapsWebUrl(lat, lng), `https://yandex.com.tr/maps/?rtext=~${lat},${lng}&rtt=auto`);
    assert.equal(wazeDirectionsUrl(lat, lng), `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`);
  });

  it('mapsLinks istasyon adını Apple etiketine taşır', () => {
    const links = mapsLinks({ lat, lng, name });
    assert.equal(links.google, googleMapsDirectionsUrl(lat, lng));
    assert.equal(links.apple, appleMapsDirectionsUrl(lat, lng, name));
    assert.equal(links.yandex, yandexMapsWebUrl(lat, lng));
    assert.equal(links.waze, wazeDirectionsUrl(lat, lng));
  });

  it('iOS’ta Apple Haritalar listelenir', () => {
    const ios = directionAppOptions('ios').map((item) => item.id);
    const desktop = directionAppOptions('desktop').map((item) => item.id);
    assert.equal(ios[0], 'apple');
    assert.equal(desktop[0], 'google');
    assert.deepEqual(new Set(ios), new Set(['apple', 'google', 'yandex', 'waze']));
  });
});
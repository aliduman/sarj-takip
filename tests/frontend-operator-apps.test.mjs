import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatform,
  findOperatorApp,
  normalizeOperatorName,
  resolveOperatorAppLink,
} from '../src/lib/operator-apps.mjs';

describe('operatör adı normalizasyonu', () => {
  it('büyük/küçük harf ve Türkçe karakterleri eşitler', () => {
    assert.equal(normalizeOperatorName('Eşarj'), normalizeOperatorName('ESARJ'));
    assert.equal(normalizeOperatorName('eşarj'), 'esarj');
    assert.equal(normalizeOperatorName('NEVA ŞARJ'), 'neva sarj');
    assert.equal(normalizeOperatorName('İstanbul'), 'istanbul');
  });

  it('A.Ş. ve şirket eklerini düşürür', () => {
    assert.equal(normalizeOperatorName('ZES Dijital Ticaret A.Ş.'), 'zes dijital');
    assert.equal(normalizeOperatorName('Voltrun Enerji A.S.'), 'voltrun enerji');
    assert.equal(
      normalizeOperatorName('Eşarj Elektrikli Araçlar Şarj Sistemleri A.Ş.'),
      'esarj elektrikli araclar sarj sistemleri',
    );
  });

  it('demo marka varyantlarını aynı operatöre bağlar', () => {
    assert.equal(findOperatorApp('ZES')?.id, 'zes');
    assert.equal(findOperatorApp('zes')?.id, 'zes');
    assert.equal(findOperatorApp('eşarj')?.id, 'esarj');
    assert.equal(findOperatorApp('Eşarj')?.id, 'esarj');
    assert.equal(findOperatorApp('Trugo')?.id, 'trugo');
    assert.equal(findOperatorApp('VOLTRUN')?.id, 'voltrun');
    assert.equal(findOperatorApp('wat mobilite')?.id, 'wat');
    assert.equal(findOperatorApp('WAT Mobilite')?.id, 'wat');
    assert.equal(findOperatorApp('NEVA ŞARJ')?.id, 'neva');
  });
});

describe('platform tespiti', () => {
  it('iPhone ve iPad için ios döner', () => {
    assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), 'ios');
    assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }), 'ios');
    assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', platform: 'MacIntel', maxTouchPoints: 5 }), 'ios');
  });

  it('Android için android döner', () => {
    assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), 'android');
  });

  it('masaüstü ve bilinmeyen ortamı ayırır', () => {
    assert.equal(
      detectPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', platform: 'Win32' }),
      'desktop',
    );
    assert.equal(detectPlatform({ userAgent: '', platform: '' }), 'unknown');
  });
});

describe('eşlenmeyen operatörde buton gizlenir', () => {
  it('bilinmeyen veya boş markada bağlantı üretmez', () => {
    assert.equal(resolveOperatorAppLink('Yerel', 'ios'), null);
    assert.equal(resolveOperatorAppLink('Örnek Enerji', 'android'), null);
    assert.equal(resolveOperatorAppLink('', 'desktop'), null);
    assert.equal(resolveOperatorAppLink(null, 'ios'), null);
  });

  it('platform bağlantısı ve web yedeği yoksa gizler', () => {
    assert.equal(resolveOperatorAppLink('VOLTRUN', 'desktop'), null);
    assert.equal(resolveOperatorAppLink('VOLTRUN', 'unknown'), null);
  });

  it('eşlenen operatörde platforma göre mağaza veya web verir', () => {
    const ios = resolveOperatorAppLink('ZES', 'ios');
    const android = resolveOperatorAppLink('ZES', 'android');
    const desktop = resolveOperatorAppLink('ZES', 'desktop');
    assert.equal(ios?.href, 'https://apps.apple.com/tr/app/zes-ev-station-network/id1401503272');
    assert.equal(android?.href, 'https://play.google.com/store/apps/details?id=com.solidict.zorluenerji&hl=tr');
    assert.equal(desktop?.href, 'https://zes.net/');
    assert.equal(ios?.label, 'ZES uygulamasında aç');
    assert.equal(resolveOperatorAppLink('eşarj', 'ios')?.label, 'Eşarj uygulamasında aç');
  });
});

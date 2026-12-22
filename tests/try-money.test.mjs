import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTryMoneyInput,
  maskTryMoneyInput,
  parseTryMoneyRaw,
  formatTryMoneyPrefill,
  caretAfterDigitCount,
} from '../src/lib/try-money.mjs';
import { parseTryAmount } from '../src/lib/format.mjs';

describe('try-money parseTryMoneyRaw', () => {
  it('12.345 noktayı binlik ayırıcı sayar (ondalık değil)', () => {
    const parts = parseTryMoneyRaw('12.345');
    assert.deepEqual(parts, { intDigits: '12345', fracDigits: '' });
    assert.equal(formatTryMoneyInput('12.345'), '12.345');
  });

  it('12.34 noktayı ondalık ayırıcı sayar', () => {
    assert.equal(formatTryMoneyInput('12.34'), '12,34');
    assert.equal(formatTryMoneyInput('12.5'), '12,5');
    assert.equal(formatTryMoneyInput('12,5'), '12,5');
  });

  it('harf ve geçersiz karakterleri reddeder', () => {
    assert.equal(formatTryMoneyInput('abc'), '');
    assert.equal(formatTryMoneyInput('abc12,5x'), '12,5');
  });

  it('binlik gruplama uygular', () => {
    assert.equal(formatTryMoneyInput('1234'), '1.234');
    assert.equal(formatTryMoneyInput('1234,5'), '1.234,5');
    assert.equal(formatTryMoneyInput('1.234,56'), '1.234,56');
  });

  it('en fazla 2 ondalık basamak', () => {
    assert.equal(formatTryMoneyInput('12,509'), '12,50');
  });

  it('ondalık virgülü yazılırken görünür kalır', () => {
    assert.equal(formatTryMoneyInput('1234,'), '1.234,');
    assert.equal(formatTryMoneyInput('1234,5'), '1.234,5');
    assert.equal(formatTryMoneyInput('12,'), '12,');
    assert.equal(formatTryMoneyInput('0,05'), '0,05');
  });

  it('tuş tuş yazım akışını destekler', () => {
    const steps = ['1', '12', '123', '1234', '1234,', '1234,5'];
    const expected = ['1', '12', '123', '1.234', '1.234,', '1.234,5'];
  steps.forEach((step, index) => {
      assert.equal(formatTryMoneyInput(step), expected[index], step);
    });
  });
});

describe('try-money caret', () => {
  it('maskeleme sonrası imleç rakam indeksini korur', () => {
    const { display, caret } = maskTryMoneyInput('1234', 4);
    assert.equal(display, '1.234');
    assert.equal(caret, caretAfterDigitCount(display, 4));
    assert.equal(caret, display.length);
  });

  it('ortadan düzenlemede imleç kaymaz', () => {
    const { display, caret } = maskTryMoneyInput('1.234,56', 3);
    assert.equal(display, '1.234,56');
    assert.equal(caret, 3);
  });

  it('sondan yazarken ondalık basamakları doğru ekler', () => {
    const { display, caret } = maskTryMoneyInput('1.234,5', '1.234,5'.length);
    assert.equal(display, '1.234,5');
    assert.equal(caret, display.length);
  });
});

describe('try-money kayıt değeri', () => {
  it('maskelenmiş değer parseTryAmount ile sayıya döner', () => {
    assert.equal(parseTryAmount(formatTryMoneyInput('1234,5')), 1234.5);
    assert.equal(parseTryAmount('1.234,56'), 1234.56);
  });

  it('kayıtlı sayı ön doldurma', () => {
    assert.equal(formatTryMoneyPrefill(1234.5), '1.234,50');
    assert.equal(formatTryMoneyPrefill(290), '290,00');
  });
});
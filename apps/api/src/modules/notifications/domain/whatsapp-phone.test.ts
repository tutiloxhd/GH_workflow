import { describe, expect, it } from 'vitest';
import { maskPhone, normalizeWhatsappPhone } from './whatsapp-phone.js';

describe('normalizeWhatsappPhone', () => {
  it.each([
    ['56912345678', '56912345678'],
    ['+56 9 1234 5678', '56912345678'],
    ['+56-9-1234-5678', '56912345678'],
    ['(+56) 9 1234.5678', '56912345678'],
    ['9 1234 5678', '56912345678'],
    ['+1 415 555 2671', '14155552671'],
  ])('normaliza %s → %s', (input, expected) => {
    expect(normalizeWhatsappPhone(input)).toEqual({ isSuccess: true, value: expected });
  });

  it.each([
    ['56 9 1234 567a', 'INVALID_CHARACTERS'],
    ['+56+912345678', 'INVALID_CHARACTERS'],
    ['1234567', 'INVALID_LENGTH'],
    ['1234567890123456', 'INVALID_LENGTH'],
    ['', 'INVALID_LENGTH'],
    ['56221234567', 'INVALID_CHILEAN_MOBILE'],
    ['5691234567', 'INVALID_CHILEAN_MOBILE'],
  ])('rechaza %s (%s)', (input, issue) => {
    expect(normalizeWhatsappPhone(input)).toEqual({ isSuccess: false, failure: issue });
  });
});

describe('maskPhone', () => {
  it('oculta los dígitos centrales', () => {
    expect(maskPhone('56912345678')).toBe('5691****678');
  });

  it('oculta por completo un número corto', () => {
    expect(maskPhone('1234567')).toBe('*******');
  });
});

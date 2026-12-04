import { fail, succeed, type Result } from '../../../platform/result.js';

// Número de WhatsApp (ADR 0017): solo dígitos con código de país, sin «+» (E.164, 8 a 15 dígitos).
export const MIN_PHONE_DIGITS = 8;
export const MAX_PHONE_DIGITS = 15;
export const WHATSAPP_PHONE_PATTERN = /^[0-9]{8,15}$/;

const CHILE_COUNTRY_CODE = '56';
// Móvil chileno: 56 + 9 + 8 dígitos.
const CHILE_MOBILE_PATTERN = /^569\d{8}$/;
// Móvil chileno escrito sin código de país (9 1234 5678).
const CHILE_LOCAL_MOBILE_PATTERN = /^9\d{8}$/;
// Separadores que una persona escribe al anotar un número.
const PHONE_SEPARATORS = /[\s\-().]/g;

export type PhoneIssue = 'INVALID_CHARACTERS' | 'INVALID_LENGTH' | 'INVALID_CHILEAN_MOBILE';

export function normalizeWhatsappPhone(input: string): Result<string, PhoneIssue> {
  const compact = input.trim().replace(PHONE_SEPARATORS, '').replace(/^\+/, '');
  if (!/^\d*$/.test(compact)) return fail('INVALID_CHARACTERS');
  const digits = CHILE_LOCAL_MOBILE_PATTERN.test(compact)
    ? `${CHILE_COUNTRY_CODE}${compact}`
    : compact;
  if (!WHATSAPP_PHONE_PATTERN.test(digits)) return fail('INVALID_LENGTH');
  if (digits.startsWith(CHILE_COUNTRY_CODE) && !CHILE_MOBILE_PATTERN.test(digits)) {
    return fail('INVALID_CHILEAN_MOBILE');
  }
  return succeed(digits);
}

// Para logs: conserva prefijo y final, nunca el número completo.
export function maskPhone(digits: string): string {
  const visibleStart = 4;
  const visibleEnd = 3;
  if (digits.length <= visibleStart + visibleEnd) return '*'.repeat(digits.length);
  return `${digits.slice(0, visibleStart)}${'*'.repeat(digits.length - visibleStart - visibleEnd)}${digits.slice(-visibleEnd)}`;
}

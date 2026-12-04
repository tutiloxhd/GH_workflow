import { z } from 'zod';
import { normalizeWhatsappPhone } from '../../notifications/domain/whatsapp-phone.js';

const PHONE_ISSUE_MESSAGES = {
  INVALID_CHARACTERS: 'El número solo puede tener dígitos, espacios, guiones o «+»',
  INVALID_LENGTH: 'El número debe tener entre 8 y 15 dígitos con código de país',
  INVALID_CHILEAN_MOBILE: 'Un móvil chileno es 569 seguido de 8 dígitos',
} as const;

// Número de WhatsApp tal como lo escribe la persona; se guarda normalizado (ADR 0017).
// Un texto vacío o null borra el número.
export const whatsappPhoneSchema = z
  .string()
  .max(30)
  .nullable()
  .transform((value, context) => {
    if (value === null || value.trim() === '') return null;
    const normalized = normalizeWhatsappPhone(value);
    if (normalized.isSuccess) return normalized.value;
    context.addIssue({ code: 'custom', message: PHONE_ISSUE_MESSAGES[normalized.failure] });
    return z.NEVER;
  });

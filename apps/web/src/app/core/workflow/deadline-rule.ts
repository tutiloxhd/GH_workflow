import type { DueReference } from './workflow.model';

// Regla de plazo: referencia + días (negativos = antes) + minutos de ajuste.
export interface DeadlineRule {
  readonly dueReference: DueReference;
  readonly dueOffsetDays: number;
  readonly dueOffsetMinutes: number;
}

// Corridos (versiones heredadas) o hábiles: lunes a viernes sin feriados.
export type DeadlineDayKind = 'CALENDAR' | 'BUSINESS';

export const MAX_OFFSET_DAYS = 365;
const MINUTES_PER_HOUR = 60;

// Referencia con la preposición ya contraída («del pago», «de la fecha»).
export const DUE_REFERENCE_PHRASES: Readonly<Record<DueReference, string>> = {
  TASK_ACTIVATED_AT: 'de que se activa la tarea',
  AUCTION_AT: 'de la fecha del remate',
  GUARANTEE_PAYMENT_AT: 'del pago de la garantía',
  GUARANTEE_RETURN_AT: 'de la devolución de la garantía',
  BALANCE_PAYMENT_AT: 'del pago del saldo',
  GUARANTEE_WINDOW_START: 'de la apertura de la garantía',
  GUARANTEE_WINDOW_END: 'del cierre de la garantía',
  AUCTION_DAY: 'del inicio del día del remate',
};

// Texto corto para las opciones de un select («el remate», «el pago del saldo»).
export const DUE_REFERENCE_SHORT_LABELS: Readonly<Record<DueReference, string>> = {
  TASK_ACTIVATED_AT: 'que se activa la tarea',
  AUCTION_AT: 'la fecha del remate',
  GUARANTEE_PAYMENT_AT: 'el pago de la garantía',
  GUARANTEE_RETURN_AT: 'la devolución de la garantía',
  BALANCE_PAYMENT_AT: 'el pago del saldo',
  GUARANTEE_WINDOW_START: 'la apertura de la garantía',
  GUARANTEE_WINDOW_END: 'el cierre de la garantía',
  AUCTION_DAY: 'el inicio del día del remate (00:00)',
};

export function dayUnit(days: number, dayKind: DeadlineDayKind): string {
  const plural = Math.abs(days) !== 1;
  if (dayKind === 'BUSINESS') return plural ? 'días hábiles' : 'día hábil';
  return plural ? 'días corridos' : 'día corrido';
}

function hoursText(minutes: number): string {
  if (minutes === 0) return '';
  const hours = Math.abs(minutes) / MINUTES_PER_HOUR;
  const amount = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace('.', ',');
  return `, ${minutes > 0 ? 'más' : 'menos'} ${amount} h`;
}

// «Vence 3 días hábiles antes de la fecha del remate».
export function describeDeadline(rule: DeadlineRule, dayKind: DeadlineDayKind): string {
  const days = rule.dueOffsetDays;
  const reference = DUE_REFERENCE_PHRASES[rule.dueReference];
  const when =
    days === 0
      ? `el mismo día ${rule.dueReference === 'TASK_ACTIVATED_AT' ? 'en que se activa la tarea' : reference}`
      : `${String(Math.abs(days))} ${dayUnit(days, dayKind)} ${days < 0 ? 'antes' : 'después'} ${reference}`;
  return `Vence ${when}${hoursText(rule.dueOffsetMinutes)}`;
}

// Alerta o escalamiento de una tarea: referencia + minutos (negativos = antes).
export interface ScheduleRule {
  readonly reference: DueReference;
  readonly offsetMinutes: number;
}

function durationText(minutes: number): string {
  const absolute = Math.abs(minutes);
  const hours = Math.floor(absolute / MINUTES_PER_HOUR);
  const rest = absolute % MINUTES_PER_HOUR;
  if (hours === 0) return `${String(rest)} min`;
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}

// «30 min antes del cierre de la garantía», «a las 09:00 del día del remate».
export function describeSchedule(rule: ScheduleRule): string {
  const minutes = rule.offsetMinutes;
  if (rule.reference === 'AUCTION_DAY' && minutes >= 0 && minutes < 24 * MINUTES_PER_HOUR) {
    const hours = String(Math.floor(minutes / MINUTES_PER_HOUR)).padStart(2, '0');
    const rest = String(minutes % MINUTES_PER_HOUR).padStart(2, '0');
    return `a las ${hours}:${rest} del día del remate`;
  }
  const reference = DUE_REFERENCE_PHRASES[rule.reference];
  if (minutes === 0) return `al momento ${reference}`;
  return `${durationText(minutes)} ${minutes < 0 ? 'antes' : 'después'} ${reference}`;
}

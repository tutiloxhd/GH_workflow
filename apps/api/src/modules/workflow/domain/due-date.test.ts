import { describe, expect, it } from 'vitest';
import {
  addBusinessCalendarDays,
  addBusinessDays,
  computeDeadline,
  computeScheduleInstant,
  isOverdue,
  type BusinessDates,
} from './due-date.js';

const noBusinessDates: BusinessDates = {
  auctionAt: null,
  guaranteePaymentAt: null,
  guaranteeReturnAt: null,
  balancePaymentAt: null,
  guaranteeWindowStart: null,
  guaranteeWindowEnd: null,
};

describe('addBusinessCalendarDays', () => {
  it('suma días conservando la hora local en un período sin cambio de horario', () => {
    // 12 nov 2026 09:30 en Santiago (UTC-3).
    expect(addBusinessCalendarDays(new Date('2026-11-12T12:30:00.000Z'), 3).toISOString()).toBe(
      '2026-11-15T12:30:00.000Z',
    );
  });

  it('al adelantar el reloj (septiembre) tres días duran 71 horas', () => {
    // Viernes 4 sep 2026 10:00 (UTC-4) → lunes 7 sep 10:00 (UTC-3).
    expect(addBusinessCalendarDays(new Date('2026-09-04T14:00:00.000Z'), 3).toISOString()).toBe(
      '2026-09-07T13:00:00.000Z',
    );
  });

  it('al atrasar el reloj (abril) tres días duran 73 horas', () => {
    // Viernes 3 abr 2026 10:00 (UTC-3) → lunes 6 abr 10:00 (UTC-4).
    expect(addBusinessCalendarDays(new Date('2026-04-03T13:00:00.000Z'), 3).toISOString()).toBe(
      '2026-04-06T14:00:00.000Z',
    );
  });

  it('admite días negativos (plazos antes de una fecha de negocio)', () => {
    expect(addBusinessCalendarDays(new Date('2026-11-15T12:30:00.000Z'), -3).toISOString()).toBe(
      '2026-11-12T12:30:00.000Z',
    );
  });
});

describe('computeDeadline', () => {
  const clockStart = new Date('2026-11-12T12:00:00.000Z');

  it('mide desde el inicio del plazo cuando la referencia es la activación', () => {
    const deadline = computeDeadline(
      { dueReference: 'TASK_ACTIVATED_AT', dueOffsetDays: 3, dueOffsetMinutes: 0 },
      clockStart,
      noBusinessDates,
    );

    expect(deadline.dueReferenceAt).toEqual(clockStart);
    expect(deadline.dueAt?.toISOString()).toBe('2026-11-15T12:00:00.000Z');
  });

  it('mide desde la fecha de negocio, con días y minutos', () => {
    const auctionAt = new Date('2026-12-01T13:00:00.000Z');

    const deadline = computeDeadline(
      { dueReference: 'AUCTION_AT', dueOffsetDays: 0, dueOffsetMinutes: -60 },
      clockStart,
      { ...noBusinessDates, auctionAt },
    );

    expect(deadline.dueAt?.toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('sin la fecha de negocio la tarea queda sin vencimiento', () => {
    expect(
      computeDeadline(
        { dueReference: 'BALANCE_PAYMENT_AT', dueOffsetDays: 3, dueOffsetMinutes: 0 },
        clockStart,
        noBusinessDates,
      ),
    ).toEqual({ dueReferenceAt: null, dueAt: null });
  });
});

describe('addBusinessDays', () => {
  // Jueves 24 de diciembre de 2026, 10:00 en Santiago (UTC-3); el 25 es feriado.
  const christmasEve = new Date('2026-12-24T13:00:00Z');
  const holidays = new Set(['2026-12-25']);

  it('salta fines de semana y feriados conservando la hora local', () => {
    expect(addBusinessDays(christmasEve, 2, holidays).toISOString()).toBe(
      '2026-12-29T13:00:00.000Z',
    );
  });

  it('retrocede contando solo días hábiles', () => {
    expect(addBusinessDays(new Date('2026-12-28T13:00:00Z'), -1, holidays).toISOString()).toBe(
      '2026-12-24T13:00:00.000Z',
    );
  });

  it('con cero días no mueve la fecha', () => {
    expect(addBusinessDays(christmasEve, 0, holidays)).toEqual(christmasEve);
  });

  it('computeDeadline usa días hábiles cuando el calendario lo indica', () => {
    const deadline = computeDeadline(
      { dueReference: 'TASK_ACTIVATED_AT', dueOffsetDays: 1, dueOffsetMinutes: 30 },
      christmasEve,
      noBusinessDates,
      { dayKind: 'BUSINESS', holidays },
    );
    expect(deadline.dueAt?.toISOString()).toBe('2026-12-28T13:30:00.000Z');
  });
});

describe('isOverdue', () => {
  it('una tarea sin vencimiento nunca está vencida', () => {
    expect(isOverdue(null, new Date())).toBe(false);
    expect(isOverdue(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:00Z'))).toBe(
      true,
    );
  });
});

describe('referencias del día de garantía y del remate (ADR 0018)', () => {
  // Garantía el lunes 14 dic 2026 (UTC-3), horario del tribunal 09:00–11:30; remate el 15 a las 12:00.
  const auctionDates: BusinessDates = {
    ...noBusinessDates,
    guaranteePaymentAt: new Date('2026-12-14T14:30:00.000Z'),
    guaranteeWindowStart: '09:00:00',
    guaranteeWindowEnd: '11:30:00',
    auctionAt: new Date('2026-12-15T15:00:00.000Z'),
  };
  const clockStart = new Date('2026-12-10T12:00:00.000Z');
  const at = (
    reference: Parameters<typeof computeScheduleInstant>[0]['reference'],
    offsetMinutes: number,
  ) =>
    computeScheduleInstant({ reference, offsetMinutes }, clockStart, auctionDates)?.toISOString();

  it('la apertura y el cierre se miden en el día local de la garantía', () => {
    expect(at('GUARANTEE_WINDOW_START', 30)).toBe('2026-12-14T12:30:00.000Z');
    expect(at('GUARANTEE_WINDOW_END', -60)).toBe('2026-12-14T13:30:00.000Z');
    expect(at('GUARANTEE_WINDOW_END', 10)).toBe('2026-12-14T14:40:00.000Z');
  });

  it('el día del remate parte a las 00:00 de Santiago', () => {
    expect(at('AUCTION_DAY', 9 * 60)).toBe('2026-12-15T12:00:00.000Z');
    expect(at('AUCTION_AT', -20)).toBe('2026-12-15T14:40:00.000Z');
  });

  it('sin horario del tribunal no hay aviso: no se inventa una hora', () => {
    const withoutWindow = { ...auctionDates, guaranteeWindowStart: null };
    expect(
      computeScheduleInstant(
        { reference: 'GUARANTEE_WINDOW_START', offsetMinutes: 0 },
        clockStart,
        withoutWindow,
      ),
    ).toBeNull();
  });

  it('respeta el cambio de horario al calcular la apertura', () => {
    // Domingo 5 abr 2026 el reloj se atrasa: el lunes 6 rige UTC-4.
    const april = {
      ...auctionDates,
      guaranteePaymentAt: new Date('2026-04-06T15:30:00.000Z'),
    };
    expect(
      computeScheduleInstant(
        { reference: 'GUARANTEE_WINDOW_START', offsetMinutes: 0 },
        clockStart,
        april,
      )?.toISOString(),
    ).toBe('2026-04-06T13:00:00.000Z');
  });
});

import { calendarWeek } from '../../core/time/calendar-week';

describe('semana del calendario', () => {
  it('ubica el domingo al final de la semana incluso al cambiar de año', () => {
    const week = calendarWeek('2027-01-03', 0);
    expect(week.days[0].key).toBe('2026-12-28');
    expect(week.days[6].key).toBe('2027-01-03');
    expect(calendarWeek('2027-01-03', 1).from).toBe(week.to);
  });

  it('usa los dos desfases de Santiago cuando cambia el horario', () => {
    const week = calendarWeek('2026-09-06', 0);
    expect(week.from).toBe('2026-08-31T00:00:00-04:00');
    expect(week.to).toBe('2026-09-07T00:00:00-03:00');
  });
});

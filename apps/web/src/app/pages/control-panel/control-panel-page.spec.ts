import { minuteToTime, timeToMinute } from './control-panel-page';

describe('horarios del Panel de control', () => {
  it('convierte minutos del día a hora y de vuelta', () => {
    expect(minuteToTime(540)).toBe('09:00');
    expect(minuteToTime(1080)).toBe('18:00');
    // El fin de la víspera a medianoche se guarda como 1440.
    expect(minuteToTime(1440)).toBe('00:00');
    expect(timeToMinute('15:30')).toBe(930);
    expect(timeToMinute('')).toBeNull();
    expect(timeToMinute('25:00')).toBeNull();
  });
});

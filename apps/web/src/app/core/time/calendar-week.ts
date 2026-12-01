import { santiagoLocalToIso } from './santiago-time';

const dayLabel = new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function calendarWeek(today: string, offset: number) {
  const monday = new Date(today + 'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 + offset * 7);
  const dayAt = (index: number) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + index);
    return { key: date.toISOString().slice(0, 10), label: dayLabel.format(date) };
  };
  const days = Array.from({length: 7}, (_, index) => dayAt(index));
  return { days, from: santiagoLocalToIso(dayAt(0).key + 'T00:00'), to: santiagoLocalToIso(dayAt(7).key + 'T00:00') };
}

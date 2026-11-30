import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BUSINESS_TIME_ZONE, santiagoDayKey, santiagoLocalToIso } from '../../core/time/santiago-time';
import { WORKFLOW_STATUS_LABELS, type WorkflowStatus } from '../../core/workflow/workflow.model';

interface CalendarEvent {
  workflowId: number;
  title: string | null;
  commune: string | null;
  kind: 'auction' | 'guarantee';
  status: WorkflowStatus;
  at: string;
}

const dayLabel = new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeLabel = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: BUSINESS_TIME_ZONE });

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

@Component({
  imports: [RouterLink],
  templateUrl: './calendar-page.html',
  styles: `
    button { min-height:44px }
    section { display:grid; grid-template-columns:minmax(6rem, 18%) 1fr; padding:1rem; gap:1rem; border-bottom:1px solid var(--line) }
    h2, p { margin:0; font-size:1rem } .events { display:grid; gap:.5rem }
    .event { display:grid; gap:.25rem; padding:.75rem 1rem; border-inline-start:4px solid var(--primary); background:var(--hover); color:var(--navy); text-decoration:none; overflow-wrap:anywhere }
    .guarantee { border-color:var(--amber) } small { color:var(--muted) }
    @media(max-width:540px){section{grid-template-columns:1fr; gap:.5rem}}
  `,
})
export class CalendarPage {
  protected readonly offset = signal(0);
  protected readonly week = computed(() => calendarWeek(santiagoDayKey(new Date()), this.offset()));
  protected readonly result = httpResource<{events: CalendarEvent[]}>(() => ({
    url: '/api/calendar-events', params: {from: this.week().from, to: this.week().to},
  }));
  protected readonly days = computed(() => {
    const events = this.result.hasValue() ? this.result.value().events : [];
    return this.week().days.map(day => ({
      ...day, events: events.filter(event => santiagoDayKey(new Date(event.at)) === day.key),
    }));
  });
  protected readonly statuses = WORKFLOW_STATUS_LABELS;
  protected time(at: string) { return timeLabel.format(new Date(at)); }
  protected move(offset: number) { this.offset.update(value => value + offset); }
}

import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import {
  describeSchedule,
  DUE_REFERENCE_SHORT_LABELS,
  type ScheduleRule,
} from '../../core/workflow/deadline-rule';
import type { DueReference } from '../../core/workflow/workflow.model';

type Direction = 'after' | 'before';

const MINUTES_PER_HOUR = 60;
// Un año, igual que el límite de la API.
const MAX_OFFSET_MINUTES = 525_600;
const MAX_HOURS = MAX_OFFSET_MINUTES / MINUTES_PER_HOUR;
const ALL_REFERENCES = Object.keys(DUE_REFERENCE_SHORT_LABELS) as DueReference[];
// Al activar, la regla parte del cierre de la garantía, la referencia más usada (ADR 0018).
const DEFAULT_RULE: ScheduleRule = { reference: 'GUARANTEE_WINDOW_END', offsetMinutes: -30 };

// Alerta o escalamiento de una tarea: «[0] h [30] min [antes ▾] de [el cierre de la garantía ▾]».
// null = la tarea no tiene este aviso.
@Component({
  selector: 'app-schedule-rule-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="schedule-editor" [disabled]="disabled()">
      <legend>
        <label class="schedule-toggle">
          <input
            type="checkbox"
            [checked]="rule() !== null"
            (change)="setActive($any($event.target).checked)"
          />
          {{ legend() }}
        </label>
      </legend>
      @if (rule(); as current) {
        <div class="schedule-sentence">
          <input
            type="number"
            class="schedule-amount"
            min="0"
            [max]="maxHours"
            step="1"
            inputmode="numeric"
            [attr.aria-label]="legend() + ': horas'"
            [value]="hours()"
            (input)="setParts($any($event.target).valueAsNumber, minutes())"
          />
          <span>h</span>
          <input
            type="number"
            class="schedule-amount"
            min="0"
            max="59"
            step="5"
            inputmode="numeric"
            [attr.aria-label]="legend() + ': minutos'"
            [value]="minutes()"
            (input)="setParts(hours(), $any($event.target).valueAsNumber)"
          />
          <span>min</span>
          <select
            [attr.aria-label]="legend() + ': antes o después'"
            [value]="direction()"
            [disabled]="current.offsetMinutes === 0"
            (change)="setDirection($any($event.target).value)"
          >
            <option value="after">después</option>
            <option value="before">antes</option>
          </select>
          <span>de</span>
          <select
            [attr.aria-label]="legend() + ': fecha de referencia'"
            [value]="current.reference"
            (change)="setReference($any($event.target).value)"
          >
            @for (reference of availableReferences(); track reference) {
              <option [value]="reference" [selected]="reference === current.reference">
                {{ referenceLabels[reference] }}
              </option>
            }
          </select>
        </div>
        <p class="schedule-summary" aria-live="polite">{{ summary() }}</p>
      } @else {
        <p class="schedule-summary">{{ inactiveText() }}</p>
      }
    </fieldset>
  `,
  styles: `
    .schedule-editor {
      display: grid;
      gap: 10px;
      min-width: 0;
      margin: 0;
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 12px;
    }
    legend {
      padding: 0 4px;
      font-size: 0.8125rem;
      font-weight: 650;
    }
    .schedule-toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      cursor: pointer;
    }
    .schedule-toggle input {
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--primary);
    }
    .schedule-sentence {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 0.875rem;
    }
    .schedule-sentence input,
    .schedule-sentence select {
      min-height: 40px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--surface);
      font: inherit;
    }
    .schedule-amount {
      width: 4.5em;
    }
    .schedule-summary {
      margin: 0;
      color: var(--muted);
      font-size: 0.8125rem;
    }
  `,
})
export class ScheduleRuleEditor {
  readonly rule = model.required<ScheduleRule | null>();
  readonly references = input<readonly DueReference[]>(ALL_REFERENCES);
  readonly disabled = input(false);
  readonly legend = input('Alerta');
  // Texto cuando el aviso está desactivado.
  readonly inactiveText = input('Sin aviso.');
  // Frase del resumen: «Alerta 30 min antes del cierre de la garantía».
  readonly summaryPrefix = input('');

  protected readonly maxHours = MAX_HOURS;
  protected readonly referenceLabels = DUE_REFERENCE_SHORT_LABELS;

  private readonly absoluteMinutes = computed(() => Math.abs(this.rule()?.offsetMinutes ?? 0));
  protected readonly hours = computed(() => Math.floor(this.absoluteMinutes() / MINUTES_PER_HOUR));
  protected readonly minutes = computed(() => this.absoluteMinutes() % MINUTES_PER_HOUR);
  protected readonly direction = computed<Direction>(() =>
    (this.rule()?.offsetMinutes ?? 0) < 0 ? 'before' : 'after',
  );
  protected readonly summary = computed(() => {
    const rule = this.rule();
    if (!rule) return '';
    const sentence = describeSchedule(rule);
    return this.summaryPrefix() ? `${this.summaryPrefix()} ${sentence}.` : `${sentence}.`;
  });
  // Conserva la referencia actual aunque el catálogo no la incluya.
  protected readonly availableReferences = computed(() => {
    const current = this.rule()?.reference;
    const listed = this.references();
    return current === undefined || listed.includes(current) ? listed : [current, ...listed];
  });

  protected setActive(isActive: boolean): void {
    this.rule.set(isActive ? (this.rule() ?? DEFAULT_RULE) : null);
  }

  protected setParts(hours: number, minutes: number): void {
    const safeHours = Number.isFinite(hours)
      ? Math.min(Math.max(Math.trunc(hours), 0), MAX_HOURS)
      : 0;
    const safeMinutes = Number.isFinite(minutes)
      ? Math.min(Math.max(Math.trunc(minutes), 0), MINUTES_PER_HOUR - 1)
      : 0;
    const total = Math.min(safeHours * MINUTES_PER_HOUR + safeMinutes, MAX_OFFSET_MINUTES);
    this.update({ offsetMinutes: this.direction() === 'before' ? -total : total });
  }

  protected setDirection(direction: Direction): void {
    const total = this.absoluteMinutes();
    this.update({ offsetMinutes: direction === 'before' ? -total : total });
  }

  protected setReference(reference: DueReference): void {
    this.update({ reference });
  }

  private update(changes: Partial<ScheduleRule>): void {
    const current = this.rule();
    if (current) this.rule.set({ ...current, ...changes });
  }
}

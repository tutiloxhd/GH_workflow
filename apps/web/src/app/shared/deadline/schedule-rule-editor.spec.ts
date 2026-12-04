import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describeSchedule, type ScheduleRule } from '../../core/workflow/deadline-rule';
import { ScheduleRuleEditor } from './schedule-rule-editor';

describe('describeSchedule', () => {
  it('describe alertas y escalamientos en lenguaje natural', () => {
    expect(describeSchedule({ reference: 'GUARANTEE_WINDOW_END', offsetMinutes: -30 })).toBe(
      '30 min antes del cierre de la garantía',
    );
    expect(describeSchedule({ reference: 'AUCTION_AT', offsetMinutes: -70 })).toBe(
      '1 h 10 min antes de la fecha del remate',
    );
    expect(describeSchedule({ reference: 'GUARANTEE_WINDOW_START', offsetMinutes: 0 })).toBe(
      'al momento de la apertura de la garantía',
    );
    expect(describeSchedule({ reference: 'AUCTION_DAY', offsetMinutes: 570 })).toBe(
      'a las 09:30 del día del remate',
    );
  });
});

@Component({
  imports: [ScheduleRuleEditor],
  template: `<app-schedule-rule-editor [(rule)]="rule" legend="Escalamiento" />`,
})
class HostComponent {
  readonly rule = signal<ScheduleRule | null>(null);
}

describe('ScheduleRuleEditor', () => {
  it('activa el aviso, cambia la dirección y lo vuelve a quitar', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    const element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (!toggle) throw new Error('Falta la casilla del aviso');
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.rule()).toEqual({
      reference: 'GUARANTEE_WINDOW_END',
      offsetMinutes: -30,
    });

    const [hours, minutes] = Array.from(
      element.querySelectorAll<HTMLInputElement>('input[type="number"]'),
    );
    if (!hours || !minutes) throw new Error('Faltan horas y minutos');
    hours.value = '1';
    hours.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.rule()?.offsetMinutes).toBe(-90);

    const direction = element.querySelector<HTMLSelectElement>('select');
    if (!direction) throw new Error('Falta la dirección');
    direction.value = 'after';
    direction.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.rule()?.offsetMinutes).toBe(90);
    expect(element.textContent).toContain('1 h 30 min después del cierre de la garantía');

    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.rule()).toBeNull();
  });
});

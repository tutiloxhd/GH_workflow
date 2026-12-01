import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { calendarWeek } from '../../core/time/calendar-week';
import { formatDateTime, santiagoDayKey } from '../../core/time/santiago-time';
import { WorkflowApiService } from '../../core/workflow/workflow-api.service';
import { WORKFLOW_STATUS_LABELS, type WorkflowStatus, type WorkflowSummary } from '../../core/workflow/workflow.model';

interface WorkflowReport {
  states: { status: WorkflowStatus; total: number }[];
  overdue: { userId: number | null; name: string | null; total: number }[];
}

export function reportCsv(rows: readonly WorkflowSummary[]) {
  const quote = (value: string) => {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const lines = [['Remate', 'Comuna', 'Fecha de remate', 'Estado', 'Tarea actual', 'Responsable actual', 'Tareas atrasadas'],
    ...rows.map(row => [row.property.title || 'Remate ' + row.id, row.property.commune ?? '',
      formatDateTime(row.auctionAt), WORKFLOW_STATUS_LABELS[row.status], row.currentTask?.name ?? '',
      row.currentTask?.responsibleName ?? '', String(row.overdueTaskCount)])];
  return '\uFEFF' + lines.map(line => line.map(quote).join(';')).join('\r\n');
}

@Component({
  imports: [RouterLink],
  templateUrl: './reports-page.html',
  styleUrl: './reports-page.css',
})
export class ReportsPage {
  private readonly api = inject(WorkflowApiService);
  protected readonly all = signal(false);
  protected readonly weekOffset = signal(0);
  protected readonly offset = signal(0);
  protected readonly limit = 25;
  protected readonly week = computed(() => calendarWeek(santiagoDayKey(new Date()), this.weekOffset()));
  protected readonly period = computed(() => this.all() ? 'Todas las semanas' :
    this.week().days[0].label + ' – ' + this.week().days[6].label + ' de ' + this.week().days[6].key.slice(0, 4));
  private readonly range = computed(() => this.all() ? undefined : this.week());
  protected readonly report = httpResource<WorkflowReport>(() => {
    const range = this.range();
    return { url: '/api/reports/workflows', params: range ? { from: range.from, to: range.to } : undefined };
  });
  private readonly filters = computed((): Record<string, string> => {
    const range = this.range();
    return range ? { auctionFrom: range.from, auctionTo: range.to } : {};
  });
  protected readonly detail = httpResource<{workflows: WorkflowSummary[]; total: number}>(() => ({
    url: '/api/workflows', params: {...this.filters(), limit: this.limit, offset: this.offset()},
  }));
  protected readonly labels = WORKFLOW_STATUS_LABELS;
  protected readonly states = Object.keys(WORKFLOW_STATUS_LABELS) as WorkflowStatus[];
  protected readonly formatDate = formatDateTime;
  protected readonly exporting = signal(false);
  protected readonly exportError = signal(false);
  protected readonly totals = computed(() => {
    const data = this.report.hasValue() ? this.report.value() : undefined;
    return {
      workflows: data?.states.reduce((sum, state) => sum + state.total, 0) ?? 0,
      tasks: data?.overdue.reduce((sum, owner) => sum + owner.total, 0) ?? 0,
      states: new Map(data?.states.map(row => [row.status, row.total])),
    };
  });
  protected selectPeriod(all: boolean, weekOffset: number) {
    this.all.set(all);
    this.weekOffset.set(weekOffset);
    this.offset.set(0);
    this.exportError.set(false);
  }
  protected print() { window.print(); }

  protected async download() {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set(false);
    const filters = this.filters();
    const filename = 'remates-' + (this.all() ? 'todas-las-semanas' : this.week().days[0].key) + '.csv';
    try {
      const rows: WorkflowSummary[] = [];
      let total: number;
      do {
        const page = await this.api.listWorkflows({...filters, limit: 100, offset: rows.length});
        if (!page.workflows.length) break;
        rows.push(...page.workflows);
        total = page.total;
      } while (rows.length < total);
      const url = URL.createObjectURL(new Blob([reportCsv(rows)], {type: 'text/csv;charset=utf-8'}));
      const link = Object.assign(document.createElement('a'), {href: url, download: filename});
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.exportError.set(true);
    } finally {
      this.exporting.set(false);
    }
  }
}

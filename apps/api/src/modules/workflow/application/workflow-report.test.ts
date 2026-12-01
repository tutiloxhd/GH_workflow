import { describe, expect, it, vi } from 'vitest';
import type { WorkflowDependencies } from './workflow-dependencies.js';
import { getWorkflowReport } from './workflow-queries.js';
import { readReportTotals } from '../persistence/workflow-repository.js';

vi.mock('../persistence/workflow-repository.js', () => ({ readReportTotals: vi.fn() }));

describe('alcance del reporte', () => {
  const now = new Date('2026-12-01T15:00:00Z');
  const dependencies = { database: { db: {} }, clock: { now: () => now } } as WorkflowDependencies;

  it('limita el resumen a los workflows visibles para el titular o suplente', async () => {
    const period = { from: now, to: new Date('2026-12-08T15:00:00Z') };
    await getWorkflowReport(dependencies, { id: 12, roles: ['MANAGER'] }, period);
    expect(readReportTotals).toHaveBeenCalledWith(dependencies.database.db, 12, now, period);
  });

  it('permite al administrador consultar todas las semanas', async () => {
    await getWorkflowReport(dependencies, { id: 3, roles: ['ADMIN'] }, {});
    expect(readReportTotals).toHaveBeenCalledWith(dependencies.database.db, null, now, {});
  });
});

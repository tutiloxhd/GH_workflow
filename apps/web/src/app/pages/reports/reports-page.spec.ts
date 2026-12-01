import type { WorkflowSummary } from '../../core/workflow/workflow.model';
import { reportCsv } from './reports-page';

describe('exportación del detalle de remates', () => {
  it('protege celdas de fórmula y conserva comillas y separadores', () => {
    const row: WorkflowSummary = {
      id: 1, status: 'ACTIVE', auctionAt: null, openTaskCount: 1, overdueTaskCount: 1,
      property: { id: 2, title: '=Prueba;"norte"', commune: null, region: null },
      currentTask: null,
    };
    const csv = reportCsv([row]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split('\r\n')).toHaveLength(2);
    expect(csv).toContain(`"'=Prueba;""norte"""`);
    expect(csv).toContain('"Activo";"";"";"1"');
  });
});

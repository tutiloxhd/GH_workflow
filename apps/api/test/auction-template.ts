import type { IdentityTestContext } from './identity-test-harness.js';
import {
  assignStandardParticipants,
  completeAs,
  getWorkflow,
  givenProperty,
  startWorkflowFor,
  submitEvidenceAs,
  SYNTHETIC_EVIDENCE,
  uploadPhotoAs,
  type WorkflowCast,
} from './workflow-test-helpers.js';

// Remate sintético sobre la plantilla base v1 (ADR 0018, seed 0011).

export const PARTICIPATE = { decision: 'PARTICIPATE' };

const EVIDENCE_BY_CODE: Readonly<Record<string, Record<string, unknown>>> = SYNTHETIC_EVIDENCE;
const PHOTO_TASKS = new Set(['COLLECT_VALE_VISTA', 'DELIVER_TO_COURT_AND_RECORD_EVIDENCE']);

// Garantía el lunes 14 dic 2026 con horario 09:00–11:30 (UTC-3); remate el martes 15 a las 12:00.
export const GUARANTEE_PAYMENT_AT = '2026-12-14T14:30:00.000Z';
export const AUCTION_AT = '2026-12-15T15:00:00.000Z';

export async function givenAuctionWorkflow(
  context: IdentityTestContext,
  cast: WorkflowCast,
): Promise<number> {
  const propertyId = await givenProperty(context, AUCTION_AT);
  await context.database.pool.query(
    `UPDATE properties
        SET title = 'Depto sintético 742', tribunal = '1° Juzgado Civil de Santiago',
            case_reference = 'C-1234-2026', guarantee_payment_at = ?,
            guarantee_window_start = '09:00:00', guarantee_window_end = '11:30:00',
            guarantee_return_at = ?, minimum_bid_clp = 45000000
      WHERE id = ?`,
    [new Date(GUARANTEE_PAYMENT_AT), new Date('2026-12-30T15:00:00.000Z'), propertyId],
  );
  const workflow = await startWorkflowFor(context, cast, propertyId);
  await assignStandardParticipants(context, cast, workflow.id);
  return workflow.id;
}

// Completa como administrador las tareas abiertas hasta dejar `targetCode` lista.
export async function advanceTo(
  context: IdentityTestContext,
  cast: WorkflowCast,
  workflowId: number,
  targetCode: string,
): Promise<void> {
  for (;;) {
    const workflow = await getWorkflow(context, cast, workflowId);
    const open = workflow.tasks.find((task) => task.status === 'READY');
    if (!open) throw new Error(`No hay tarea lista antes de ${targetCode}`);
    if (open.code === targetCode) return;
    if (PHOTO_TASKS.has(open.code)) await uploadPhotoAs(context, cast.cookies.admin, open.id);
    const evidence = EVIDENCE_BY_CODE[open.code];
    if (evidence) await submitEvidenceAs(context, cast.cookies.admin, open.id, evidence);
    const completed = await completeAs(context, cast.cookies.admin, open.id);
    if (completed.status !== 200) {
      throw new Error(`No se completó ${open.code}: HTTP ${String(completed.status)}`);
    }
  }
}

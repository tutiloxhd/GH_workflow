import type { RowDataPacket } from 'mysql2';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  callApi,
  givenUser,
  logInAs,
  resetIdentityTables,
  startIdentityTestContext,
  type IdentityTestContext,
} from './identity-test-harness.js';
import {
  advanceTo as advanceWorkflowTo,
  givenAuctionWorkflow as givenAuctionWorkflowFor,
  PARTICIPATE,
} from './auction-template.js';
import {
  completeAs,
  getWorkflow,
  givenCast,
  submitEvidenceAs,
  taskOf,
  type WorkflowCast,
} from './workflow-test-helpers.js';

// Plantilla base (ADR 0018): alertas por tarea, decisiones que suspenden y SOS.

interface EventRow extends RowDataPacket {
  readonly event_type: string;
  readonly details: Record<string, unknown> | null;
}

interface ScheduleRow extends RowDataPacket {
  readonly alert_at: Date | null;
  readonly due_at: Date | null;
  readonly escalation_at: Date | null;
}

describe('alertas por tarea, decisiones y SOS (plantilla base)', () => {
  let context: IdentityTestContext;
  let cast: WorkflowCast;

  beforeAll(async () => {
    context = await startIdentityTestContext();
  });

  afterAll(async () => {
    await resetIdentityTables(context);
    await context.close();
  });

  beforeEach(async () => {
    await resetIdentityTables(context);
    cast = await givenCast(context);
  });

  const givenAuctionWorkflow = () => givenAuctionWorkflowFor(context, cast);
  const advanceTo = (workflowId: number, targetCode: string) =>
    advanceWorkflowTo(context, cast, workflowId, targetCode);

  async function eventsOf(workflowId: number): Promise<EventRow[]> {
    const [rows] = await context.database.pool.query<EventRow[]>(
      'SELECT event_type, details FROM workflow_events WHERE workflow_instance_id = ? ORDER BY id',
      [workflowId],
    );
    return rows;
  }

  async function scheduleOf(taskId: number): Promise<Record<string, string | null>> {
    const [[row]] = await context.database.pool.query<ScheduleRow[]>(
      'SELECT alert_at, due_at, escalation_at FROM task_instances WHERE id = ?',
      [taskId],
    );
    return {
      alertAt: row?.alert_at?.toISOString() ?? null,
      dueAt: row?.due_at?.toISOString() ?? null,
      escalationAt: row?.escalation_at?.toISOString() ?? null,
    };
  }

  it('al activarse, la revisión de garantía calcula alerta, plazo y escalamiento desde el horario del tribunal', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'GUARANTEE_REVIEW');
    const review = taskOf(await getWorkflow(context, cast, workflowId), 'GUARANTEE_REVIEW');

    expect(review.assignee?.id).toBe(cast.legal.id);
    expect(await scheduleOf(review.id)).toEqual({
      alertAt: '2026-12-14T12:00:00.000Z',
      dueAt: '2026-12-14T12:30:00.000Z',
      escalationAt: '2026-12-14T12:30:00.000Z',
    });
  });

  it('«No participa» completa la revisión, suspende el workflow y no activa la tarea siguiente', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'GUARANTEE_REVIEW');
    const review = taskOf(await getWorkflow(context, cast, workflowId), 'GUARANTEE_REVIEW');

    await submitEvidenceAs(context, cast.cookies.legal, review.id, {
      decision: 'DO_NOT_PARTICIPATE',
      reason: 'Antecedentes incompletos',
    });
    expect((await completeAs(context, cast.cookies.legal, review.id)).status).toBe(200);

    const suspended = await getWorkflow(context, cast, workflowId);
    expect(suspended.status).toBe('SUSPENDED');
    expect(taskOf(suspended, 'GUARANTEE_REVIEW').status).toBe('COMPLETED');
    expect(taskOf(suspended, 'GENERATE_VALE_VISTA_LETTER_AND_FORM').status).toBe('BLOCKED');

    const events = await eventsOf(workflowId);
    expect(
      events.find((event) => event.event_type === 'PARTICIPATION_DECLINED')?.details,
    ).toMatchObject({
      code: 'GUARANTEE_REVIEW',
      decision: 'DO_NOT_PARTICIPATE',
      reason: 'Antecedentes incompletos',
    });
    expect(
      events.find((event) => event.event_type === 'WORKFLOW_SUSPENDED')?.details,
    ).toMatchObject({
      reason: 'Revisión de garantía: No participa — Antecedentes incompletos',
      decidedByTaskId: review.id,
    });

    // Al reanudar con nueva fecha se activa la tarea que quedó pendiente.
    const resumed = await callApi(context, 'POST', `/api/workflows/${workflowId}/resume`, {
      sessionCookie: cast.cookies.admin,
      body: { newAuctionAt: '2026-12-22T15:00:00.000Z', reason: 'Antecedentes completados' },
    });
    expect(resumed.status).toBe(200);
    const active = await getWorkflow(context, cast, workflowId);
    expect(active.status).toBe('ACTIVE');
    expect(taskOf(active, 'GENERATE_VALE_VISTA_LETTER_AND_FORM').status).toBe('READY');
  });

  it('«Participa» completa la revisión y el flujo sigue normalmente', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'GUARANTEE_REVIEW');
    const review = taskOf(await getWorkflow(context, cast, workflowId), 'GUARANTEE_REVIEW');

    await submitEvidenceAs(context, cast.cookies.legal, review.id, PARTICIPATE);
    expect((await completeAs(context, cast.cookies.legal, review.id)).status).toBe(200);

    const workflow = await getWorkflow(context, cast, workflowId);
    expect(workflow.status).toBe('ACTIVE');
    expect(taskOf(workflow, 'GENERATE_VALE_VISTA_LETTER_AND_FORM').status).toBe('READY');
    expect((await eventsOf(workflowId)).map((event) => event.event_type)).not.toContain(
      'PARTICIPATION_DECLINED',
    );
  });

  it('el postor puede pedir SOS en «Preparar participación»: escala y la tarea sigue abierta', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'PREPARE_PARTICIPATION_AND_ALERTS');
    const preparation = taskOf(
      await getWorkflow(context, cast, workflowId),
      'PREPARE_PARTICIPATION_AND_ALERTS',
    );
    expect(await scheduleOf(preparation.id)).toEqual({
      alertAt: '2026-12-15T14:00:00.000Z',
      dueAt: '2026-12-15T14:10:00.000Z',
      escalationAt: '2026-12-15T14:10:00.000Z',
    });

    const sos = (sessionCookie: string, taskId = preparation.id) =>
      callApi(context, 'POST', `/api/tasks/${taskId}/sos`, {
        sessionCookie,
        body: { reason: 'Se cayó la conexión' },
      });

    expect((await sos(cast.cookies.admin)).status).toBe(403);
    expect((await sos(cast.cookies.manager)).status).toBe(403);
    expect((await sos(cast.cookies.bidder)).status).toBe(200);

    const workflow = await getWorkflow(context, cast, workflowId);
    expect(taskOf(workflow, 'PREPARE_PARTICIPATION_AND_ALERTS').status).toBe('READY');
    expect(
      (await eventsOf(workflowId)).find((event) => event.event_type === 'TASK_SOS_RAISED')?.details,
    ).toEqual({ code: 'PREPARE_PARTICIPATION_AND_ALERTS', reason: 'Se cayó la conexión' });
  });

  it('una tarea sin SOS lo rechaza', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'GUARANTEE_REVIEW');
    const review = taskOf(await getWorkflow(context, cast, workflowId), 'GUARANTEE_REVIEW');

    const response = await callApi(context, 'POST', `/api/tasks/${review.id}/sos`, {
      sessionCookie: cast.cookies.legal,
      body: { reason: 'Problema' },
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'SOS_NOT_ALLOWED' });
  });

  it('al cambiar al postor, el anterior queda registrado como saliente', async () => {
    const workflowId = await givenAuctionWorkflow();
    const newBidder = await givenUser(context, {
      email: 'postor.nuevo@example.test',
      roles: ['BIDDER'],
    });

    const reassigned = await callApi(context, 'PUT', `/api/workflows/${workflowId}/participants`, {
      sessionCookie: cast.cookies.admin,
      body: { assignments: [{ participantType: 'BIDDER', primaryUserId: newBidder.id }] },
    });
    expect(reassigned.status).toBe(200);

    expect(
      (await eventsOf(workflowId)).find((event) => event.event_type === 'PARTICIPANT_UNASSIGNED')
        ?.details,
    ).toEqual({
      participantType: 'BIDDER',
      userId: cast.bidder.id,
      replacedByUserId: newBidder.id,
    });
  });
  it('la tarea de la carta y el formulario ofrece el formulario en Word para descargar', async () => {
    const workflowId = await givenAuctionWorkflow();
    await advanceTo(workflowId, 'GENERATE_VALE_VISTA_LETTER_AND_FORM');
    const task = taskOf(
      await getWorkflow(context, cast, workflowId),
      'GENERATE_VALE_VISTA_LETTER_AND_FORM',
    ) as ReturnType<typeof taskOf> & { documents: { key: string; filename: string }[] };
    expect(task.documents).toEqual([
      {
        key: 'GUARANTEE_FORM',
        label: 'Formulario del Poder Judicial',
        filename: 'Formulario Poder Judicial.docx',
      },
    ]);

    const download = await fetch(
      `${context.server.baseUrl}/api/tasks/${String(task.id)}/documents/GUARANTEE_FORM`,
      { headers: { Cookie: cast.cookies.manager } },
    );
    expect(download.status).toBe(200);
    expect(download.headers.get('content-type')).toContain('wordprocessingml.document');
    expect(download.headers.get('content-disposition')).toContain(
      'Formulario%20Poder%20Judicial.docx',
    );
    const bytes = Buffer.from(await download.arrayBuffer());
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('PK');

    const unknown = await callApi(
      context,
      'GET',
      `/api/tasks/${String(task.id)}/documents/OTHER_DOCUMENT`,
      { sessionCookie: cast.cookies.admin },
    );
    expect(unknown.status).toBe(404);
    await givenUser(context, { email: 'ajeno@example.test', roles: ['MANAGER'] });
    const outsider = await callApi(
      context,
      'GET',
      `/api/tasks/${String(task.id)}/documents/GUARANTEE_FORM`,
      { sessionCookie: await logInAs(context, 'ajeno@example.test') },
    );
    expect(outsider.status).toBe(403);
  });
});

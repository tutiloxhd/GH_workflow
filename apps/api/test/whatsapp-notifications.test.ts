import type { RowDataPacket } from 'mysql2';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendDailyDigests } from '../src/modules/notifications/application/daily-digest.js';
import { enqueueWhatsappMessage } from '../src/modules/notifications/application/notice-delivery.js';
import {
  processDueNotificationJobs,
  processNotificationOutbox,
} from '../src/modules/notifications/application/notification-processor.js';
import {
  processWhatsappDeliveries,
  type WhatsappDeliveryDependencies,
} from '../src/modules/notifications/application/whatsapp-deliveries.js';
import type {
  SendFailure,
  UltraMsgClient,
} from '../src/modules/notifications/whatsapp/ultramsg-client.js';
import type { Result } from '../src/platform/result.js';
import {
  advanceTo as advanceWorkflowTo,
  givenAuctionWorkflow as givenAuctionWorkflowFor,
  PARTICIPATE,
} from './auction-template.js';
import {
  callApi,
  givenUser,
  resetIdentityTables,
  startIdentityTestContext,
  type IdentityTestContext,
} from './identity-test-harness.js';
import {
  completeAs,
  getWorkflow,
  givenCast,
  submitEvidenceAs,
  taskOf,
  type WorkflowCast,
} from './workflow-test-helpers.js';

// Mensajes especiales del remate, escalamientos, resumen diario y envío por WhatsApp
// (ADR 0017 y 0018). UltraMsg siempre es un doble: nunca se llama a la API real.

const MANAGER_PHONE = '56911111111';
const ADMIN_PHONE = '56933333333';
const TEST_RECIPIENT = '56900000000';

interface NoticeRow extends RowDataPacket {
  readonly user_id: number;
  readonly title: string;
  readonly body: string;
  readonly workflow_instance_id: number | null;
}

interface MessageRow extends RowDataPacket {
  readonly id: number;
  readonly user_id: number;
  readonly status: string;
  readonly destination: string | null;
  readonly last_error: string | null;
  readonly document_key: string | null;
  readonly body: string;
  readonly attempts: number;
  readonly provider_message_id: string | null;
}

interface JobRow extends RowDataPacket {
  readonly user_id: number;
  readonly status: string;
  readonly scheduled_at: Date;
}

const sent = (id: string) =>
  Promise.resolve<Result<{ providerMessageId: string }, SendFailure>>({
    isSuccess: true,
    value: { providerMessageId: id },
  });

function fakeUltraMsg(overrides: Partial<UltraMsgClient> = {}) {
  const client = {
    sendText: vi.fn<UltraMsgClient['sendText']>(() => sent('wa-1')),
    sendDocument: vi.fn<UltraMsgClient['sendDocument']>(() => sent('wa-doc')),
    instanceStatus: vi.fn<UltraMsgClient['instanceStatus']>(() =>
      Promise.resolve({ isSuccess: true, value: 'authenticated' }),
    ),
    ...overrides,
  };
  return client;
}

describe('mensajes del remate y WhatsApp (plantilla base)', () => {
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
    await context.database.pool.query('UPDATE users SET whatsapp_phone = ? WHERE id = ?', [
      MANAGER_PHONE,
      cast.manager.id,
    ]);
    await context.database.pool.query('UPDATE users SET whatsapp_phone = ? WHERE id = ?', [
      ADMIN_PHONE,
      cast.admin.id,
    ]);
  });

  const dependencies = () => ({
    database: context.database,
    clock: context.clock,
    enableWhatsapp: true,
  });

  async function drainOutbox(): Promise<void> {
    while ((await processNotificationOutbox(dependencies(), 'test-worker')) > 0);
  }

  async function runDueJobs(): Promise<void> {
    while ((await processDueNotificationJobs(dependencies(), 'test-scheduler')) > 0);
  }

  async function noticesOf(trigger: string): Promise<NoticeRow[]> {
    const [rows] = await context.database.pool.query<NoticeRow[]>(
      'SELECT user_id, title, body, workflow_instance_id FROM notifications WHERE event_type = ? ORDER BY id',
      [trigger],
    );
    return rows;
  }

  async function messagesOf(trigger: string): Promise<MessageRow[]> {
    const [rows] = await context.database.pool.query<MessageRow[]>(
      `SELECT id, user_id, status, destination, last_error, document_key, body, attempts,
              provider_message_id
         FROM whatsapp_messages WHERE event_type = ? ORDER BY id`,
      [trigger],
    );
    return rows;
  }

  async function jobsOf(trigger: string): Promise<JobRow[]> {
    const [rows] = await context.database.pool.query<JobRow[]>(
      'SELECT user_id, status, scheduled_at FROM notification_jobs WHERE event_type = ? ORDER BY id',
      [trigger],
    );
    return rows;
  }

  const givenAuctionWorkflow = () => givenAuctionWorkflowFor(context, cast);
  const advanceTo = (workflowId: number, code: string) =>
    advanceWorkflowTo(context, cast, workflowId, code);

  async function taskIdOf(workflowId: number, code: string): Promise<number> {
    return taskOf(await getWorkflow(context, cast, workflowId), code).id;
  }

  async function decideGuaranteeReview(workflowId: number, decision: Record<string, unknown>) {
    const reviewId = await taskIdOf(workflowId, 'GUARANTEE_REVIEW');
    await submitEvidenceAs(context, cast.cookies.legal, reviewId, decision);
    expect((await completeAs(context, cast.cookies.legal, reviewId)).status).toBe(200);
  }

  describe('mensajes especiales', () => {
    it('al confirmar gestor y postor avisa por app y WhatsApp y programa la víspera', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');
      await drainOutbox();

      const notices = await noticesOf('PARTICIPANT_ASSIGNED');
      expect(notices.map((notice) => notice.user_id).sort()).toEqual(
        [cast.manager.id, cast.bidder.id].sort(),
      );
      expect(notices[0]?.body).not.toContain('*');

      // El postor no tiene teléfono: queda registrado sin enviarse.
      expect(await messagesOf('PARTICIPANT_ASSIGNED')).toEqual([
        expect.objectContaining({
          user_id: cast.manager.id,
          status: 'PENDING',
          destination: MANAGER_PHONE,
        }),
        expect.objectContaining({
          user_id: cast.bidder.id,
          status: 'CANCELLED',
          last_error: 'MISSING_PHONE',
        }),
      ]);
      // Activar una tarea solo avisa por la app.
      expect(await messagesOf('TASK_ASSIGNED')).toEqual([]);

      // Víspera: lunes 14 entre 15:00 y 18:00 de Santiago (18:00–21:00 UTC).
      const eve = await jobsOf('AUCTION_EVE');
      expect(eve).toHaveLength(2);
      for (const job of eve) {
        expect(job.status).toBe('PENDING');
        expect(job.scheduled_at.getTime()).toBeGreaterThanOrEqual(
          Date.parse('2026-12-14T18:00:00Z'),
        );
        expect(job.scheduled_at.getTime()).toBeLessThan(Date.parse('2026-12-14T21:00:00Z'));
      }
    });

    it('«Participa» programa el mensaje de garantía a las 08:00 con el formulario para el gestor', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');
      await decideGuaranteeReview(workflowId, PARTICIPATE);
      await drainOutbox();

      expect(
        (await jobsOf('GUARANTEE_BRIEFING')).map((job) => job.scheduled_at.toISOString()),
      ).toEqual(['2026-12-14T11:00:00.000Z', '2026-12-14T11:00:00.000Z']);

      context.clock.setTo('2026-12-14T11:00:00.000Z');
      await runDueJobs();
      const briefings = await noticesOf('GUARANTEE_BRIEFING');
      expect(briefings).toHaveLength(2);
      const managerBriefing = briefings.find((notice) => notice.user_id === cast.manager.id);
      expect(managerBriefing?.body).toContain('a más tardar a las 11:30');
      expect(briefings.find((notice) => notice.user_id === cast.bidder.id)?.body).toContain(
        '• Causa: C-1234-2026',
      );

      const managerMessages = (await messagesOf('GUARANTEE_BRIEFING')).filter(
        (message) => message.user_id === cast.manager.id,
      );
      expect(managerMessages.map((message) => message.document_key)).toEqual([
        null,
        'GUARANTEE_FORM',
      ]);
    });

    it('un plazo incumplido escala solo a ADMIN por app y WhatsApp', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');
      await drainOutbox();

      context.clock.setTo('2026-12-14T12:31:00.000Z');
      await runDueJobs();

      expect((await noticesOf('TASK_REMINDER')).map((notice) => notice.user_id)).toEqual([
        cast.legal.id,
      ]);
      expect((await noticesOf('TASK_OVERDUE')).map((notice) => notice.user_id)).toEqual([
        cast.legal.id,
      ]);
      const escalations = await noticesOf('TASK_ESCALATION');
      expect(escalations.map((notice) => notice.user_id)).toEqual([cast.admin.id]);
      expect(escalations[0]?.body).toContain('Revisión de garantía');
      expect(await messagesOf('TASK_ESCALATION')).toEqual([
        expect.objectContaining({
          user_id: cast.admin.id,
          destination: ADMIN_PHONE,
          status: 'PENDING',
        }),
      ]);
      const [events] = await context.database.pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS total FROM workflow_events WHERE event_type = 'TASK_ESCALATED'",
      );
      expect(events[0]?.total).toBe(1);
    });

    it('«No participa» avisa la suspensión una sola vez y cancela la víspera', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');
      await drainOutbox();
      expect((await jobsOf('AUCTION_EVE')).map((job) => job.status)).toEqual([
        'PENDING',
        'PENDING',
      ]);
      await decideGuaranteeReview(workflowId, {
        decision: 'DO_NOT_PARTICIPATE',
        reason: 'Antecedentes incompletos',
      });
      await drainOutbox();

      const declined = await noticesOf('PARTICIPATION_DECLINED');
      expect(declined).toHaveLength(2);
      expect(declined[0]?.body).toContain('No vayas a gestionar el remate.');
      expect(await noticesOf('WORKFLOW_SUSPENDED')).toEqual([]);
      expect((await jobsOf('AUCTION_EVE')).map((job) => job.status)).toEqual([
        'CANCELLED',
        'CANCELLED',
      ]);
    });

    it('el SOS del postor llega de inmediato a los administradores', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'PREPARE_PARTICIPATION_AND_ALERTS');
      const preparationId = await taskIdOf(workflowId, 'PREPARE_PARTICIPATION_AND_ALERTS');
      await callApi(context, 'POST', `/api/tasks/${String(preparationId)}/sos`, {
        sessionCookie: cast.cookies.bidder,
        body: { reason: 'Se cayó la conexión' },
      });
      await drainOutbox();

      const sos = await noticesOf('TASK_SOS');
      expect(sos.map((notice) => notice.user_id)).toEqual([cast.admin.id]);
      expect(sos[0]?.body).toContain('"Se cayó la conexión"');
      expect(await messagesOf('TASK_SOS')).toHaveLength(1);
    });

    it('al cambiar al postor avisa a quien sale y a quien entra y reprograma su víspera', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');
      await drainOutbox();
      const newBidder = await givenUser(context, {
        email: 'postor.nuevo@example.test',
        roles: ['BIDDER'],
      });

      await callApi(context, 'PUT', `/api/workflows/${String(workflowId)}/participants`, {
        sessionCookie: cast.cookies.admin,
        body: { assignments: [{ participantType: 'BIDDER', primaryUserId: newBidder.id }] },
      });
      await drainOutbox();

      expect((await noticesOf('PARTICIPANT_UNASSIGNED')).map((notice) => notice.user_id)).toEqual([
        cast.bidder.id,
      ]);
      expect((await noticesOf('PARTICIPANT_ASSIGNED')).map((notice) => notice.user_id)).toContain(
        newBidder.id,
      );
      const eve = await jobsOf('AUCTION_EVE');
      expect(eve.find((job) => job.user_id === cast.bidder.id)?.status).toBe('CANCELLED');
      expect(eve.find((job) => job.user_id === newBidder.id)?.status).toBe('PENDING');
    });

    it('el resultado avisa la adjudicación a los destinatarios configurados', async () => {
      const workflowId = await givenAuctionWorkflow();
      await context.database.pool.query(
        `INSERT INTO notification_award_recipients (rule_set_id, user_id)
         SELECT rule_set_id, ? FROM workflow_notification_rule_sets WHERE workflow_instance_id = ?`,
        [cast.admin.id, workflowId],
      );
      await advanceTo(workflowId, 'PARTICIPATE_AND_RECORD_RESULT');
      const resultId = await taskIdOf(workflowId, 'PARTICIPATE_AND_RECORD_RESULT');
      await submitEvidenceAs(context, cast.cookies.bidder, resultId, {
        bidderCount: 3,
        outcome: 'AWARDED',
        awardedAmountClp: 50000000,
      });
      await completeAs(context, cast.cookies.bidder, resultId);
      await drainOutbox();

      const awarded = await noticesOf('AUCTION_AWARDED');
      expect(awarded.map((notice) => notice.user_id)).toEqual([cast.admin.id]);
      expect(awarded[0]?.body).toContain('por $50.000.000');
      expect(await noticesOf('AUCTION_NOT_AWARDED')).toEqual([]);
    });

    it('si no se adjudica, el gestor debe retirar el Vale Vista', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'PARTICIPATE_AND_RECORD_RESULT');
      const resultId = await taskIdOf(workflowId, 'PARTICIPATE_AND_RECORD_RESULT');
      await submitEvidenceAs(context, cast.cookies.bidder, resultId, {
        bidderCount: 2,
        outcome: 'NOT_AWARDED',
      });
      await completeAs(context, cast.cookies.bidder, resultId);
      await drainOutbox();

      const notAwarded = await noticesOf('AUCTION_NOT_AWARDED');
      expect(notAwarded.map((notice) => notice.user_id)).toEqual([cast.manager.id]);
      expect(notAwarded[0]?.body).toContain('retirar el Vale Vista');
    });
  });

  describe('resumen diario', () => {
    it('se envía una vez desde las 09:00 en días hábiles', async () => {
      const workflowId = await givenAuctionWorkflow();
      await advanceTo(workflowId, 'GUARANTEE_REVIEW');

      context.clock.setTo('2026-12-14T11:59:00.000Z');
      expect(await sendDailyDigests(dependencies())).toBe('NOT_DUE');
      context.clock.setTo('2026-12-14T12:00:00.000Z');
      expect(await sendDailyDigests(dependencies())).toBe('DONE');
      expect(await sendDailyDigests(dependencies())).toBe('DONE');

      const digests = await noticesOf('DAILY_DIGEST');
      expect(digests).toEqual([
        expect.objectContaining({
          user_id: cast.legal.id,
          body: 'Tienes 1 tarea pendiente: Revisión de garantía.',
          workflow_instance_id: null,
        }),
      ]);

      // Sábado 19 dic: día inhábil, sin resumen.
      context.clock.setTo('2026-12-19T12:30:00.000Z');
      expect(await sendDailyDigests(dependencies())).toBe('DONE');
      expect(await noticesOf('DAILY_DIGEST')).toHaveLength(1);
    });
  });

  describe('envío por WhatsApp', () => {
    async function givenQueuedMessage(documentKey: string | null = null): Promise<void> {
      await enqueueWhatsappMessage(context.database, {
        userId: cast.manager.id,
        notificationId: null,
        workflowId: null,
        trigger: 'AUCTION_EVE',
        body: 'Hola *Gestor*',
        documentKey,
        deduplicationKey: `test-${String(documentKey)}`,
        availableAt: context.clock.now(),
      });
    }

    function deliveryDependencies(client: UltraMsgClient): WhatsappDeliveryDependencies & {
      sleep: ReturnType<typeof vi.fn<(milliseconds: number) => Promise<void>>>;
    } {
      return {
        database: context.database,
        clock: context.clock,
        client,
        settings: {
          isTestMode: true,
          testRecipient: TEST_RECIPIENT,
          minIntervalMilliseconds: 3000,
          maxIntervalMilliseconds: 5000,
        },
        loadDocument: () => Promise.resolve({ filename: 'formulario.docx', base64: 'UEsDBA==' }),
        sleep: vi.fn<(milliseconds: number) => Promise<void>>(() => Promise.resolve()),
        random: () => 0.5,
      };
    }

    it('en modo prueba redirige al número de prueba, espera entre envíos y registra el id', async () => {
      await givenQueuedMessage();
      const client = fakeUltraMsg();
      const deliveries = deliveryDependencies(client);

      expect(await processWhatsappDeliveries(deliveries, 'test-worker')).toBe(1);
      expect(deliveries.sleep).toHaveBeenCalledWith(4000);
      expect(client.sendText).toHaveBeenCalledWith(
        TEST_RECIPIENT,
        '[PRUEBA → destino original: 5691****111]\nHola *Gestor*',
      );
      expect(await messagesOf('AUCTION_EVE')).toEqual([
        expect.objectContaining({ status: 'COMPLETED', attempts: 1, provider_message_id: 'wa-1' }),
      ]);
    });

    it('envía los documentos como adjunto', async () => {
      await givenQueuedMessage('GUARANTEE_FORM');
      const client = fakeUltraMsg();
      await processWhatsappDeliveries(deliveryDependencies(client), 'test-worker');
      expect(client.sendDocument).toHaveBeenCalledWith(TEST_RECIPIENT, {
        filename: 'formulario.docx',
        base64: 'UEsDBA==',
        caption: '[PRUEBA → destino original: 5691****111]\nHola *Gestor*',
      });
    });

    it('reintenta errores transitorios hasta 3 veces con espera creciente', async () => {
      await givenQueuedMessage();
      const client = fakeUltraMsg({
        sendText: vi.fn<UltraMsgClient['sendText']>(() =>
          Promise.resolve({ isSuccess: false, failure: 'SERVER_ERROR' }),
        ),
      });
      const deliveries = deliveryDependencies(client);

      await processWhatsappDeliveries(deliveries, 'test-worker');
      expect((await messagesOf('AUCTION_EVE'))[0]).toMatchObject({
        status: 'PENDING',
        attempts: 1,
      });
      // Antes de la espera no se reintenta.
      expect(await processWhatsappDeliveries(deliveries, 'test-worker')).toBe(0);
      context.clock.advanceMinutes(2);
      await processWhatsappDeliveries(deliveries, 'test-worker');
      context.clock.advanceMinutes(4);
      await processWhatsappDeliveries(deliveries, 'test-worker');

      expect((await messagesOf('AUCTION_EVE'))[0]).toMatchObject({
        status: 'FAILED',
        attempts: 3,
        last_error: 'SERVER_ERROR',
      });
      expect(client.sendText).toHaveBeenCalledTimes(3);
    });

    it('no reintenta un token inválido', async () => {
      await givenQueuedMessage();
      const client = fakeUltraMsg({
        sendText: vi.fn<UltraMsgClient['sendText']>(() =>
          Promise.resolve({ isSuccess: false, failure: 'INVALID_TOKEN' }),
        ),
      });
      await processWhatsappDeliveries(deliveryDependencies(client), 'test-worker');
      expect((await messagesOf('AUCTION_EVE'))[0]).toMatchObject({
        status: 'FAILED',
        attempts: 1,
        last_error: 'INVALID_TOKEN',
      });
    });

    it('con la sesión en reposo (standby) no envía: UltraMsg solo encolaría', async () => {
      await givenQueuedMessage();
      const client = fakeUltraMsg({
        instanceStatus: vi.fn<UltraMsgClient['instanceStatus']>(() =>
          Promise.resolve({ isSuccess: true, value: 'standby' }),
        ),
      });
      await processWhatsappDeliveries(deliveryDependencies(client), 'test-worker');
      expect(client.sendText).not.toHaveBeenCalled();
      expect((await messagesOf('AUCTION_EVE'))[0]).toMatchObject({
        status: 'PENDING',
        attempts: 0,
        last_error: 'INSTANCE_STANDBY',
      });
    });

    it('si la sesión de WhatsApp no está conectada, pospone sin gastar intentos', async () => {
      await givenQueuedMessage();
      const client = fakeUltraMsg({
        instanceStatus: vi.fn<UltraMsgClient['instanceStatus']>(() =>
          Promise.resolve({ isSuccess: true, value: 'qr' }),
        ),
      });
      expect(await processWhatsappDeliveries(deliveryDependencies(client), 'test-worker')).toBe(0);
      expect(client.sendText).not.toHaveBeenCalled();
      expect((await messagesOf('AUCTION_EVE'))[0]).toMatchObject({
        status: 'PENDING',
        attempts: 0,
        last_error: 'INSTANCE_QR',
      });
    });
  });
});

import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import type { Database } from '../../../platform/database/database.js';
import type { NotificationTrigger } from '../../../platform/database/schema/notification.schema.js';
import { atBusinessMinuteOfDay, computeScheduleInstant } from '../../workflow/domain/due-date.js';
import type { ParticipantType } from '../../workflow/domain/participants.js';
import {
  ASSIGN_PARTICIPANTS_TASK_CODE,
  GUARANTEE_REVIEW_TASK_CODE,
} from '../../workflow/domain/task-rules.js';
import { findCurrentParticipants } from '../../workflow/persistence/workflow-repository.js';
import {
  auctionAwardedMessage,
  auctionEveMessage,
  auctionNotAwardedMessage,
  guaranteeBriefingMessage,
  participantAssignedMessage,
  participantUnassignedMessage,
  participationDeclinedMessage,
  taskEscalatedMessage,
  taskSosMessage,
  toPlainText,
  type AuctionDetails,
  type AuctionMessage,
} from '../domain/auction-messages.js';
import {
  auctionRecipients,
  includesManager,
  type AuctionRecipient,
  type AuctionRole,
} from '../domain/auction-roles.js';
import {
  deduplicationKey,
  deliverNotice,
  isRuleEnabled,
  type NoticeDependencies,
} from './notice-delivery.js';

// Mensajes especiales del remate (docs/alertas-y-mensajes-remate.md §4). Solo se emiten si la
// regla del aviso existe y está activa en el conjunto del workflow (plantilla v4 en adelante).

// Documento que acompaña el mensaje de garantía al gestor. Por ahora, un documento de prueba.
export const GUARANTEE_FORM_DOCUMENT = {
  key: 'GUARANTEE_FORM',
  caption: 'Formulario del Poder Judicial (documento de prueba)',
} as const;

const DEFAULT_SETTINGS: ScheduleSettings = {
  auctionEveStartMinute: 900,
  auctionEveEndMinute: 1080,
  guaranteeBriefingMinuteOfDay: 480,
};

interface ScheduleSettings {
  readonly auctionEveStartMinute: number;
  readonly auctionEveEndMinute: number;
  readonly guaranteeBriefingMinuteOfDay: number;
}

interface PropertyRow extends RowDataPacket {
  readonly title: string | null;
  readonly tribunal: string | null;
  readonly court: string | null;
  readonly case_reference: string | null;
  readonly auction_at: Date | null;
  readonly guarantee_payment_at: Date | null;
  readonly guarantee_window_end: string | null;
  readonly guarantee_return_at: Date | null;
  readonly minimum_bid_clp: string | null;
  readonly maximum_bid_clp: string | null;
  readonly auction_video_url: string | null;
}

interface NameRow extends RowDataPacket {
  readonly id: number;
  readonly name: string;
}

interface StatusRow extends RowDataPacket {
  readonly status: string;
}

interface SettingsRow extends RowDataPacket {
  readonly auction_eve_start_minute: number;
  readonly auction_eve_end_minute: number;
  readonly guarantee_briefing_minute_of_day: number;
}

interface FormDataRow extends RowDataPacket {
  readonly form_data: unknown;
}

const toAmount = (value: string | null): number | null =>
  value === null ? null : Math.round(Number(value));

export async function loadAuctionDetails(
  database: Database,
  workflowId: number,
): Promise<AuctionDetails & { readonly guaranteePaymentAt: Date | null }> {
  const [rows] = await database.pool.execute<PropertyRow[]>(
    `SELECT p.title, p.tribunal, p.court, p.case_reference, p.auction_at, p.guarantee_payment_at,
            p.guarantee_window_end, p.guarantee_return_at, p.minimum_bid_clp, p.maximum_bid_clp,
            p.auction_video_url
       FROM workflow_instances wi
       JOIN properties p ON p.id = wi.property_id
      WHERE wi.id = ?`,
    [workflowId],
  );
  const property = rows[0];
  const guaranteeDeadlineAt = property
    ? // La referencia no depende de la activación: el instante de inicio no se usa.
      computeScheduleInstant({ reference: 'GUARANTEE_WINDOW_END', offsetMinutes: 0 }, new Date(0), {
        auctionAt: property.auction_at,
        guaranteePaymentAt: property.guarantee_payment_at,
        guaranteeReturnAt: property.guarantee_return_at,
        balancePaymentAt: null,
        guaranteeWindowStart: null,
        guaranteeWindowEnd: property.guarantee_window_end,
      })
    : null;
  return {
    propertyTitle: property?.title ?? `Workflow ${workflowId}`,
    tribunal: property?.tribunal ?? null,
    court: property?.court ?? null,
    caseReference: property?.case_reference ?? null,
    auctionAt: property?.auction_at ?? null,
    guaranteePaymentAt: property?.guarantee_payment_at ?? null,
    guaranteeDeadlineAt,
    guaranteeReturnAt: property?.guarantee_return_at ?? null,
    minimumBidClp: toAmount(property?.minimum_bid_clp ?? null),
    maximumBidClp: toAmount(property?.maximum_bid_clp ?? null),
    auctionVideoUrl: property?.auction_video_url ?? null,
  };
}

export async function userNames(
  database: Database,
  userIds: readonly number[],
): Promise<Map<number, string>> {
  if (userIds.length === 0) return new Map();
  const [rows] = await database.pool.query<NameRow[]>(
    'SELECT id, name FROM users WHERE id IN (?)',
    [userIds],
  );
  return new Map(rows.map((row) => [row.id, row.name]));
}

export async function activeAdminIds(database: Database): Promise<number[]> {
  const [rows] = await database.pool.execute<NameRow[]>(
    `SELECT DISTINCT u.id, u.name
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
      WHERE u.status = 'ACTIVE' AND r.code = 'ADMIN'`,
  );
  return rows.map((row) => row.id);
}

async function recipientsOf(
  database: Database,
  workflowId: number,
): Promise<readonly AuctionRecipient[]> {
  return auctionRecipients(await findCurrentParticipants(database.db, workflowId));
}

async function taskStatus(
  database: Database,
  workflowId: number,
  code: string,
): Promise<string | null> {
  const [rows] = await database.pool.execute<StatusRow[]>(
    `SELECT ti.status
       FROM task_instances ti
       JOIN task_definitions td ON td.id = ti.task_definition_id
      WHERE ti.workflow_instance_id = ? AND td.code = ?`,
    [workflowId, code],
  );
  return rows[0]?.status ?? null;
}

async function workflowStatus(database: Database, workflowId: number): Promise<string | null> {
  const [rows] = await database.pool.execute<StatusRow[]>(
    'SELECT status FROM workflow_instances WHERE id = ?',
    [workflowId],
  );
  return rows[0]?.status ?? null;
}

async function scheduleSettings(database: Database, workflowId: number): Promise<ScheduleSettings> {
  const [rows] = await database.pool.execute<SettingsRow[]>(
    `SELECT s.auction_eve_start_minute, s.auction_eve_end_minute, s.guarantee_briefing_minute_of_day
       FROM workflow_notification_rule_sets wnrs
       JOIN notification_rule_set_settings s ON s.rule_set_id = wnrs.rule_set_id
      WHERE wnrs.workflow_instance_id = ?`,
    [workflowId],
  );
  const row = rows[0];
  return row
    ? {
        auctionEveStartMinute: row.auction_eve_start_minute,
        auctionEveEndMinute: row.auction_eve_end_minute,
        guaranteeBriefingMinuteOfDay: row.guarantee_briefing_minute_of_day,
      }
    : DEFAULT_SETTINGS;
}

// Reparte la víspera dentro de la ventana de forma estable por persona y workflow, para no enviar
// todos los mensajes a la misma hora (riesgo de bloqueo del número, ADR 0017).
function spreadMinutes(workflowId: number, userId: number, windowMinutes: number): number {
  if (windowMinutes <= 0) return 0;
  const hash = createHash('sha256').update(`${workflowId}:${userId}`).digest();
  return hash.readUInt32BE(0) % windowMinutes;
}

async function notify(
  dependencies: NoticeDependencies,
  input: {
    readonly userId: number;
    readonly trigger: NotificationTrigger;
    readonly workflowId: number;
    readonly taskId: number | null;
    readonly occurrence: string;
    readonly message: AuctionMessage;
    readonly withGuaranteeForm?: boolean;
  },
): Promise<void> {
  await deliverNotice(dependencies, {
    userId: input.userId,
    trigger: input.trigger,
    workflowId: input.workflowId,
    taskId: input.taskId,
    title: input.message.title,
    body: toPlainText(input.message.body),
    occurrence: input.occurrence,
    whatsappBody: input.message.body,
    ...(input.withGuaranteeForm ? { whatsappDocument: GUARANTEE_FORM_DOCUMENT } : {}),
  });
}

// ───────────── Avisos programados del workflow (víspera y garantía) ─────────────

interface PlannedJob {
  readonly trigger: Extract<NotificationTrigger, 'AUCTION_EVE' | 'GUARANTEE_BRIEFING'>;
  readonly userId: number;
  readonly scheduledAt: Date;
  readonly occurrenceKey: string;
}

// Vuelve a planificar la víspera y el mensaje de garantía según el estado actual del workflow.
// Un aviso ya enviado nunca se repite (misma clave), uno que ya no corresponde se cancela y uno
// cancelado antes vuelve a quedar pendiente si corresponde otra vez.
export async function rescheduleWorkflowNotices(
  dependencies: NoticeDependencies,
  workflowId: number,
): Promise<void> {
  const { database } = dependencies;
  const planned: PlannedJob[] = [];
  if ((await workflowStatus(database, workflowId)) === 'ACTIVE') {
    const now = dependencies.clock.now();
    const details = await loadAuctionDetails(database, workflowId);
    const settings = await scheduleSettings(database, workflowId);
    const recipients = await recipientsOf(database, workflowId);
    const isAssigned =
      (await taskStatus(database, workflowId, ASSIGN_PARTICIPANTS_TASK_CODE)) === 'COMPLETED' &&
      (await isRuleEnabled(database, workflowId, 'AUCTION_EVE'));
    const isGuaranteeApproved =
      (await taskStatus(database, workflowId, GUARANTEE_REVIEW_TASK_CODE)) === 'COMPLETED' &&
      (await isRuleEnabled(database, workflowId, 'GUARANTEE_BRIEFING'));

    for (const recipient of recipients) {
      const { auctionAt, guaranteePaymentAt } = details;
      if (isAssigned && auctionAt) {
        const minute =
          settings.auctionEveStartMinute +
          spreadMinutes(
            workflowId,
            recipient.userId,
            settings.auctionEveEndMinute - settings.auctionEveStartMinute,
          );
        const scheduledAt = atBusinessMinuteOfDay(auctionAt, -1, minute);
        // La víspera no se envía de forma retroactiva.
        if (scheduledAt > now) {
          planned.push({
            trigger: 'AUCTION_EVE',
            userId: recipient.userId,
            scheduledAt,
            occurrenceKey: deduplicationKey(
              'workflow-job',
              workflowId,
              'AUCTION_EVE',
              recipient.userId,
              auctionAt.toISOString(),
            ),
          });
        }
      }
      if (isGuaranteeApproved && guaranteePaymentAt) {
        const morning = atBusinessMinuteOfDay(
          guaranteePaymentAt,
          0,
          settings.guaranteeBriefingMinuteOfDay,
        );
        planned.push({
          trigger: 'GUARANTEE_BRIEFING',
          userId: recipient.userId,
          scheduledAt: morning > now ? morning : now,
          occurrenceKey: deduplicationKey(
            'workflow-job',
            workflowId,
            'GUARANTEE_BRIEFING',
            recipient.userId,
            guaranteePaymentAt.toISOString(),
          ),
        });
      }
    }
  }

  for (const job of planned) {
    // MySQL evalúa las asignaciones en orden: `status` va al final para que las anteriores vean
    // el estado original.
    await database.pool.execute(
      `INSERT INTO notification_jobs
         (workflow_instance_id, task_instance_id, user_id, event_type, occurrence_key, scheduled_at)
       VALUES (?, NULL, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         scheduled_at = IF(status = 'COMPLETED', scheduled_at, VALUES(scheduled_at)),
         attempts = IF(status = 'COMPLETED', attempts, 0),
         locked_by = IF(status = 'COMPLETED', locked_by, NULL),
         locked_until = IF(status = 'COMPLETED', locked_until, NULL),
         status = IF(status = 'COMPLETED', status, 'PENDING')`,
      [workflowId, job.userId, job.trigger, job.occurrenceKey, job.scheduledAt],
    );
  }
  const keepKeys = planned.map((job) => job.occurrenceKey);
  await database.pool.query(
    `UPDATE notification_jobs
        SET status = 'CANCELLED', locked_by = NULL, locked_until = NULL
      WHERE workflow_instance_id = ? AND task_instance_id IS NULL
        AND status IN ('PENDING', 'PROCESSING')
        ${keepKeys.length > 0 ? 'AND occurrence_key NOT IN (?)' : ''}`,
    keepKeys.length > 0 ? [workflowId, keepKeys] : [workflowId],
  );
}

export type WorkflowJobOutcome = 'DELIVERED' | 'CANCELLED';

// Materializa un aviso programado del workflow si sigue vigente.
export async function deliverWorkflowJob(
  dependencies: NoticeDependencies,
  job: {
    readonly workflowId: number;
    readonly userId: number;
    readonly trigger: NotificationTrigger;
    readonly occurrenceKey: string;
  },
): Promise<WorkflowJobOutcome> {
  const { database } = dependencies;
  if ((await workflowStatus(database, job.workflowId)) !== 'ACTIVE') return 'CANCELLED';
  const recipient = (await recipientsOf(database, job.workflowId)).find(
    (candidate) => candidate.userId === job.userId,
  );
  if (!recipient) return 'CANCELLED';
  if (!(await isRuleEnabled(database, job.workflowId, job.trigger))) return 'DELIVERED';

  const details = await loadAuctionDetails(database, job.workflowId);
  const name = (await userNames(database, [job.userId])).get(job.userId) ?? '';
  const isBriefing = job.trigger === 'GUARANTEE_BRIEFING';
  await notify(dependencies, {
    userId: job.userId,
    trigger: job.trigger,
    workflowId: job.workflowId,
    taskId: null,
    occurrence: job.occurrenceKey,
    message: isBriefing
      ? guaranteeBriefingMessage(name, recipient.role, details)
      : auctionEveMessage(name, recipient.role, details),
    withGuaranteeForm: isBriefing && includesManager(recipient.role),
  });
  return 'DELIVERED';
}

// ───────────── Reacciones a eventos del workflow ─────────────

async function notifyRecipients(
  dependencies: NoticeDependencies,
  workflowId: number,
  trigger: NotificationTrigger,
  occurrence: string,
  build: (name: string, role: AuctionRole, details: AuctionDetails) => AuctionMessage,
): Promise<void> {
  const { database } = dependencies;
  if (!(await isRuleEnabled(database, workflowId, trigger))) return;
  const recipients = await recipientsOf(database, workflowId);
  const names = await userNames(
    database,
    recipients.map((recipient) => recipient.userId),
  );
  const details = await loadAuctionDetails(database, workflowId);
  for (const recipient of recipients) {
    await notify(dependencies, {
      userId: recipient.userId,
      trigger,
      workflowId,
      taskId: null,
      occurrence,
      message: build(names.get(recipient.userId) ?? '', recipient.role, details),
    });
  }
}

// «Asignar gestor y postor» completada: aviso de asignación y víspera programada.
export async function onParticipantsConfirmed(
  dependencies: NoticeDependencies,
  workflowId: number,
  occurrence: string,
): Promise<void> {
  await notifyRecipients(
    dependencies,
    workflowId,
    'PARTICIPANT_ASSIGNED',
    occurrence,
    (name, role, details) => participantAssignedMessage(name, role, details),
  );
  await rescheduleWorkflowNotices(dependencies, workflowId);
}

export async function onParticipationDeclined(
  dependencies: NoticeDependencies,
  workflowId: number,
  occurrence: string,
): Promise<void> {
  await notifyRecipients(
    dependencies,
    workflowId,
    'PARTICIPATION_DECLINED',
    occurrence,
    (name, _role, details) => participationDeclinedMessage(name, details),
  );
  await rescheduleWorkflowNotices(dependencies, workflowId);
}

interface ParticipantChange {
  readonly participantType: ParticipantType;
  readonly previousUserId: number;
  readonly newUserId: number;
}

// Cambio de gestor o postor después de confirmada la asignación: quien sale recibe aviso, quien
// entra recibe la asignación y los mensajes vigentes del punto en que está el flujo.
export async function onParticipantChanged(
  dependencies: NoticeDependencies,
  workflowId: number,
  change: ParticipantChange,
  occurrence: string,
): Promise<void> {
  const { database } = dependencies;
  if (change.participantType === 'LEGAL_REVIEWER') return;
  if ((await taskStatus(database, workflowId, ASSIGN_PARTICIPANTS_TASK_CODE)) !== 'COMPLETED') {
    return;
  }
  const details = await loadAuctionDetails(database, workflowId);
  const names = await userNames(database, [change.previousUserId, change.newUserId]);
  if (await isRuleEnabled(database, workflowId, 'PARTICIPANT_UNASSIGNED')) {
    await notify(dependencies, {
      userId: change.previousUserId,
      trigger: 'PARTICIPANT_UNASSIGNED',
      workflowId,
      taskId: null,
      occurrence,
      message: participantUnassignedMessage(
        names.get(change.previousUserId) ?? '',
        change.participantType,
        details,
      ),
    });
  }
  const recipient = (await recipientsOf(database, workflowId)).find(
    (candidate) => candidate.userId === change.newUserId,
  );
  if (recipient && (await isRuleEnabled(database, workflowId, 'PARTICIPANT_ASSIGNED'))) {
    await notify(dependencies, {
      userId: recipient.userId,
      trigger: 'PARTICIPANT_ASSIGNED',
      workflowId,
      taskId: null,
      occurrence,
      message: participantAssignedMessage(
        names.get(recipient.userId) ?? '',
        recipient.role,
        details,
      ),
    });
  }
  // La víspera y la garantía se replanifican para los titulares vigentes; quien entra después
  // del mensaje de garantía lo recibe de inmediato.
  await rescheduleWorkflowNotices(dependencies, workflowId);
}

interface AuctionOutcome {
  readonly outcome: unknown;
  readonly awardedAmountClp: unknown;
}

async function auctionOutcomeOf(
  database: Database,
  taskId: number,
): Promise<AuctionOutcome | null> {
  const [rows] = await database.pool.execute<FormDataRow[]>(
    'SELECT form_data FROM task_evidence_submissions WHERE task_instance_id = ?',
    [taskId],
  );
  const formData = rows[0]?.form_data;
  if (!formData || typeof formData !== 'object') return null;
  const data = formData as Record<string, unknown>;
  return { outcome: data.outcome, awardedAmountClp: data.awardedAmountClp };
}

interface UserIdRow extends RowDataPacket {
  readonly user_id: number;
}

async function awardRecipients(database: Database, workflowId: number): Promise<number[]> {
  const [rows] = await database.pool.execute<UserIdRow[]>(
    `SELECT nar.user_id
       FROM workflow_notification_rule_sets wnrs
       JOIN notification_award_recipients nar ON nar.rule_set_id = wnrs.rule_set_id
       JOIN users u ON u.id = nar.user_id
      WHERE wnrs.workflow_instance_id = ? AND u.status = 'ACTIVE'
      ORDER BY nar.user_id`,
    [workflowId],
  );
  return rows.map((row) => row.user_id);
}

// Resultado registrado: adjudicado → destinatarios configurados; no adjudicado → el gestor retira
// el Vale Vista.
export async function onAuctionResult(
  dependencies: NoticeDependencies,
  workflowId: number,
  taskId: number,
  occurrence: string,
): Promise<void> {
  const { database } = dependencies;
  const result = await auctionOutcomeOf(database, taskId);
  if (result?.outcome === 'AWARDED') {
    if (!(await isRuleEnabled(database, workflowId, 'AUCTION_AWARDED'))) return;
    const details = await loadAuctionDetails(database, workflowId);
    const amount = typeof result.awardedAmountClp === 'number' ? result.awardedAmountClp : null;
    for (const userId of await awardRecipients(database, workflowId)) {
      await notify(dependencies, {
        userId,
        trigger: 'AUCTION_AWARDED',
        workflowId,
        taskId,
        occurrence,
        message: auctionAwardedMessage(details, amount),
      });
    }
    return;
  }
  if (result?.outcome === 'NOT_AWARDED') {
    if (!(await isRuleEnabled(database, workflowId, 'AUCTION_NOT_AWARDED'))) return;
    const manager = (await recipientsOf(database, workflowId)).find((recipient) =>
      includesManager(recipient.role),
    );
    if (!manager) return;
    const details = await loadAuctionDetails(database, workflowId);
    const name = (await userNames(database, [manager.userId])).get(manager.userId) ?? '';
    await notify(dependencies, {
      userId: manager.userId,
      trigger: 'AUCTION_NOT_AWARDED',
      workflowId,
      taskId,
      occurrence,
      message: auctionNotAwardedMessage(name, details),
    });
  }
}

export async function onTaskSos(
  dependencies: NoticeDependencies,
  task: { readonly id: number; readonly workflowId: number; readonly holderId: number | null },
  reason: string,
  occurrence: string,
): Promise<void> {
  const { database } = dependencies;
  if (!(await isRuleEnabled(database, task.workflowId, 'TASK_SOS'))) return;
  const details = await loadAuctionDetails(database, task.workflowId);
  const holderName =
    task.holderId === null
      ? 'El titular'
      : ((await userNames(database, [task.holderId])).get(task.holderId) ?? 'El titular');
  for (const adminId of await activeAdminIds(database)) {
    await notify(dependencies, {
      userId: adminId,
      trigger: 'TASK_SOS',
      workflowId: task.workflowId,
      taskId: task.id,
      occurrence,
      message: taskSosMessage(holderName, reason, details),
    });
  }
}

export async function escalationNoticeFor(
  database: Database,
  task: { readonly workflowId: number; readonly name: string; readonly holderId: number | null },
): Promise<AuctionMessage> {
  const details = await loadAuctionDetails(database, task.workflowId);
  const holderName =
    task.holderId === null
      ? null
      : ((await userNames(database, [task.holderId])).get(task.holderId) ?? null);
  return taskEscalatedMessage(task.name, holderName, details);
}

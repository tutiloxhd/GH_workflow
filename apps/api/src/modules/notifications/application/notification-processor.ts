import type { RowDataPacket } from 'mysql2/promise';
import type { NotificationTrigger } from '../../../platform/database/schema/notification.schema.js';
import { resolveEvidenceForm } from '../../workflow/domain/evidence-forms.js';
import {
  ASSIGN_PARTICIPANTS_TASK_CODE,
  AUCTION_RESULT_TASK_CODE,
  GUARANTEE_REVIEW_TASK_CODE,
} from '../../workflow/domain/task-rules.js';
import { toPlainText } from '../domain/auction-messages.js';
import {
  activeAdminIds,
  deliverWorkflowJob,
  escalationNoticeFor,
  onAuctionResult,
  onParticipantChanged,
  onParticipantsConfirmed,
  onParticipationDeclined,
  onTaskSos,
  rescheduleWorkflowNotices,
} from './auction-notices.js';
import {
  deduplicationKey,
  deliverNotice,
  isRuleEnabled,
  type NoticeDependencies,
} from './notice-delivery.js';

const LEASE_MILLISECONDS = 60_000;
const BATCH_SIZE = 25;
const MAX_ATTEMPTS = 5;

export type NotificationProcessorDependencies = NoticeDependencies;

interface OutboxRow extends RowDataPacket {
  readonly id: number;
  readonly event_type: string;
  readonly workflow_instance_id: number;
  readonly task_instance_id: number | null;
  readonly payload: unknown;
}

interface TaskRow extends RowDataPacket {
  readonly id: number;
  readonly workflow_instance_id: number;
  readonly name: string;
  readonly code: string;
  readonly evidence_form: unknown;
  readonly status: string;
  readonly assigned_user_id: number | null;
  readonly due_at: Date | null;
  readonly alert_at: Date | null;
  readonly escalation_at: Date | null;
}

interface UserRow extends RowDataPacket {
  readonly id: number;
}

interface WorkflowRow extends RowDataPacket {
  readonly title: string | null;
}

type TaskJobTrigger = 'TASK_REMINDER' | 'TASK_ESCALATION' | 'TASK_OVERDUE';

interface JobRow extends RowDataPacket {
  readonly id: number;
  readonly workflow_instance_id: number;
  readonly task_instance_id: number | null;
  readonly user_id: number;
  readonly event_type: TaskJobTrigger | 'AUCTION_EVE' | 'GUARANTEE_BRIEFING';
  readonly occurrence_key: string;
  readonly attempts: number;
}

const TITLES: Partial<Record<NotificationTrigger, string>> = {
  TASK_ASSIGNED: 'Se te ha activado una tarea',
  TASK_REMINDER: 'Alerta de tarea',
  TASK_OVERDUE: 'Tarea vencida',
  TASK_COMPLETED: 'Tarea completada',
  EVIDENCE_SUBMITTED: 'Evidencia registrada para revisión legal',
  WORKFLOW_SUSPENDED: 'Workflow suspendido',
  WORKFLOW_RESUMED: 'Workflow reanudado',
  WORKFLOW_CANCELLED: 'Workflow cancelado',
  WORKFLOW_REPROGRAMMED: 'Workflow reprogramado',
};

const OPEN_TASK_STATUSES = ['READY', 'IN_PROGRESS'];
const WORKFLOW_LIFECYCLE_EVENTS = [
  'WORKFLOW_SUSPENDED',
  'WORKFLOW_RESUMED',
  'WORKFLOW_CANCELLED',
  'WORKFLOW_REPROGRAMMED',
] as const;

const TASK_COLUMNS = `ti.id, ti.workflow_instance_id, td.code, td.name, td.evidence_form, ti.status,
       ti.assigned_user_id, ti.due_at, ti.alert_at, ti.escalation_at`;

async function findTask(
  dependencies: NotificationProcessorDependencies,
  taskId: number,
): Promise<TaskRow | undefined> {
  const [rows] = await dependencies.database.pool.execute<TaskRow[]>(
    `SELECT ${TASK_COLUMNS}
       FROM task_instances ti
       JOIN task_definitions td ON td.id = ti.task_definition_id
      WHERE ti.id = ?`,
    [taskId],
  );
  return rows[0];
}

async function workflowParticipants(
  dependencies: NotificationProcessorDependencies,
  workflowId: number,
): Promise<number[]> {
  const [rows] = await dependencies.database.pool.execute<UserRow[]>(
    `SELECT DISTINCT u.id
       FROM workflow_participants wp
       JOIN users u ON u.id = wp.user_id
      WHERE wp.workflow_instance_id = ? AND u.status = 'ACTIVE'`,
    [workflowId],
  );
  return rows.map((row) => row.id);
}

async function workflowTitle(
  dependencies: NotificationProcessorDependencies,
  workflowId: number,
): Promise<string> {
  const [rows] = await dependencies.database.pool.execute<WorkflowRow[]>(
    `SELECT p.title
       FROM workflow_instances wi
       JOIN properties p ON p.id = wi.property_id
      WHERE wi.id = ?`,
    [workflowId],
  );
  return rows[0]?.title ?? `Workflow ${workflowId}`;
}

// Aviso solo para la app, con el título estándar de su tipo.
async function notifyInApp(
  dependencies: NotificationProcessorDependencies,
  input: {
    readonly userId: number;
    readonly trigger: NotificationTrigger;
    readonly workflowId: number;
    readonly taskId: number | null;
    readonly body: string;
    readonly occurrence: string;
  },
): Promise<void> {
  await deliverNotice(dependencies, {
    ...input,
    title: TITLES[input.trigger] ?? 'Notificación',
  });
}

async function cancelPendingJobs(
  dependencies: NotificationProcessorDependencies,
  taskId: number,
): Promise<void> {
  await dependencies.database.pool.execute(
    `UPDATE notification_jobs
        SET status = 'CANCELLED', locked_by = NULL, locked_until = NULL
      WHERE task_instance_id = ? AND status IN ('PENDING', 'PROCESSING')`,
    [taskId],
  );
}

const TIMING_EVENT_TYPES: Readonly<Record<TaskJobTrigger, string>> = {
  TASK_REMINDER: 'TASK_DUE_SOON',
  TASK_OVERDUE: 'TASK_OVERDUE',
  TASK_ESCALATION: 'TASK_ESCALATED',
};

async function recordTaskTimingEvent(
  dependencies: NotificationProcessorDependencies,
  task: TaskRow,
  notificationTrigger: TaskJobTrigger,
  occurredAt: Date,
): Promise<void> {
  const eventType = TIMING_EVENT_TYPES[notificationTrigger];
  const anchor = notificationTrigger === 'TASK_ESCALATION' ? task.escalation_at : task.due_at;
  const occurrenceKey = deduplicationKey(
    'workflow-event',
    task.id,
    eventType,
    anchor?.toISOString() ?? 'without-due-date',
  );
  await dependencies.database.pool.execute(
    `INSERT IGNORE INTO workflow_events
       (workflow_instance_id, task_instance_id, actor_user_id, event_type, occurrence_key,
        event_source, details, occurred_at)
     VALUES (?, ?, NULL, ?, ?, 'SYSTEM', ?, ?)`,
    [
      task.workflow_instance_id,
      task.id,
      eventType,
      occurrenceKey,
      JSON.stringify({
        dueAt: task.due_at?.toISOString() ?? null,
        ...(notificationTrigger === 'TASK_ESCALATION'
          ? { escalationAt: task.escalation_at?.toISOString() ?? null }
          : {}),
      }),
      occurredAt,
    ],
  );
}

// Alertas por tarea (ADR 0018): alerta → titular, plazo → titular, escalamiento → ADMIN.
// Una alerta cuya hora ya pasó no se envía; el vencimiento y el escalamiento atrasados sí, de
// inmediato.
async function scheduleTaskNotifications(
  dependencies: NotificationProcessorDependencies,
  task: TaskRow,
  occurrence: string,
): Promise<void> {
  if (!OPEN_TASK_STATUSES.includes(task.status)) return;
  const now = dependencies.clock.now();
  const notBefore = (instant: Date) => (instant > now ? instant : now);
  const jobs: { trigger: TaskJobTrigger; userId: number; scheduledAt: Date }[] = [];
  if (task.assigned_user_id !== null) {
    if (task.alert_at && task.alert_at > now) {
      jobs.push({
        trigger: 'TASK_REMINDER',
        userId: task.assigned_user_id,
        scheduledAt: task.alert_at,
      });
    }
    if (task.due_at) {
      jobs.push({
        trigger: 'TASK_OVERDUE',
        userId: task.assigned_user_id,
        scheduledAt: notBefore(task.due_at),
      });
    }
  }
  if (
    task.escalation_at &&
    (await isRuleEnabled(dependencies.database, task.workflow_instance_id, 'TASK_ESCALATION'))
  ) {
    for (const userId of await activeAdminIds(dependencies.database)) {
      jobs.push({ trigger: 'TASK_ESCALATION', userId, scheduledAt: notBefore(task.escalation_at) });
    }
  }

  for (const job of jobs) {
    await dependencies.database.pool.execute(
      `INSERT IGNORE INTO notification_jobs
         (workflow_instance_id, task_instance_id, user_id, event_type, occurrence_key, scheduled_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        task.workflow_instance_id,
        task.id,
        job.userId,
        job.trigger,
        deduplicationKey(
          task.id,
          job.trigger,
          job.userId,
          occurrence,
          job.scheduledAt.toISOString(),
        ),
        job.scheduledAt,
      ],
    );
  }
}

export async function rebuildNotificationsForRuleSet(
  dependencies: NotificationProcessorDependencies,
  ruleSetId: number,
): Promise<void> {
  const [tasks] = await dependencies.database.pool.execute<TaskRow[]>(
    `SELECT ${TASK_COLUMNS}
       FROM workflow_notification_rule_sets wnrs
       JOIN task_instances ti ON ti.workflow_instance_id = wnrs.workflow_instance_id
       JOIN task_definitions td ON td.id = ti.task_definition_id
      WHERE wnrs.rule_set_id = ? AND ti.status IN ('READY', 'IN_PROGRESS')`,
    [ruleSetId],
  );
  const occurrence = `rule-set-${ruleSetId}`;
  for (const task of tasks) {
    await cancelPendingJobs(dependencies, task.id);
    await scheduleTaskNotifications(dependencies, task, occurrence);
  }
}

const payloadOf = (row: OutboxRow): Record<string, unknown> =>
  row.payload && typeof row.payload === 'object' ? (row.payload as Record<string, unknown>) : {};

async function handleWorkflowLifecycle(
  dependencies: NotificationProcessorDependencies,
  row: OutboxRow,
  eventType: (typeof WORKFLOW_LIFECYCLE_EVENTS)[number],
): Promise<void> {
  const workflowId = row.workflow_instance_id;
  // La suspensión por «No participa» ya avisa con su propio mensaje (PARTICIPATION_DECLINED).
  const isDecision = eventType === 'WORKFLOW_SUSPENDED' && 'decidedByTaskId' in payloadOf(row);
  if (!isDecision && (await isRuleEnabled(dependencies.database, workflowId, eventType))) {
    const body = await workflowTitle(dependencies, workflowId);
    for (const userId of await workflowParticipants(dependencies, workflowId)) {
      await notifyInApp(dependencies, {
        userId,
        trigger: eventType,
        workflowId,
        taskId: null,
        body,
        occurrence: String(row.id),
      });
    }
  }
  await rescheduleWorkflowNotices(dependencies, workflowId);
}

// PARTICIPANT_UNASSIGNED { userId, replacedByUserId } o PARTICIPANT_REPLACED_BY_BACKUP
// { previousUserId, newUserId }: misma reacción, el anterior sale y el nuevo entra.
async function handleParticipantEvent(
  dependencies: NotificationProcessorDependencies,
  row: OutboxRow,
): Promise<void> {
  const payload = payloadOf(row);
  const previousUserId = payload.userId ?? payload.previousUserId;
  const newUserId = payload.replacedByUserId ?? payload.newUserId;
  const participantType = payload.participantType;
  if (
    typeof previousUserId !== 'number' ||
    typeof newUserId !== 'number' ||
    (participantType !== 'MANAGER' &&
      participantType !== 'BIDDER' &&
      participantType !== 'LEGAL_REVIEWER')
  ) {
    return;
  }
  await onParticipantChanged(
    dependencies,
    row.workflow_instance_id,
    { participantType, previousUserId, newUserId },
    String(row.id),
  );
}

async function handleTaskCompleted(
  dependencies: NotificationProcessorDependencies,
  row: OutboxRow,
  task: TaskRow,
): Promise<void> {
  const occurrence = String(row.id);
  await cancelPendingJobs(dependencies, task.id);
  if (
    task.assigned_user_id &&
    (await isRuleEnabled(dependencies.database, task.workflow_instance_id, 'TASK_COMPLETED'))
  ) {
    await notifyInApp(dependencies, {
      userId: task.assigned_user_id,
      trigger: 'TASK_COMPLETED',
      workflowId: task.workflow_instance_id,
      taskId: task.id,
      body: task.name,
      occurrence,
    });
  }
  if (task.code === ASSIGN_PARTICIPANTS_TASK_CODE) {
    await onParticipantsConfirmed(dependencies, task.workflow_instance_id, occurrence);
  } else if (task.code === GUARANTEE_REVIEW_TASK_CODE) {
    await rescheduleWorkflowNotices(dependencies, task.workflow_instance_id);
  } else if (task.code === AUCTION_RESULT_TASK_CODE) {
    await onAuctionResult(dependencies, task.workflow_instance_id, task.id, occurrence);
  }
}

async function notifyLegalOfEvidence(
  dependencies: NotificationProcessorDependencies,
  task: TaskRow,
  occurrence: string,
): Promise<void> {
  const [reviewers] = await dependencies.database.pool.execute<UserRow[]>(
    `SELECT DISTINCT wp.user_id AS id FROM workflow_participants wp
      JOIN users u ON u.id = wp.user_id
     WHERE wp.workflow_instance_id = ? AND wp.participant_type = 'LEGAL_REVIEWER'
       AND wp.assignment_type = 'PRIMARY' AND wp.valid_to IS NULL AND u.status = 'ACTIVE'`,
    [task.workflow_instance_id],
  );
  for (const reviewer of reviewers) {
    await notifyInApp(dependencies, {
      userId: reviewer.id,
      trigger: 'EVIDENCE_SUBMITTED',
      workflowId: task.workflow_instance_id,
      taskId: task.id,
      body: `Se registró evidencia en ${task.name}`,
      occurrence,
    });
  }
}

const TASK_RESCHEDULING_EVENTS = [
  'TASK_ASSIGNED',
  'TASK_DEADLINE_CHANGED',
  'TASK_DUE_DATE_RECALCULATED',
  'TASK_RESUMED',
];

async function handleOutboxRow(
  dependencies: NotificationProcessorDependencies,
  row: OutboxRow,
): Promise<void> {
  const lifecycleEvent = WORKFLOW_LIFECYCLE_EVENTS.find((type) => type === row.event_type);
  if (lifecycleEvent) {
    await handleWorkflowLifecycle(dependencies, row, lifecycleEvent);
    return;
  }
  if (
    row.event_type === 'PARTICIPANT_UNASSIGNED' ||
    row.event_type === 'PARTICIPANT_REPLACED_BY_BACKUP'
  ) {
    await handleParticipantEvent(dependencies, row);
    return;
  }
  if (!row.task_instance_id) return;
  const task = await findTask(dependencies, row.task_instance_id);
  if (!task) return;
  const occurrence = String(row.id);

  switch (row.event_type) {
    case 'PARTICIPATION_DECLINED':
      await onParticipationDeclined(dependencies, task.workflow_instance_id, occurrence);
      return;
    case 'TASK_SOS_RAISED': {
      const reason = payloadOf(row).reason;
      await onTaskSos(
        dependencies,
        { id: task.id, workflowId: task.workflow_instance_id, holderId: task.assigned_user_id },
        typeof reason === 'string' ? reason : '',
        occurrence,
      );
      return;
    }
    case 'EVIDENCE_SUBMITTED':
      if (
        resolveEvidenceForm(task.code, task.evidence_form)?.notifyLegalOnSubmit &&
        (await isRuleEnabled(
          dependencies.database,
          task.workflow_instance_id,
          'EVIDENCE_SUBMITTED',
        ))
      ) {
        await notifyLegalOfEvidence(dependencies, task, occurrence);
      }
      return;
    case 'TASK_COMPLETED':
      await handleTaskCompleted(dependencies, row, task);
      return;
    case 'TASK_CANCELLED':
    case 'TASK_SUSPENDED':
      await cancelPendingJobs(dependencies, task.id);
      return;
    default:
      break;
  }

  if (TASK_RESCHEDULING_EVENTS.includes(row.event_type)) {
    await cancelPendingJobs(dependencies, task.id);
  }
  if (
    (row.event_type === 'TASK_ACTIVATED' || row.event_type === 'TASK_ASSIGNED') &&
    task.assigned_user_id &&
    (await isRuleEnabled(dependencies.database, task.workflow_instance_id, 'TASK_ASSIGNED'))
  ) {
    await notifyInApp(dependencies, {
      userId: task.assigned_user_id,
      trigger: 'TASK_ASSIGNED',
      workflowId: task.workflow_instance_id,
      taskId: task.id,
      body: task.name,
      occurrence,
    });
  }
  if (row.event_type === 'TASK_ACTIVATED' || TASK_RESCHEDULING_EVENTS.includes(row.event_type)) {
    await scheduleTaskNotifications(dependencies, task, occurrence);
  }
}

export async function processNotificationOutbox(
  dependencies: NotificationProcessorDependencies,
  workerId: string,
): Promise<number> {
  const connection = await dependencies.database.pool.getConnection();
  const now = dependencies.clock.now();
  const lockedUntil = new Date(now.getTime() + LEASE_MILLISECONDS);
  let rows: OutboxRow[] = [];
  try {
    await connection.beginTransaction();
    const [selected] = await connection.execute<OutboxRow[]>(
      `SELECT id, event_type, workflow_instance_id, task_instance_id, payload
         FROM notification_outbox
        WHERE processed_at IS NULL AND available_at <= ?
          AND (locked_until IS NULL OR locked_until < ?)
        ORDER BY id
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED`,
      [now, now],
    );
    rows = selected;
    for (const row of rows) {
      await connection.execute(
        `UPDATE notification_outbox
            SET locked_by = ?, locked_until = ?, attempts = attempts + 1
          WHERE id = ?`,
        [workerId, lockedUntil, row.id],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  for (const row of rows) {
    try {
      await handleOutboxRow(dependencies, row);
      await dependencies.database.pool.execute(
        `UPDATE notification_outbox
            SET processed_at = ?, locked_by = NULL, locked_until = NULL, last_error = NULL
          WHERE id = ? AND locked_by = ?`,
        [dependencies.clock.now(), row.id, workerId],
      );
    } catch (error) {
      await dependencies.database.pool.execute(
        `UPDATE notification_outbox
            SET locked_by = NULL, locked_until = NULL, available_at = DATE_ADD(?, INTERVAL 1 MINUTE),
                last_error = ?
          WHERE id = ? AND locked_by = ?`,
        [
          dependencies.clock.now(),
          error instanceof Error ? error.name : 'UnknownError',
          row.id,
          workerId,
        ],
      );
    }
  }
  return rows.length;
}

type JobOutcome = 'COMPLETED' | 'CANCELLED';

async function processTaskJob(
  dependencies: NotificationProcessorDependencies,
  job: JobRow,
  taskId: number,
  trigger: TaskJobTrigger,
): Promise<JobOutcome> {
  const task = await findTask(dependencies, taskId);
  if (!task || !OPEN_TASK_STATUSES.includes(task.status)) return 'CANCELLED';
  if (trigger !== 'TASK_ESCALATION' && task.assigned_user_id !== job.user_id) return 'CANCELLED';

  await recordTaskTimingEvent(dependencies, task, trigger, dependencies.clock.now());
  if (!(await isRuleEnabled(dependencies.database, task.workflow_instance_id, trigger))) {
    return 'COMPLETED';
  }
  if (trigger === 'TASK_ESCALATION') {
    const message = await escalationNoticeFor(dependencies.database, {
      workflowId: task.workflow_instance_id,
      name: task.name,
      holderId: task.assigned_user_id,
    });
    await deliverNotice(dependencies, {
      userId: job.user_id,
      trigger,
      workflowId: task.workflow_instance_id,
      taskId: task.id,
      title: message.title,
      body: toPlainText(message.body),
      whatsappBody: message.body,
      occurrence: job.occurrence_key,
    });
    return 'COMPLETED';
  }
  await notifyInApp(dependencies, {
    userId: job.user_id,
    trigger,
    workflowId: task.workflow_instance_id,
    taskId: task.id,
    body: task.name,
    occurrence: job.occurrence_key,
  });
  return 'COMPLETED';
}

async function processJob(
  dependencies: NotificationProcessorDependencies,
  job: JobRow,
): Promise<JobOutcome> {
  if (job.event_type === 'AUCTION_EVE' || job.event_type === 'GUARANTEE_BRIEFING') {
    const outcome = await deliverWorkflowJob(dependencies, {
      workflowId: job.workflow_instance_id,
      userId: job.user_id,
      trigger: job.event_type,
      occurrenceKey: job.occurrence_key,
    });
    return outcome === 'DELIVERED' ? 'COMPLETED' : 'CANCELLED';
  }
  if (job.task_instance_id === null) return 'CANCELLED';
  return processTaskJob(dependencies, job, job.task_instance_id, job.event_type);
}

export async function processDueNotificationJobs(
  dependencies: NotificationProcessorDependencies,
  workerId = 'notifications-scheduler',
): Promise<number> {
  const now = dependencies.clock.now();
  const lockedUntil = new Date(now.getTime() + LEASE_MILLISECONDS);
  const connection = await dependencies.database.pool.getConnection();
  let jobs: JobRow[] = [];
  try {
    await connection.beginTransaction();
    const [selected] = await connection.execute<JobRow[]>(
      `SELECT id, workflow_instance_id, task_instance_id, user_id, event_type, occurrence_key,
              attempts
         FROM notification_jobs
        WHERE scheduled_at <= ?
          AND (status = 'PENDING' OR (status = 'PROCESSING' AND locked_until < ?))
        ORDER BY scheduled_at, id
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED`,
      [now, now],
    );
    jobs = selected;
    for (const job of jobs) {
      await connection.execute(
        `UPDATE notification_jobs
            SET status = 'PROCESSING', locked_by = ?, locked_until = ?, attempts = attempts + 1
          WHERE id = ?`,
        [workerId, lockedUntil, job.id],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  for (const job of jobs) {
    try {
      const outcome = await processJob(dependencies, job);
      await dependencies.database.pool.execute(
        `UPDATE notification_jobs
            SET status = ?, completed_at = ?, locked_by = NULL, locked_until = NULL
          WHERE id = ? AND status = 'PROCESSING' AND locked_by = ?`,
        [outcome, outcome === 'COMPLETED' ? now : null, job.id, workerId],
      );
    } catch (error) {
      const hasFailed = job.attempts + 1 >= MAX_ATTEMPTS;
      const retryAt = new Date(now.getTime() + 2 ** Math.min(job.attempts + 1, 6) * 60_000);
      await dependencies.database.pool.execute(
        `UPDATE notification_jobs
            SET status = ?, scheduled_at = ?,
                locked_by = NULL, locked_until = NULL, last_error = ?
          WHERE id = ? AND status = 'PROCESSING' AND locked_by = ?`,
        [
          hasFailed ? 'FAILED' : 'PENDING',
          retryAt,
          error instanceof Error ? error.name : 'UnknownError',
          job.id,
          workerId,
        ],
      );
    }
  }
  return jobs.length;
}

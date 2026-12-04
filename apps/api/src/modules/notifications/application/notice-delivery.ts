import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import type { Clock } from '../../../platform/clock/clock.js';
import type { Database } from '../../../platform/database/database.js';
import type { NotificationTrigger } from '../../../platform/database/schema/notification.schema.js';
import { WHATSAPP_PHONE_PATTERN } from '../domain/whatsapp-phone.js';
import { enqueuePushDeliveries } from './push-deliveries.js';

// Entrega de un aviso (ADR 0008, 0015 y 0017): la notificación interna es la fuente autoritativa;
// Web Push y WhatsApp son canales adicionales que se encolan después de crearla.

export interface NoticeDependencies {
  readonly database: Database;
  readonly clock: Clock;
  readonly enablePush?: boolean;
  readonly enableWhatsapp?: boolean;
}

export interface Notice {
  readonly userId: number;
  readonly trigger: NotificationTrigger;
  readonly workflowId: number | null;
  readonly taskId: number | null;
  readonly title: string;
  // Texto de la app, sin formato.
  readonly body: string;
  // Identifica la ocurrencia: el mismo aviso nunca se crea dos veces para la misma persona.
  readonly occurrence: string;
  // Texto con formato de WhatsApp. Se envía solo si la regla del aviso tiene WhatsApp activo.
  readonly whatsappBody?: string;
  // Documento que se adjunta como un segundo mensaje de WhatsApp.
  readonly whatsappDocument?: { readonly key: string; readonly caption: string };
}

export const deduplicationKey = (...parts: readonly (string | number)[]): string =>
  createHash('sha256').update(parts.join(':')).digest('hex');

interface IdRow extends RowDataPacket {
  readonly id: number;
}

interface WhatsappRuleRow extends RowDataPacket {
  readonly is_whatsapp_enabled: number;
}

interface PhoneRow extends RowDataPacket {
  readonly whatsapp_phone: string | null;
}

interface EnabledRow extends RowDataPacket {
  readonly is_enabled: number;
}

export async function isRuleEnabled(
  database: Database,
  workflowId: number,
  trigger: NotificationTrigger,
): Promise<boolean> {
  const [rows] = await database.pool.execute<EnabledRow[]>(
    `SELECT nr.is_enabled
       FROM workflow_notification_rule_sets wnrs
       JOIN notification_rules nr ON nr.rule_set_id = wnrs.rule_set_id
      WHERE wnrs.workflow_instance_id = ? AND nr.event_type = ?`,
    [workflowId, trigger],
  );
  return rows[0]?.is_enabled === 1;
}

async function isWhatsappEnabledFor(
  database: Database,
  workflowId: number,
  trigger: NotificationTrigger,
): Promise<boolean> {
  const [rows] = await database.pool.execute<WhatsappRuleRow[]>(
    `SELECT nr.is_whatsapp_enabled
       FROM workflow_notification_rule_sets wnrs
       JOIN notification_rules nr ON nr.rule_set_id = wnrs.rule_set_id
      WHERE wnrs.workflow_instance_id = ? AND nr.event_type = ? AND nr.is_enabled = 1`,
    [workflowId, trigger],
  );
  return rows[0]?.is_whatsapp_enabled === 1;
}

// Encola un mensaje de WhatsApp. Sin teléfono válido queda CANCELLED con el motivo: el registro
// muestra que el aviso existió y por qué no salió.
export async function enqueueWhatsappMessage(
  database: Database,
  message: {
    readonly userId: number;
    readonly notificationId: number | null;
    readonly workflowId: number | null;
    readonly trigger: NotificationTrigger;
    readonly body: string;
    readonly documentKey: string | null;
    readonly deduplicationKey: string;
    readonly availableAt: Date;
  },
): Promise<void> {
  const [users] = await database.pool.execute<PhoneRow[]>(
    'SELECT whatsapp_phone FROM users WHERE id = ?',
    [message.userId],
  );
  const phone = users[0]?.whatsapp_phone ?? null;
  const destination = phone !== null && WHATSAPP_PHONE_PATTERN.test(phone) ? phone : null;
  await database.pool.execute(
    `INSERT IGNORE INTO whatsapp_messages
       (user_id, notification_id, workflow_instance_id, event_type, body, document_key,
        destination, status, available_at, last_error, deduplication_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      message.userId,
      message.notificationId,
      message.workflowId,
      message.trigger,
      message.body,
      message.documentKey,
      destination,
      destination === null ? 'CANCELLED' : 'PENDING',
      message.availableAt,
      destination === null ? 'MISSING_PHONE' : null,
      message.deduplicationKey,
    ],
  );
}

export async function deliverNotice(
  dependencies: NoticeDependencies,
  notice: Notice,
): Promise<void> {
  const { database } = dependencies;
  const key = deduplicationKey(notice.trigger, notice.occurrence, notice.userId);
  await database.pool.execute(
    `INSERT IGNORE INTO notifications
       (user_id, event_type, title, body, workflow_instance_id, task_instance_id, deduplication_key)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      notice.userId,
      notice.trigger,
      notice.title,
      notice.body,
      notice.workflowId,
      notice.taskId,
      key,
    ],
  );
  const wantsWhatsapp =
    dependencies.enableWhatsapp === true &&
    notice.whatsappBody !== undefined &&
    notice.workflowId !== null;
  if (!dependencies.enablePush && !wantsWhatsapp) return;

  const [created] = await database.pool.execute<IdRow[]>(
    'SELECT id FROM notifications WHERE deduplication_key = ?',
    [key],
  );
  const notificationId = created[0]?.id;
  if (notificationId === undefined) return;
  if (dependencies.enablePush) {
    await enqueuePushDeliveries(database, notificationId, notice.userId);
  }
  if (
    !wantsWhatsapp ||
    !(await isWhatsappEnabledFor(database, notice.workflowId, notice.trigger))
  ) {
    return;
  }
  const availableAt = dependencies.clock.now();
  await enqueueWhatsappMessage(database, {
    userId: notice.userId,
    notificationId,
    workflowId: notice.workflowId,
    trigger: notice.trigger,
    body: notice.whatsappBody ?? notice.body,
    documentKey: null,
    deduplicationKey: deduplicationKey('whatsapp', key),
    availableAt,
  });
  if (notice.whatsappDocument) {
    await enqueueWhatsappMessage(database, {
      userId: notice.userId,
      notificationId,
      workflowId: notice.workflowId,
      trigger: notice.trigger,
      body: notice.whatsappDocument.caption,
      documentKey: notice.whatsappDocument.key,
      deduplicationKey: deduplicationKey('whatsapp-document', key),
      availableAt,
    });
  }
}

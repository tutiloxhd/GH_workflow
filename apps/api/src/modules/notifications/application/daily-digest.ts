import type { RowDataPacket } from 'mysql2/promise';
import { findHolidayDayKeys } from '../../holidays/persistence/holidays-repository.js';
import {
  businessDayKey,
  businessMinuteOfDay,
  isBusinessDay,
} from '../../workflow/domain/due-date.js';
import { deliverNotice, type NoticeDependencies } from './notice-delivery.js';

// Resumen diario de tareas pendientes (ADR 0018): solo en la app, una vez al día por persona,
// a la hora configurada en el conjunto de reglas de la plantilla activa.

const MAX_LISTED_TASKS = 5;

interface DigestSettingsRow extends RowDataPacket {
  readonly is_enabled: number;
  readonly daily_digest_minute_of_day: number | null;
  readonly is_daily_digest_business_days_only: number | null;
}

interface PendingRow extends RowDataPacket {
  readonly user_id: number;
  readonly task_count: number;
  readonly task_names: string;
}

const DEFAULT_MINUTE_OF_DAY = 540;

async function digestSettings(dependencies: NoticeDependencies) {
  const [rows] = await dependencies.database.pool.execute<DigestSettingsRow[]>(
    `SELECT nr.is_enabled, s.daily_digest_minute_of_day, s.is_daily_digest_business_days_only
       FROM workflow_templates wt
       JOIN notification_rule_sets nrs
         ON nrs.workflow_template_id = wt.id AND nrs.is_published = 1
       JOIN notification_rules nr ON nr.rule_set_id = nrs.id AND nr.event_type = 'DAILY_DIGEST'
       LEFT JOIN notification_rule_set_settings s ON s.rule_set_id = nrs.id
      WHERE wt.is_active = 1
      ORDER BY nrs.version DESC
      LIMIT 1`,
  );
  const row = rows[0];
  if (row?.is_enabled !== 1) return null;
  return {
    minuteOfDay: row.daily_digest_minute_of_day ?? DEFAULT_MINUTE_OF_DAY,
    isBusinessDaysOnly: row.is_daily_digest_business_days_only !== 0,
  };
}

export function digestBody(taskCount: number, taskNames: readonly string[]): string {
  const listed = taskNames.slice(0, MAX_LISTED_TASKS).join(', ');
  const more = taskCount > MAX_LISTED_TASKS ? ` y ${String(taskCount - MAX_LISTED_TASKS)} más` : '';
  return taskCount === 1
    ? `Tienes 1 tarea pendiente: ${listed}.`
    : `Tienes ${String(taskCount)} tareas pendientes: ${listed}${more}.`;
}

// «NOT_DUE»: todavía no es la hora. «DONE»: el día quedó resuelto (enviado, día inhábil o resumen
// desactivado). Es idempotente por persona y día: repetirla el mismo día no duplica avisos.
export type DailyDigestOutcome = 'NOT_DUE' | 'DONE';

export async function sendDailyDigests(
  dependencies: NoticeDependencies,
): Promise<DailyDigestOutcome> {
  const settings = await digestSettings(dependencies);
  if (!settings) return 'DONE';
  const now = dependencies.clock.now();
  if (businessMinuteOfDay(now) < settings.minuteOfDay) return 'NOT_DUE';
  const dayKey = businessDayKey(now);
  if (
    settings.isBusinessDaysOnly &&
    !isBusinessDay(dayKey, await findHolidayDayKeys(dependencies.database.db))
  ) {
    return 'DONE';
  }

  const [pending] = await dependencies.database.pool.execute<PendingRow[]>(
    `SELECT ti.assigned_user_id AS user_id, COUNT(*) AS task_count,
            GROUP_CONCAT(td.name ORDER BY ti.due_at IS NULL, ti.due_at, ti.id SEPARATOR '\\n') AS task_names
       FROM task_instances ti
       JOIN task_definitions td ON td.id = ti.task_definition_id
       JOIN workflow_instances wi ON wi.id = ti.workflow_instance_id AND wi.status = 'ACTIVE'
       JOIN users u ON u.id = ti.assigned_user_id AND u.status = 'ACTIVE'
      WHERE ti.status IN ('READY', 'IN_PROGRESS')
      GROUP BY ti.assigned_user_id`,
  );
  for (const row of pending) {
    await deliverNotice(dependencies, {
      userId: row.user_id,
      trigger: 'DAILY_DIGEST',
      workflowId: null,
      taskId: null,
      title: 'Resumen de tareas pendientes',
      body: digestBody(row.task_count, row.task_names.split('\n')),
      occurrence: dayKey,
    });
  }
  return 'DONE';
}

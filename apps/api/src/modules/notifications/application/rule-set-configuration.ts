import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DatabaseExecutor } from '../../../platform/database/database.js';
import { users } from '../../../platform/database/schema/identity.schema.js';
import {
  notificationAwardRecipients,
  notificationRuleSetSettings,
} from '../../../platform/database/schema/notification.schema.js';

// Configuración que acompaña a cada versión de reglas (ADR 0018): horarios del resumen diario,
// de la víspera del remate y del mensaje de garantía, y destinatarios del aviso de adjudicación.
export interface RuleSetSettings {
  readonly dailyDigestMinuteOfDay: number;
  readonly isDailyDigestBusinessDaysOnly: boolean;
  readonly auctionEveStartMinute: number;
  readonly auctionEveEndMinute: number;
  readonly guaranteeBriefingMinuteOfDay: number;
}

// Mismos valores por defecto que las columnas de notification_rule_set_settings.
export const DEFAULT_RULE_SET_SETTINGS: RuleSetSettings = {
  dailyDigestMinuteOfDay: 540,
  isDailyDigestBusinessDaysOnly: true,
  auctionEveStartMinute: 900,
  auctionEveEndMinute: 1080,
  guaranteeBriefingMinuteOfDay: 480,
};

export const MINUTES_PER_DAY = 1440;

export interface PersonRef {
  readonly id: number;
  readonly name: string;
}

export async function findRuleSetSettings(
  executor: DatabaseExecutor,
  ruleSetIds: readonly number[],
): Promise<Map<number, RuleSetSettings>> {
  if (ruleSetIds.length === 0) return new Map();
  const rows = await executor
    .select()
    .from(notificationRuleSetSettings)
    .where(inArray(notificationRuleSetSettings.ruleSetId, [...ruleSetIds]));
  return new Map(
    rows.map((row) => [
      row.ruleSetId,
      {
        dailyDigestMinuteOfDay: row.dailyDigestMinuteOfDay,
        isDailyDigestBusinessDaysOnly: row.isDailyDigestBusinessDaysOnly === 1,
        auctionEveStartMinute: row.auctionEveStartMinute,
        auctionEveEndMinute: row.auctionEveEndMinute,
        guaranteeBriefingMinuteOfDay: row.guaranteeBriefingMinuteOfDay,
      },
    ]),
  );
}

export async function findAwardRecipients(
  executor: DatabaseExecutor,
  ruleSetIds: readonly number[],
): Promise<Map<number, PersonRef[]>> {
  const byRuleSet = new Map<number, PersonRef[]>();
  if (ruleSetIds.length === 0) return byRuleSet;
  const rows = await executor
    .select({
      ruleSetId: notificationAwardRecipients.ruleSetId,
      id: users.id,
      name: users.name,
    })
    .from(notificationAwardRecipients)
    .innerJoin(users, eq(users.id, notificationAwardRecipients.userId))
    .where(inArray(notificationAwardRecipients.ruleSetId, [...ruleSetIds]))
    .orderBy(asc(users.name), asc(users.id));
  for (const row of rows) {
    const recipients = byRuleSet.get(row.ruleSetId) ?? [];
    recipients.push({ id: row.id, name: row.name });
    byRuleSet.set(row.ruleSetId, recipients);
  }
  return byRuleSet;
}

// Devuelve los ids que no corresponden a un usuario activo.
export async function findInvalidRecipientIds(
  executor: DatabaseExecutor,
  userIds: readonly number[],
): Promise<number[]> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return [];
  const rows = await executor
    .select({ id: users.id })
    .from(users)
    .where(and(inArray(users.id, unique), eq(users.status, 'ACTIVE')));
  const valid = new Set(rows.map((row) => row.id));
  return unique.filter((id) => !valid.has(id));
}

export async function insertRuleSetConfiguration(
  executor: DatabaseExecutor,
  ruleSetId: number,
  settings: RuleSetSettings,
  awardRecipientIds: readonly number[],
): Promise<void> {
  await executor.insert(notificationRuleSetSettings).values({
    ruleSetId,
    dailyDigestMinuteOfDay: settings.dailyDigestMinuteOfDay,
    isDailyDigestBusinessDaysOnly: settings.isDailyDigestBusinessDaysOnly ? 1 : 0,
    auctionEveStartMinute: settings.auctionEveStartMinute,
    auctionEveEndMinute: settings.auctionEveEndMinute,
    guaranteeBriefingMinuteOfDay: settings.guaranteeBriefingMinuteOfDay,
  });
  const recipients = [...new Set(awardRecipientIds)];
  if (recipients.length > 0) {
    await executor
      .insert(notificationAwardRecipients)
      .values(recipients.map((userId) => ({ ruleSetId, userId })));
  }
}

// Copia la configuración de una versión de reglas a la siguiente; sin origen, usa los valores
// por defecto y ningún destinatario de adjudicación.
export async function copyRuleSetConfiguration(
  executor: DatabaseExecutor,
  sourceRuleSetId: number | null,
  targetRuleSetId: number,
  overrides: {
    readonly settings?: RuleSetSettings | undefined;
    readonly awardRecipientIds?: readonly number[] | undefined;
  } = {},
): Promise<void> {
  const sourceIds = sourceRuleSetId === null ? [] : [sourceRuleSetId];
  const settings =
    overrides.settings ??
    (await findRuleSetSettings(executor, sourceIds)).get(sourceRuleSetId ?? 0) ??
    DEFAULT_RULE_SET_SETTINGS;
  const recipientIds =
    overrides.awardRecipientIds ??
    ((await findAwardRecipients(executor, sourceIds)).get(sourceRuleSetId ?? 0) ?? []).map(
      (person) => person.id,
    );
  await insertRuleSetConfiguration(executor, targetRuleSetId, settings, recipientIds);
}

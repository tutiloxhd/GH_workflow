import { and, asc, eq, inArray } from 'drizzle-orm';
import type { IdentityDependencies } from '../../identity/application/identity-dependencies.js';
import {
  notificationRules,
  notificationRuleSets,
  NOTIFICATION_TRIGGERS,
  type NotificationTrigger,
  workflowNotificationRuleSets,
} from '../../../platform/database/schema/notification.schema.js';
import { workflowTemplates } from '../../../platform/database/schema/workflow.schema.js';
import { users } from '../../../platform/database/schema/identity.schema.js';
import { rebuildNotificationsForRuleSet } from './notification-processor.js';
import {
  copyRuleSetConfiguration,
  DEFAULT_RULE_SET_SETTINGS,
  findAwardRecipients,
  findRuleSetSettings,
  type PersonRef,
  type RuleSetSettings,
} from './rule-set-configuration.js';

export interface NotificationRuleInput {
  readonly eventType: NotificationTrigger;
  readonly offsetMinutes: number;
  readonly isEnabled: boolean;
  // Ausente = conserva el valor de la versión anterior (clientes previos al canal WhatsApp).
  readonly isWhatsappEnabled?: boolean | undefined;
}

export interface NotificationRuleView extends NotificationRuleInput {
  readonly isWhatsappEnabled: boolean;
}

// Cambios de una nueva versión: settings y destinatarios ausentes se copian de la anterior.
export interface NotificationRuleSetChanges {
  readonly rules: readonly NotificationRuleInput[];
  readonly settings?: RuleSetSettings | undefined;
  readonly awardRecipientIds?: readonly number[] | undefined;
}

export interface NotificationRuleSetView {
  readonly id: number;
  readonly version: number;
  readonly createdAt: string;
  readonly createdBy: { readonly id: number; readonly name: string } | null;
  readonly workflowTemplate: {
    readonly id: number;
    readonly code: string;
    readonly name: string;
    readonly version: number;
  };
  readonly rules: readonly NotificationRuleView[];
  readonly settings: RuleSetSettings;
  readonly awardRecipients: readonly PersonRef[];
}

export async function listPublishedNotificationRuleSets(
  dependencies: IdentityDependencies,
): Promise<NotificationRuleSetView[]> {
  const sets = await dependencies.database.db
    .select({
      id: notificationRuleSets.id,
      version: notificationRuleSets.version,
      createdAt: notificationRuleSets.createdAt,
      createdById: notificationRuleSets.createdBy,
      createdByName: users.name,
      templateId: workflowTemplates.id,
      templateCode: workflowTemplates.code,
      templateName: workflowTemplates.name,
      templateVersion: workflowTemplates.version,
    })
    .from(notificationRuleSets)
    .innerJoin(workflowTemplates, eq(workflowTemplates.id, notificationRuleSets.workflowTemplateId))
    .leftJoin(users, eq(users.id, notificationRuleSets.createdBy))
    .where(eq(notificationRuleSets.isPublished, 1))
    .orderBy(asc(workflowTemplates.code), asc(workflowTemplates.version));

  const rules =
    sets.length === 0
      ? []
      : await dependencies.database.db
          .select({
            ruleSetId: notificationRules.ruleSetId,
            eventType: notificationRules.trigger,
            offsetMinutes: notificationRules.offsetMinutes,
            isEnabled: notificationRules.isEnabled,
            isWhatsappEnabled: notificationRules.isWhatsappEnabled,
          })
          .from(notificationRules)
          .where(
            inArray(
              notificationRules.ruleSetId,
              sets.map((set) => set.id),
            ),
          )
          .orderBy(asc(notificationRules.id));
  const setIds = sets.map((set) => set.id);
  const settings = await findRuleSetSettings(dependencies.database.db, setIds);
  const recipients = await findAwardRecipients(dependencies.database.db, setIds);

  return sets.map((set) => ({
    id: set.id,
    version: set.version,
    createdAt: set.createdAt.toISOString(),
    createdBy:
      set.createdById === null || set.createdByName === null
        ? null
        : { id: set.createdById, name: set.createdByName },
    workflowTemplate: {
      id: set.templateId,
      code: set.templateCode,
      name: set.templateName,
      version: set.templateVersion,
    },
    rules: rules
      .filter((rule) => rule.ruleSetId === set.id)
      .map((rule) => ({
        eventType: rule.eventType,
        offsetMinutes: rule.offsetMinutes,
        isEnabled: rule.isEnabled === 1,
        isWhatsappEnabled: rule.isWhatsappEnabled === 1,
      })),
    settings: settings.get(set.id) ?? DEFAULT_RULE_SET_SETTINGS,
    awardRecipients: recipients.get(set.id) ?? [],
  }));
}

export async function publishNotificationRuleSet(
  dependencies: IdentityDependencies,
  currentRuleSetId: number,
  actorUserId: number,
  changes: NotificationRuleSetChanges,
): Promise<NotificationRuleSetView | undefined> {
  const { rules } = changes;
  const newRuleSetId = await dependencies.database.db.transaction(async (transaction) => {
    const [current] = await transaction
      .select({
        id: notificationRuleSets.id,
        workflowTemplateId: notificationRuleSets.workflowTemplateId,
        version: notificationRuleSets.version,
      })
      .from(notificationRuleSets)
      .where(
        and(eq(notificationRuleSets.id, currentRuleSetId), eq(notificationRuleSets.isPublished, 1)),
      )
      .for('update');
    if (!current) return undefined;

    await transaction
      .update(notificationRuleSets)
      .set({ isPublished: 0 })
      .where(eq(notificationRuleSets.id, current.id));
    const [created] = await transaction
      .insert(notificationRuleSets)
      .values({
        workflowTemplateId: current.workflowTemplateId,
        version: current.version + 1,
        isPublished: 1,
        createdBy: actorUserId,
      })
      .$returningId();
    if (!created) throw new Error('No se pudo crear la versión de reglas de notificación');
    const currentRules = await transaction
      .select({
        eventType: notificationRules.trigger,
        isWhatsappEnabled: notificationRules.isWhatsappEnabled,
      })
      .from(notificationRules)
      .where(eq(notificationRules.ruleSetId, current.id));
    const currentWhatsapp = new Map(
      currentRules.map((rule) => [rule.eventType, rule.isWhatsappEnabled]),
    );
    const completeRules = rules.some((rule) => rule.eventType === 'EVIDENCE_SUBMITTED')
      ? rules
      : [
          ...rules,
          { eventType: 'EVIDENCE_SUBMITTED' as const, offsetMinutes: 0, isEnabled: false },
        ];
    await transaction.insert(notificationRules).values(
      completeRules.map((rule) => ({
        ruleSetId: created.id,
        trigger: rule.eventType,
        offsetMinutes: rule.offsetMinutes,
        isEnabled: rule.isEnabled ? 1 : 0,
        isWhatsappEnabled:
          rule.isWhatsappEnabled === undefined
            ? (currentWhatsapp.get(rule.eventType) ?? 0)
            : rule.isWhatsappEnabled
              ? 1
              : 0,
      })),
    );
    await copyRuleSetConfiguration(transaction, current.id, created.id, {
      settings: changes.settings,
      awardRecipientIds: changes.awardRecipientIds,
    });
    await transaction
      .update(workflowNotificationRuleSets)
      .set({ ruleSetId: created.id })
      .where(eq(workflowNotificationRuleSets.ruleSetId, current.id));
    return created.id;
  });

  if (newRuleSetId === undefined) return undefined;
  await rebuildNotificationsForRuleSet(dependencies, newRuleSetId);
  const sets = await listPublishedNotificationRuleSets(dependencies);
  return sets.find((set) => set.id === newRuleSetId);
}

const appRule = (eventType: NotificationTrigger, offsetMinutes = 0, isEnabled = true) => ({
  eventType,
  offsetMinutes,
  isEnabled,
  isWhatsappEnabled: false,
});
const whatsappRule = (eventType: NotificationTrigger) => ({
  eventType,
  offsetMinutes: 0,
  isEnabled: true,
  isWhatsappEnabled: true,
});

// Reglas iniciales de una plantilla sin reglas previas que copiar (seeds 0005 y 0010).
export const DEFAULT_NOTIFICATION_RULES: readonly NotificationRuleView[] = [
  appRule('TASK_ASSIGNED'),
  appRule('TASK_REMINDER', 2880),
  whatsappRule('TASK_ESCALATION'),
  appRule('TASK_OVERDUE'),
  appRule('TASK_COMPLETED'),
  appRule('EVIDENCE_SUBMITTED', 0, false),
  appRule('WORKFLOW_SUSPENDED'),
  appRule('WORKFLOW_RESUMED'),
  appRule('WORKFLOW_CANCELLED'),
  appRule('WORKFLOW_REPROGRAMMED'),
  appRule('DAILY_DIGEST'),
  whatsappRule('PARTICIPANT_ASSIGNED'),
  whatsappRule('PARTICIPANT_UNASSIGNED'),
  whatsappRule('AUCTION_EVE'),
  whatsappRule('GUARANTEE_BRIEFING'),
  whatsappRule('PARTICIPATION_DECLINED'),
  whatsappRule('AUCTION_AWARDED'),
  whatsappRule('AUCTION_NOT_AWARDED'),
  whatsappRule('TASK_SOS'),
];

// Eventos agregados después de la primera versión: un cliente anterior puede omitirlos y quedan
// desactivados en la versión publicada.
const OPTIONAL_NOTIFICATION_TRIGGERS: ReadonlySet<NotificationTrigger> = new Set([
  'EVIDENCE_SUBMITTED',
  'DAILY_DIGEST',
  'PARTICIPANT_ASSIGNED',
  'PARTICIPANT_UNASSIGNED',
  'AUCTION_EVE',
  'GUARANTEE_BRIEFING',
  'PARTICIPATION_DECLINED',
  'AUCTION_AWARDED',
  'AUCTION_NOT_AWARDED',
  'TASK_SOS',
]);

export function hasAllNotificationTriggers(rules: readonly NotificationRuleInput[]): boolean {
  const triggers = new Set(rules.map((rule) => rule.eventType));
  return (
    triggers.size === rules.length &&
    NOTIFICATION_TRIGGERS.every(
      (trigger) => triggers.has(trigger) || OPTIONAL_NOTIFICATION_TRIGGERS.has(trigger),
    )
  );
}

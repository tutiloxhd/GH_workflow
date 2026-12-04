import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { problemMessage, toApiProblem } from '../../core/api/api-problem';
import {
  EVENTS_WITHOUT_WHATSAPP,
  NOTIFICATION_EVENT_DESCRIPTIONS,
  NOTIFICATION_EVENT_LABELS,
  type NotificationEventType,
  type NotificationRule,
  type NotificationRuleSet,
  type NotificationRuleSetSettings,
} from '../../core/notifications/notification-rules.model';
import { NotificationRulesApiService } from '../../core/notifications/notification-rules-api.service';
import { formatDateTime } from '../../core/time/santiago-time';
import type { User } from '../../core/users/user.model';
import { UsersApiService } from '../../core/users/users-api.service';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const MAX_LISTED_USERS = 100;

// Grupos del Panel: el orden dentro de cada grupo es el de la lista.
const RULE_GROUPS: readonly {
  readonly title: string;
  readonly events: readonly NotificationEventType[];
}[] = [
  {
    title: 'Avisos de tareas',
    events: [
      'TASK_ASSIGNED',
      'DAILY_DIGEST',
      'TASK_REMINDER',
      'TASK_OVERDUE',
      'TASK_ESCALATION',
      'TASK_COMPLETED',
      'EVIDENCE_SUBMITTED',
    ],
  },
  {
    title: 'Mensajes del remate',
    events: [
      'PARTICIPANT_ASSIGNED',
      'PARTICIPANT_UNASSIGNED',
      'AUCTION_EVE',
      'GUARANTEE_BRIEFING',
      'PARTICIPATION_DECLINED',
      'AUCTION_AWARDED',
      'AUCTION_NOT_AWARDED',
      'TASK_SOS',
    ],
  },
  {
    title: 'Cambios del workflow',
    events: [
      'WORKFLOW_SUSPENDED',
      'WORKFLOW_RESUMED',
      'WORKFLOW_CANCELLED',
      'WORKFLOW_REPROGRAMMED',
    ],
  },
];

// 540 → «09:00»; 1440 (fin del día) → «00:00».
export function minuteToTime(value: number): string {
  const minute = value % MINUTES_PER_DAY;
  const hours = String(Math.floor(minute / MINUTES_PER_HOUR)).padStart(2, '0');
  const minutes = String(minute % MINUTES_PER_HOUR).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// «09:00» → 540; null si el texto no es una hora válida.
export function timeToMinute(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const minute = Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
  return minute < MINUTES_PER_DAY ? minute : null;
}

type MinuteSetting = Exclude<keyof NotificationRuleSetSettings, 'isDailyDigestBusinessDaysOnly'>;

@Component({
  selector: 'app-control-panel-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './control-panel-page.html',
  styleUrl: './control-panel-page.css',
})
export class ControlPanelPage {
  private readonly api = inject(NotificationRulesApiService);
  private readonly usersApi = inject(UsersApiService);
  protected readonly ruleSets = signal<readonly NotificationRuleSet[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly draftRules = signal<readonly NotificationRule[]>([]);
  protected readonly draftSettings = signal<NotificationRuleSetSettings | null>(null);
  protected readonly draftRecipientIds = signal<ReadonlySet<number>>(new Set());
  protected readonly activeUsers = signal<readonly User[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly labels = NOTIFICATION_EVENT_LABELS;
  protected readonly descriptions = NOTIFICATION_EVENT_DESCRIPTIONS;
  protected readonly formatDateTime = formatDateTime;
  protected readonly minuteToTime = minuteToTime;
  protected readonly selectedRuleSet = computed(() =>
    this.ruleSets().find((ruleSet) => ruleSet.id === this.selectedId()),
  );
  // Solo los grupos con reglas en la versión elegida (las versiones antiguas tienen menos).
  protected readonly ruleGroups = computed(() => {
    const rules = new Map(this.draftRules().map((rule) => [rule.eventType, rule]));
    return RULE_GROUPS.map((group) => ({
      title: group.title,
      rules: group.events
        .map((event) => rules.get(event))
        .filter((rule): rule is NotificationRule => rule !== undefined),
    })).filter((group) => group.rules.length > 0);
  });
  protected readonly isEveWindowValid = computed(() => {
    const settings = this.draftSettings();
    return !settings || settings.auctionEveStartMinute < settings.auctionEveEndMinute;
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const [ruleSets, users] = await Promise.all([
        this.api.list(),
        this.usersApi.list({ search: '', limit: MAX_LISTED_USERS, offset: 0 }),
      ]);
      this.ruleSets.set(ruleSets);
      this.activeUsers.set(users.users.filter((user) => user.status === 'ACTIVE'));
      // Se abre el flujo más reciente: es el que usan los workflows nuevos.
      const latest = ruleSets.at(-1);
      if (latest) this.selectRuleSet(latest.id);
    } catch (error) {
      this.errorMessage.set(problemMessage(toApiProblem(error)));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected selectRuleSet(ruleSetId: number): void {
    const ruleSet = this.ruleSets().find((candidate) => candidate.id === ruleSetId);
    if (!ruleSet) return;
    this.selectedId.set(ruleSet.id);
    this.draftRules.set(ruleSet.rules.map((rule) => ({ ...rule })));
    this.draftSettings.set({ ...ruleSet.settings });
    this.draftRecipientIds.set(new Set(ruleSet.awardRecipients.map((person) => person.id)));
    this.successMessage.set(null);
  }

  protected allowsWhatsapp(rule: NotificationRule): boolean {
    return !EVENTS_WITHOUT_WHATSAPP.has(rule.eventType);
  }

  protected setEnabled(eventType: NotificationEventType, isEnabled: boolean): void {
    this.updateRule(eventType, (rule) => ({ ...rule, isEnabled }));
  }

  protected setWhatsappEnabled(eventType: NotificationEventType, isWhatsappEnabled: boolean): void {
    this.updateRule(eventType, (rule) => ({ ...rule, isWhatsappEnabled }));
  }

  protected setMinute(setting: MinuteSetting, value: string): void {
    const minute = timeToMinute(value);
    if (minute === null) return;
    // El fin de la víspera puede ser medianoche: se guarda como 1440.
    const stored = setting === 'auctionEveEndMinute' && minute === 0 ? MINUTES_PER_DAY : minute;
    this.updateSettings((settings) => ({ ...settings, [setting]: stored }));
  }

  protected setBusinessDaysOnly(isDailyDigestBusinessDaysOnly: boolean): void {
    this.updateSettings((settings) => ({ ...settings, isDailyDigestBusinessDaysOnly }));
  }

  protected toggleRecipient(userId: number, isSelected: boolean): void {
    this.draftRecipientIds.update((current) => {
      const next = new Set(current);
      if (isSelected) next.add(userId);
      else next.delete(userId);
      return next;
    });
    this.successMessage.set(null);
  }

  protected async save(): Promise<void> {
    const current = this.selectedRuleSet();
    const settings = this.draftSettings();
    if (!current || !settings || !this.isEveWindowValid()) return;
    this.isSaving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    try {
      const published = await this.api.publish(current.id, {
        rules: this.draftRules(),
        settings,
        awardRecipientIds: [...this.draftRecipientIds()],
      });
      this.ruleSets.update((sets) =>
        sets.map((set) =>
          set.workflowTemplate.id === published.workflowTemplate.id ? published : set,
        ),
      );
      this.selectRuleSet(published.id);
      this.successMessage.set(`Cambios publicados como versión ${String(published.version)}.`);
    } catch (error) {
      this.errorMessage.set(problemMessage(toApiProblem(error)));
    } finally {
      this.isSaving.set(false);
    }
  }

  private updateRule(
    eventType: NotificationEventType,
    update: (rule: NotificationRule) => NotificationRule,
  ): void {
    this.draftRules.update((rules) =>
      rules.map((rule) => (rule.eventType === eventType ? update(rule) : rule)),
    );
    this.successMessage.set(null);
  }

  private updateSettings(
    update: (settings: NotificationRuleSetSettings) => NotificationRuleSetSettings,
  ): void {
    this.draftSettings.update((settings) => (settings ? update(settings) : settings));
    this.successMessage.set(null);
  }
}

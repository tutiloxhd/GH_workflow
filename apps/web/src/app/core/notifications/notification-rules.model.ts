export const NOTIFICATION_EVENT_TYPES = [
  'TASK_ASSIGNED',
  'TASK_REMINDER',
  'TASK_ESCALATION',
  'TASK_OVERDUE',
  'TASK_COMPLETED',
  'EVIDENCE_SUBMITTED',
  'WORKFLOW_SUSPENDED',
  'WORKFLOW_RESUMED',
  'WORKFLOW_CANCELLED',
  'WORKFLOW_REPROGRAMMED',
  'DAILY_DIGEST',
  'PARTICIPANT_ASSIGNED',
  'PARTICIPANT_UNASSIGNED',
  'AUCTION_EVE',
  'GUARANTEE_BRIEFING',
  'PARTICIPATION_DECLINED',
  'AUCTION_AWARDED',
  'AUCTION_NOT_AWARDED',
  'TASK_SOS',
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];
export interface NotificationRule {
  readonly eventType: NotificationEventType;
  readonly offsetMinutes: number;
  readonly isEnabled: boolean;
  // Además de la app, envía el aviso por WhatsApp (ADR 0017).
  readonly isWhatsappEnabled: boolean;
}
// Horarios en minutos desde la medianoche de Santiago (ADR 0018).
export interface NotificationRuleSetSettings {
  readonly dailyDigestMinuteOfDay: number;
  readonly isDailyDigestBusinessDaysOnly: boolean;
  readonly auctionEveStartMinute: number;
  readonly auctionEveEndMinute: number;
  readonly guaranteeBriefingMinuteOfDay: number;
}
export interface NotificationRuleSet {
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
  readonly rules: readonly NotificationRule[];
  readonly settings: NotificationRuleSetSettings;
  readonly awardRecipients: readonly { readonly id: number; readonly name: string }[];
}
export interface NotificationRuleSetChanges {
  readonly rules: readonly NotificationRule[];
  readonly settings: NotificationRuleSetSettings;
  readonly awardRecipientIds: readonly number[];
}

// El resumen diario es solo de la app (ADR 0018).
export const EVENTS_WITHOUT_WHATSAPP: ReadonlySet<NotificationEventType> = new Set([
  'DAILY_DIGEST',
]);

export const NOTIFICATION_EVENT_LABELS: Record<NotificationEventType, string> = {
  TASK_ASSIGNED: 'Tarea activada',
  TASK_REMINDER: 'Alerta de tarea',
  TASK_ESCALATION: 'Escalamiento a administración',
  TASK_OVERDUE: 'Tarea vencida',
  TASK_COMPLETED: 'Tarea completada',
  EVIDENCE_SUBMITTED: 'Evidencia registrada',
  WORKFLOW_SUSPENDED: 'Workflow suspendido',
  WORKFLOW_RESUMED: 'Workflow reanudado',
  WORKFLOW_CANCELLED: 'Workflow cancelado',
  WORKFLOW_REPROGRAMMED: 'Workflow reprogramado',
  DAILY_DIGEST: 'Resumen diario de tareas',
  PARTICIPANT_ASSIGNED: 'Asignación de gestor o postor',
  PARTICIPANT_UNASSIGNED: 'Ya no eres gestor o postor',
  AUCTION_EVE: 'Víspera del remate',
  GUARANTEE_BRIEFING: 'Día de garantía: se participa',
  PARTICIPATION_DECLINED: 'No se participa',
  AUCTION_AWARDED: 'Remate adjudicado',
  AUCTION_NOT_AWARDED: 'Remate no adjudicado',
  TASK_SOS: 'SOS del postor',
};
export const NOTIFICATION_EVENT_DESCRIPTIONS: Record<NotificationEventType, string> = {
  TASK_ASSIGNED: 'Avisa al titular cuando se le activa o asigna una tarea.',
  TASK_REMINDER: 'Avisa al titular en el momento de alerta configurado en la tarea.',
  TASK_ESCALATION:
    'Avisa a los administradores en el momento de escalamiento configurado en la tarea.',
  TASK_OVERDUE: 'Avisa al titular cuando vence el plazo de la tarea.',
  TASK_COMPLETED: 'Avisa al titular cuando la tarea se completa.',
  EVIDENCE_SUBMITTED:
    'Avisa al revisor legal cuando se guarda la evidencia de una tarea configurada para ello.',
  WORKFLOW_SUSPENDED: 'Avisa a todos los participantes cuando el workflow se suspende.',
  WORKFLOW_RESUMED: 'Avisa a todos los participantes cuando el workflow se reanuda.',
  WORKFLOW_CANCELLED: 'Avisa a todos los participantes cuando el workflow se cancela.',
  WORKFLOW_REPROGRAMMED: 'Avisa a todos los participantes cuando cambia la fecha del remate.',
  DAILY_DIGEST: 'Envía a cada persona la lista de sus tareas pendientes, solo en la app.',
  PARTICIPANT_ASSIGNED: 'Avisa al gestor y al postor cuando se les asigna un remate.',
  PARTICIPANT_UNASSIGNED: 'Avisa a quien deja de ser gestor o postor al reasignar.',
  AUCTION_EVE: 'Recuerda el remate el día anterior, dentro de la ventana configurada.',
  GUARANTEE_BRIEFING:
    'La mañana del día de garantía envía la hora límite al gestor y la ficha al postor.',
  PARTICIPATION_DECLINED: 'Avisa al gestor y al postor que se suspendió la participación.',
  AUCTION_AWARDED: 'Avisa a los destinatarios configurados que el remate se adjudicó.',
  AUCTION_NOT_AWARDED: 'Pide al gestor retirar el Vale Vista antes de la devolución.',
  TASK_SOS: 'Avisa a los administradores de inmediato cuando el postor informa un SOS.',
};

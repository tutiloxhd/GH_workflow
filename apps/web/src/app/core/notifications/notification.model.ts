export type NotificationTrigger =
  | 'TASK_ASSIGNED'
  | 'TASK_REMINDER'
  | 'TASK_ESCALATION'
  | 'TASK_OVERDUE'
  | 'TASK_COMPLETED'
  | 'EVIDENCE_SUBMITTED'
  | 'WORKFLOW_SUSPENDED'
  | 'WORKFLOW_RESUMED'
  | 'WORKFLOW_CANCELLED'
  | 'WORKFLOW_REPROGRAMMED'
  | 'DAILY_DIGEST'
  | 'PARTICIPANT_ASSIGNED'
  | 'PARTICIPANT_UNASSIGNED'
  | 'AUCTION_EVE'
  | 'GUARANTEE_BRIEFING'
  | 'PARTICIPATION_DECLINED'
  | 'AUCTION_AWARDED'
  | 'AUCTION_NOT_AWARDED'
  | 'TASK_SOS';

export interface UserNotification {
  readonly id: number;
  readonly trigger: NotificationTrigger;
  readonly title: string;
  readonly body: string;
  // null en el resumen diario, que no pertenece a un remate.
  readonly workflowId: number | null;
  readonly taskId: number | null;
  readonly readAt: string | null;
  readonly createdAt: string;
}

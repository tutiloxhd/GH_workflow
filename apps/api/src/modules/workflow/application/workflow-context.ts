import type { DatabaseExecutor } from '../../../platform/database/database.js';
import type { RoleCode } from '../../identity/domain/role-code.js';
import { findFirstActiveUserIdWithRole } from '../../identity/persistence/users-repository.js';
import { findHolidayDayKeys } from '../../holidays/persistence/holidays-repository.js';
import {
  CALENDAR_DAYS,
  computeDeadline,
  computeTaskSchedule,
  type BusinessDates,
  type DeadlineCalendar,
  type DeadlineRule,
  type TaskSchedule,
  type TaskScheduleRules,
} from '../domain/due-date.js';
import {
  currentHolder,
  participantTypeForRole,
  type CurrentParticipant,
} from '../domain/participants.js';
import { isTaskWorkable } from '../domain/statuses.js';
import { areAllTasksCompleted, findTasksReadyToActivate } from '../domain/task-graph.js';
import {
  findCurrentParticipants,
  findPropertyDates,
  type PropertyDates,
  findTaskRequirements,
  findTemplateDeadlineDayKind,
  findWorkflowTasks,
  insertEvents,
  lockWorkflow,
  updateTask,
  updateWorkflow,
  type NewWorkflowEvent,
  type TaskChanges,
  type TaskRecord,
  type WorkflowRecord,
} from '../persistence/workflow-repository.js';

async function loadDeadlineCalendar(
  executor: DatabaseExecutor,
  templateId: number,
): Promise<DeadlineCalendar> {
  const dayKind = await findTemplateDeadlineDayKind(executor, templateId);
  if (dayKind === 'CALENDAR') return CALENDAR_DAYS;
  return { dayKind, holidays: await findHolidayDayKeys(executor) };
}

// Estado de un workflow cargado dentro de una transacción, con la instancia bloqueada.
// Los cambios se escriben en la base y se reflejan aquí para los pasos siguientes del comando.
export class WorkflowContext {
  private taskList: TaskRecord[];
  private readonly pendingEvents: NewWorkflowEvent[] = [];

  private constructor(
    readonly executor: DatabaseExecutor,
    readonly workflow: WorkflowRecord,
    private dates: PropertyDates,
    tasks: TaskRecord[],
    private readonly requirements: ReadonlyMap<number, readonly number[]>,
    private participantList: CurrentParticipant[],
    private readonly calendar: DeadlineCalendar,
    readonly now: Date,
    readonly actorUserId: number | null,
    private readonly eventSource?: 'USER' | 'SYSTEM' | 'SYNC',
  ) {
    this.taskList = tasks;
  }

  static async load(
    executor: DatabaseExecutor,
    workflowId: number,
    now: Date,
    actorUserId: number | null,
    eventSource?: 'USER' | 'SYSTEM' | 'SYNC',
  ): Promise<WorkflowContext | undefined> {
    const workflow = await lockWorkflow(executor, workflowId);
    if (!workflow) return undefined;
    const dates = await findPropertyDates(executor, workflow.propertyId);
    if (!dates) throw new Error('El workflow apunta a una propiedad inexistente');

    return new WorkflowContext(
      executor,
      workflow,
      dates,
      await findWorkflowTasks(executor, workflowId),
      await findTaskRequirements(executor, workflow.templateId),
      await findCurrentParticipants(executor, workflowId),
      await loadDeadlineCalendar(executor, workflow.templateId),
      now,
      actorUserId,
      eventSource,
    );
  }

  get tasks(): readonly TaskRecord[] {
    return this.taskList;
  }

  get participants(): readonly CurrentParticipant[] {
    return this.participantList;
  }

  get businessDates(): BusinessDates {
    return this.dates;
  }

  // Vencimiento de una regla de plazo según el calendario de la plantilla del workflow.
  deadlineFor(rule: DeadlineRule, clockStart: Date) {
    return computeDeadline(rule, clockStart, this.dates, this.calendar);
  }

  // Alerta y escalamiento de la tarea (ADR 0018); se miden igual que su plazo.
  scheduleFor(rules: TaskScheduleRules, clockStart: Date): TaskSchedule {
    return computeTaskSchedule(rules, clockStart, this.dates);
  }

  get assignmentRegion(): string | null {
    return this.dates.assignmentRegion;
  }

  get auctionMode(): string | null {
    return this.dates.auctionMode;
  }

  findTask(taskId: number): TaskRecord | undefined {
    return this.taskList.find((task) => task.id === taskId);
  }

  record(event: Omit<NewWorkflowEvent, 'workflowId' | 'actorUserId'>): void {
    this.pendingEvents.push({
      ...event,
      workflowId: this.workflow.id,
      actorUserId: this.actorUserId,
      ...(this.eventSource ? { eventSource: this.eventSource } : {}),
    });
  }

  async changeTask(taskId: number, changes: TaskChanges): Promise<void> {
    await updateTask(this.executor, taskId, changes);
    this.taskList = this.taskList.map((task) =>
      task.id === taskId ? { ...task, ...changes } : task,
    );
  }

  async changeWorkflow(changes: Parameters<typeof updateWorkflow>[2]): Promise<void> {
    await updateWorkflow(this.executor, this.workflow.id, changes);
  }

  async reloadParticipants(): Promise<void> {
    this.participantList = await findCurrentParticipants(this.executor, this.workflow.id);
  }

  setBusinessDates(dates: Partial<BusinessDates>): void {
    this.dates = { ...this.dates, ...dates };
  }

  setAuctionAt(auctionAt: Date): void {
    this.setBusinessDates({ auctionAt });
  }

  // Responsable efectivo de una tarea del rol: titular vigente del workflow → primer usuario
  // activo con el rol → primer administrador activo.
  async resolveAssignment(
    role: RoleCode,
  ): Promise<{ assignedUserId: number | null; backupUserId: number | null }> {
    const participantType = participantTypeForRole(role);
    if (participantType) {
      const primary = currentHolder(this.participantList, participantType, 'PRIMARY');
      if (primary !== null) {
        return {
          assignedUserId: primary,
          backupUserId: currentHolder(this.participantList, participantType, 'BACKUP'),
        };
      }
    }
    const fallback =
      (await findFirstActiveUserIdWithRole(this.executor, role)) ??
      (await findFirstActiveUserIdWithRole(this.executor, 'ADMIN'));
    return { assignedUserId: fallback, backupUserId: null };
  }

  async activateReadyTasks(): Promise<void> {
    for (const task of findTasksReadyToActivate(this.taskList, this.requirements)) {
      const assignment = await this.resolveAssignment(task.responsibleRole);
      const deadline = this.deadlineFor(task, this.now);
      const schedule = this.scheduleFor(task, this.now);
      await this.changeTask(task.id, {
        status: 'READY',
        activatedAt: this.now,
        ...assignment,
        ...deadline,
        ...schedule,
      });
      this.record({
        taskId: task.id,
        eventType: 'TASK_ACTIVATED',
        details: { code: task.code, ...assignment, dueAt: deadline.dueAt?.toISOString() ?? null },
      });
    }
  }

  async completeWorkflowIfFinished(): Promise<boolean> {
    if (!areAllTasksCompleted(this.taskList)) return false;
    await this.changeWorkflow({ status: 'COMPLETED', completedAt: this.now });
    this.record({ eventType: 'WORKFLOW_COMPLETED' });
    return true;
  }

  // Recalcula el vencimiento de las tareas abiertas. Un plazo medido desde la activación vuelve
  // a correr desde `clockStart`; uno medido desde una fecha de negocio usa la fecha vigente.
  async recalculateOpenDeadlines(clockStart: Date): Promise<void> {
    for (const task of this.taskList.filter(
      (candidate) => isTaskWorkable(candidate.status) || candidate.status === 'SUSPENDED',
    )) {
      const deadline = this.deadlineFor(task, clockStart);
      const schedule = this.scheduleFor(task, clockStart);
      await this.changeTask(task.id, { ...deadline, ...schedule });
      // Un cambio de alerta o escalamiento también regenera los avisos de la tarea.
      if (
        deadline.dueAt?.getTime() !== task.dueAt?.getTime() ||
        schedule.alertAt?.getTime() !== task.alertAt?.getTime() ||
        schedule.escalationAt?.getTime() !== task.escalationAt?.getTime()
      ) {
        this.record({
          taskId: task.id,
          eventType: 'TASK_DUE_DATE_RECALCULATED',
          details: {
            code: task.code,
            previousDueAt: task.dueAt?.toISOString() ?? null,
            newDueAt: deadline.dueAt?.toISOString() ?? null,
          },
        });
      }
    }
  }

  async flushEvents(): Promise<void> {
    await insertEvents(this.executor, this.pendingEvents, this.now);
    this.pendingEvents.length = 0;
  }
}

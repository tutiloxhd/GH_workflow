import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import type { WorkflowDetail, WorkflowTask } from '../../core/workflow/workflow.model';
import { TaskDialog } from './task-dialog';

const MANAGER_ID = 7;

const collectValeVista: WorkflowTask = {
  id: 31,
  code: 'COLLECT_VALE_VISTA',
  name: 'Retirar Vale Vista',
  description: 'Retirar el Vale Vista en el banco.',
  responsibleRole: 'MANAGER',
  displayOrder: 8,
  status: 'READY',
  assignee: { id: MANAGER_ID, name: 'Gestor Sintético' },
  backup: null,
  dependsOn: ['SEND_LETTER_TO_BANK'],
  deadline: { dueReference: 'TASK_ACTIVATED_AT', dueOffsetDays: 3, dueOffsetMinutes: 0 },
  dueAt: '2026-11-15T12:00:00.000Z',
  isOverdue: false,
  alertAt: null,
  escalationAt: null,
  allowsSos: false,
  documents: [],
  activatedAt: '2026-11-12T12:00:00.000Z',
  completedAt: null,
  requiresEvidence: true,
  evidenceForm: {
    fields: [
      { name: 'bank', label: 'Banco', type: 'TEXT', isRequired: true },
      { name: 'valeVistaNumber', label: 'N° de Vale Vista', type: 'TEXT', isRequired: true },
      { name: 'amountClp', label: 'Monto (pesos)', type: 'AMOUNT_CLP', isRequired: true },
    ],
  },
  evidence: null,
  evidencePhotos: [],
};

const workflowWith = (task: WorkflowTask): WorkflowDetail => ({
  id: 5,
  status: 'ACTIVE',
  propertyId: 10,
  property: {
    title: 'Casa Sintética',
    address: null,
    commune: 'Ñuñoa',
    caseReference: null,
    tribunal: null,
    auctionBidderName: null,
    auctionPayerName: null,
    assignmentRegion: null,
    auctionMode: null,
  },
  auctionAt: '2026-12-07T13:00:00.000Z',
  deadlineDayKind: 'BUSINESS',
  participants: [],
  tasks: [task],
});

describe('TaskDialog', () => {
  let fixture: ComponentFixture<TaskDialog>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(async () => {
    // jsdom no implementa <dialog>.showModal.
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();

    TestBed.configureTestingModule({
      imports: [TaskDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);

    const loading = TestBed.inject(AuthService).loadCurrentUser();
    http.expectOne('/api/auth/me').flush({
      user: {
        id: MANAGER_ID,
        name: 'Gestor Sintético',
        email: 'gestor@example.test',
        status: 'ACTIVE',
        roles: ['MANAGER'],
        createdAt: '2026-11-12T12:00:00.000Z',
      },
    });
    await loading;

    fixture = TestBed.createComponent(TaskDialog);
    fixture.componentRef.setInput('workflowId', 5);
    fixture.componentRef.setInput('taskId', collectValeVista.id);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/workflows/5').flush({ workflow: workflowWith(collectValeVista) });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('app-evidence-form')).not.toBeNull();
    });
  });

  afterEach(() => {
    http.verify();
  });

  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.includes(text),
    );

  function fillEvidence(values: Record<string, string>): void {
    const inputs = Array.from(
      element.querySelectorAll<HTMLInputElement>('app-evidence-form input'),
    );
    Object.values(values).forEach((value, index) => {
      const input = inputs[index];
      if (!input) throw new Error('Falta un campo del formulario de evidencia');
      input.value = value;
      input.dispatchEvent(new Event('input'));
    });
  }

  it('dibuja el formulario de la API y no permite completar sin evidencia', () => {
    expect(element.querySelectorAll('app-evidence-form input')).toHaveLength(3);
    expect(button('Completar')?.disabled).toBe(true);
    expect(element.textContent).toContain('primero guarda su evidencia');
  });

  it('oculta todas las acciones cuando se abre en modo solo lectura', async () => {
    fixture.componentRef.setInput('isReadOnly', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.querySelector('app-evidence-form')).toBeNull();
    expect(button('Marcar en curso')).toBeUndefined();
    expect(button('Completar')).toBeUndefined();
  });

  it('valida en el navegador antes de enviar y manda los montos como número', async () => {
    fillEvidence({ bank: 'Banco Sintético', valeVistaNumber: '', amountClp: '12.5' });
    element.querySelector('app-evidence-form form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    http.expectNone('/api/tasks/31/evidence');
    expect(element.textContent).toContain('Este campo es obligatorio.');

    fillEvidence({ bank: 'Banco Sintético', valeVistaNumber: 'VV-1', amountClp: '4200000' });
    element.querySelector('app-evidence-form form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const request = http.expectOne('/api/tasks/31/evidence');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      formData: { bank: 'Banco Sintético', valeVistaNumber: 'VV-1', amountClp: 4200000 },
    });
    request.flush({
      workflow: workflowWith({
        ...collectValeVista,
        evidence: {
          formData: request.request.body.formData,
          updatedAt: '2026-11-12T13:00:00.000Z',
        },
      }),
    });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(button('Completar')?.disabled).toBe(false);
    });
  });

  it('completar pide confirmación antes de llamar a la API', async () => {
    fixture.componentRef.setInput('taskId', collectValeVista.id);
    // Con evidencia guardada el botón queda disponible.
    (
      fixture.componentInstance as unknown as { workflow: { set(value: WorkflowDetail): void } }
    ).workflow.set(
      workflowWith({
        ...collectValeVista,
        evidence: { formData: { bank: 'B' }, updatedAt: '2026-11-12T13:00:00.000Z' },
      }),
    );
    await fixture.whenStable();

    button('Completar')?.click();
    await fixture.whenStable();
    http.expectNone('/api/tasks/31/complete');

    button('Confirmar: completar')?.click();
    http.expectOne('/api/tasks/31/complete').flush({
      workflow: workflowWith({ ...collectValeVista, status: 'COMPLETED' }),
    });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.textContent).toContain('Tarea completada.');
    });
  });
});

describe('TaskDialog · SOS, documentos y decisiones', () => {
  const prepareParticipation: WorkflowTask = {
    ...collectValeVista,
    id: 40,
    code: 'PREPARE_PARTICIPATION_AND_ALERTS',
    name: 'Preparar participación',
    requiresEvidence: false,
    evidenceForm: null,
    allowsSos: true,
    escalationAt: '2026-12-07T12:10:00.000Z',
    documents: [
      {
        key: 'GUARANTEE_FORM',
        label: 'Formulario del Poder Judicial',
        filename: 'Formulario Poder Judicial.docx',
      },
    ],
  };
  const guaranteeReview: WorkflowTask = {
    ...collectValeVista,
    id: 41,
    code: 'GUARANTEE_REVIEW',
    name: 'Revisión de garantía',
    evidenceForm: {
      fields: [
        {
          name: 'decision',
          label: 'Decisión',
          type: 'CHOICE',
          isRequired: true,
          options: [
            { value: 'PARTICIPATE', label: 'Participa' },
            { value: 'DO_NOT_PARTICIPATE', label: 'No participa', effect: 'SUSPEND_WORKFLOW' },
          ],
        },
      ],
    },
    evidence: {
      formData: { decision: 'DO_NOT_PARTICIPATE' },
      updatedAt: '2026-11-12T13:00:00.000Z',
    },
  };

  let fixture: ComponentFixture<TaskDialog>;
  let http: HttpTestingController;
  let element: HTMLElement;

  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.includes(text),
    );

  async function open(task: WorkflowTask): Promise<void> {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      imports: [TaskDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const loading = TestBed.inject(AuthService).loadCurrentUser();
    http.expectOne('/api/auth/me').flush({
      user: {
        id: MANAGER_ID,
        name: 'Gestor Sintético',
        email: 'gestor@example.test',
        status: 'ACTIVE',
        roles: ['MANAGER'],
        createdAt: '2026-11-12T12:00:00.000Z',
      },
    });
    await loading;
    fixture = TestBed.createComponent(TaskDialog);
    fixture.componentRef.setInput('workflowId', 5);
    fixture.componentRef.setInput('taskId', task.id);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/workflows/5').flush({ workflow: workflowWith(task) });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.textContent).toContain(task.name);
    });
  }

  afterEach(() => {
    http.verify();
  });

  it('ofrece la descarga del documento y muestra el escalamiento', async () => {
    await open(prepareParticipation);
    const link = element.querySelector<HTMLAnchorElement>('a[download]');
    expect(link?.getAttribute('href')).toBe('/api/tasks/40/documents/GUARANTEE_FORM');
    expect(link?.getAttribute('download')).toBe('Formulario Poder Judicial.docx');
    expect(element.textContent).toContain('Escala a administración');
  });

  it('el titular envía un SOS con su motivo', async () => {
    await open(prepareParticipation);
    button('SOS: informar un problema')?.click();
    await fixture.whenStable();

    button('Enviar SOS')?.click();
    await fixture.whenStable();
    http.expectNone('/api/tasks/40/sos');
    expect(element.textContent).toContain('Describe el problema antes de enviar el SOS.');

    const textarea = element.querySelector<HTMLTextAreaElement>('textarea');
    if (!textarea) throw new Error('Falta el campo del motivo');
    textarea.value = 'El tribunal cambió la sala';
    textarea.dispatchEvent(new Event('input'));
    button('Enviar SOS')?.click();
    const request = http.expectOne('/api/tasks/40/sos');
    expect(request.request.body).toEqual({ reason: 'El tribunal cambió la sala' });
    request.flush({ workflow: workflowWith(prepareParticipation) });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.textContent).toContain('SOS enviado');
    });
  });

  it('sin SOS permitido no muestra el botón', async () => {
    await open({ ...prepareParticipation, allowsSos: false });
    expect(button('SOS: informar un problema')).toBeUndefined();
  });

  it('advierte que completar con «No participa» suspende el workflow', async () => {
    await open(guaranteeReview);
    expect(element.textContent).not.toContain('quedará suspendido');
    button('Completar')?.click();
    await fixture.whenStable();
    expect(element.textContent).toContain('Elegiste «No participa»');
    expect(element.textContent).toContain('quedará suspendido');
  });
});

describe('TaskDialog · Asignar gestor y postor', () => {
  const ADMIN_ID = 1;
  const assignTask: WorkflowTask = {
    ...collectValeVista,
    id: 2,
    code: 'ASSIGN_MANAGER_AND_BIDDER',
    name: 'Asignar gestor y postor',
    responsibleRole: 'ADMIN',
    displayOrder: 2,
    assignee: { id: ADMIN_ID, name: 'Admin Sintético' },
    dependsOn: [],
    requiresEvidence: false,
    evidenceForm: null,
  };

  let fixture: ComponentFixture<TaskDialog>;
  let http: HttpTestingController;
  let element: HTMLElement;

  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.includes(text),
    );

  beforeEach(async () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();

    TestBed.configureTestingModule({
      imports: [TaskDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);

    const loading = TestBed.inject(AuthService).loadCurrentUser();
    http.expectOne('/api/auth/me').flush({
      user: {
        id: ADMIN_ID,
        name: 'Admin Sintético',
        email: 'admin@example.test',
        status: 'ACTIVE',
        roles: ['ADMIN'],
        createdAt: '2026-11-12T12:00:00.000Z',
      },
    });
    await loading;

    fixture = TestBed.createComponent(TaskDialog);
    fixture.componentRef.setInput('workflowId', 5);
    fixture.componentRef.setInput('taskId', assignTask.id);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/workflows/5').flush({ workflow: workflowWith(assignTask) });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('app-participants-form')).not.toBeNull();
    });
    for (const request of http.match((candidate) => candidate.url === '/api/users')) {
      request.flush({ users: [], total: 0 });
    }
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra el formulario de participantes dentro de la tarea y bloquea completar', () => {
    expect(element.querySelector('app-evidence-form')).toBeNull();
    expect(button('Guardar participantes')).toBeDefined();
    expect(button('Completar')?.disabled).toBe(true);
    expect(element.textContent).toContain('primero asigna el gestor y el postor');
  });

  it('habilita completar cuando el workflow tiene titulares de gestor y postor', async () => {
    (
      fixture.componentInstance as unknown as { workflow: { set(value: WorkflowDetail): void } }
    ).workflow.set({
      ...workflowWith(assignTask),
      participants: [
        { participantType: 'MANAGER', assignmentType: 'PRIMARY', user: { id: 7, name: 'G' } },
        { participantType: 'BIDDER', assignmentType: 'PRIMARY', user: { id: 8, name: 'P' } },
      ],
    });
    await fixture.whenStable();

    expect(button('Completar')?.disabled).toBe(false);
    expect(element.textContent).not.toContain('primero asigna el gestor y el postor');
  });
});

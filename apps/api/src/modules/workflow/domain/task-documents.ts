// Documentos que una tarea pone a disposición para descargar y que también se adjuntan a
// mensajes de WhatsApp (ADR 0017). Por ahora se generan en blanco: su contenido real se definirá
// cuando se automatice la tarea.

export const TASK_DOCUMENT_KEYS = ['GUARANTEE_FORM'] as const;
export type TaskDocumentKey = (typeof TASK_DOCUMENT_KEYS)[number];

export interface TaskDocumentDescriptor {
  readonly key: TaskDocumentKey;
  readonly label: string;
  readonly filename: string;
}

const DESCRIPTORS: Readonly<Record<TaskDocumentKey, TaskDocumentDescriptor>> = {
  GUARANTEE_FORM: {
    key: 'GUARANTEE_FORM',
    label: 'Formulario del Poder Judicial',
    filename: 'Formulario Poder Judicial.docx',
  },
};

const DOCUMENTS_BY_TASK_CODE: Readonly<Record<string, readonly TaskDocumentKey[]>> = {
  GENERATE_VALE_VISTA_LETTER_AND_FORM: ['GUARANTEE_FORM'],
};

export const documentsOfTask = (taskCode: string): readonly TaskDocumentDescriptor[] =>
  (DOCUMENTS_BY_TASK_CODE[taskCode] ?? []).map((key) => DESCRIPTORS[key]);

export const findTaskDocument = (key: string): TaskDocumentDescriptor | null =>
  TASK_DOCUMENT_KEYS.find((candidate) => candidate === key) === undefined
    ? null
    : DESCRIPTORS[key as TaskDocumentKey];

import { createBlankDocx, DOCX_MIME_TYPE } from '../../../platform/documents/blank-docx.js';
import { findTaskDocument } from '../domain/task-documents.js';

export interface RenderedTaskDocument {
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Buffer;
}

// Por ahora todo documento de tarea es un Word en blanco (decisión del usuario, 2026-12-03).
export function renderTaskDocument(key: string): RenderedTaskDocument | null {
  const descriptor = findTaskDocument(key);
  if (!descriptor) return null;
  return { filename: descriptor.filename, mimeType: DOCX_MIME_TYPE, bytes: createBlankDocx() };
}

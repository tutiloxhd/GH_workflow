import { renderTaskDocument } from '../../workflow/application/task-documents.js';
import type { WhatsappDocument } from '../application/whatsapp-deliveries.js';

// Adjuntos de WhatsApp: los mismos documentos que se descargan desde la tarea.
export function loadWhatsappDocument(key: string): Promise<WhatsappDocument | null> {
  const document = renderTaskDocument(key);
  return Promise.resolve(
    document && { filename: document.filename, base64: document.bytes.toString('base64') },
  );
}

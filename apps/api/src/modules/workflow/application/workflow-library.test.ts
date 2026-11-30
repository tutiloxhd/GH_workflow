import { describe, expect, it, vi } from 'vitest';
import type { WorkflowDependencies } from './workflow-dependencies.js';
import { listCalendarEvents, listDocuments } from './workflow-queries.js';
import { findCalendarProperties, findDocumentPhotos } from '../persistence/workflow-repository.js';

vi.mock('../persistence/workflow-repository.js', () => ({
  findCalendarProperties: vi.fn(),
  findDocumentPhotos: vi.fn(),
}));

const dependencies = { database: { db: {} } } as WorkflowDependencies;
const from = new Date('2026-11-30T03:00:00Z');
const to = new Date('2026-12-07T03:00:00Z');

describe('calendario y evidencia', () => {
  it('incluye el pago de garantía aunque el remate esté en la semana siguiente', async () => {
    vi.mocked(findCalendarProperties).mockResolvedValue([{
      workflowId: 2, title: 'Propiedad de prueba', commune: null, status: 'ACTIVE',
      guaranteePaymentAt: from, auctionAt: to,
    }]);
    const { events } = await listCalendarEvents(dependencies, { id: 7, roles: [] }, from, to);
    expect(findCalendarProperties).toHaveBeenCalledWith(dependencies.database.db, 7, from, to);
    expect(events.map(event => event.kind)).toEqual(['guarantee']);
  });

  it('mantiene dos eventos si ambas fechas coinciden', async () => {
    vi.mocked(findCalendarProperties).mockResolvedValue([{
      workflowId: 2, title: null, commune: null, status: 'ACTIVE', auctionAt: from, guaranteePaymentAt: from,
    }]);
    const { events } = await listCalendarEvents(dependencies, { id: 1, roles: ['ADMIN'] }, from, to);
    expect(events.map(event => event.kind)).toEqual(['auction', 'guarantee']);
    expect(findCalendarProperties).toHaveBeenCalledWith(dependencies.database.db, null, from, to);
  });

  it('aplica el usuario, el filtro y la página antes de devolver los metadatos', async () => {
    const photo = { id: 2, taskId: 3, taskName: 'Inspección', title: null, workflowId: 4, createdAt: from };
    vi.mocked(findDocumentPhotos).mockResolvedValue([photo, { ...photo, id: 1 }]);
    const page = await listDocuments(dependencies, { id: 7, roles: [] }, { limit: 1, offset: 2 }, 'Inspección');
    expect(findDocumentPhotos).toHaveBeenCalledWith(dependencies.database.db, 7, 2, 2, 'Inspección');
    expect(page).toEqual({ photos: [photo], hasMore: true });
  });
});

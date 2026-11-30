import { httpResource } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateTime } from '../../core/time/santiago-time';

interface EvidencePhoto {
  id: number;
  taskId: number;
  workflowId: number;
  title: string | null;
  taskName: string;
  createdAt: string;
}

@Component({
  imports: [RouterLink],
  templateUrl: './documents-page.html',
  styles: `
    button { min-height:44px }
    .toolbar, footer { display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; padding:1rem }
    input { max-width:100%; min-height:44px; background:var(--surface); color:var(--navy); border:1px solid var(--line); border-radius:.5rem; padding:.6rem }
    article { display:grid; grid-template-columns:5rem 1fr auto; align-items:center; gap:1rem; padding:1rem; border-top:1px solid var(--line) }
    img { width:5rem; height:4rem; object-fit:cover; border-radius:.4rem } small { display:block; color:var(--muted) }
    a { display:inline-flex; align-items:center; min-height:44px; color:var(--primary) } strong { overflow-wrap:anywhere }
    @media(max-width:520px){article{grid-template-columns:4rem 1fr} img{width:4rem} article>a:last-child{grid-column:2}}
  `,
})
export class DocumentsPage {
  protected readonly limit = 24;
  protected readonly offset = signal(0);
  protected readonly search = signal('');
  protected readonly result = httpResource<{photos: EvidencePhoto[]; hasMore: boolean}>(() => ({
    url: '/api/documents', params: {limit: this.limit, offset: this.offset(), search: this.search()},
  }));
  protected readonly date = formatDateTime;
  protected filter(term: string) {
    this.offset.set(0);
    this.search.set(term.trim());
  }
  protected photoUrl(photo: EvidencePhoto) {
    return '/api/tasks/' + photo.taskId + '/evidence/photos/' + photo.id;
  }
}

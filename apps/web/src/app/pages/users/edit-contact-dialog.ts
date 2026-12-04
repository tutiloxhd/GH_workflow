import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { problemMessage, toApiProblem } from '../../core/api/api-problem';
import {
  formatWhatsappPhone,
  INVALID_WHATSAPP_PHONE_MESSAGE,
  WHATSAPP_PHONE_HINT,
  type User,
} from '../../core/users/user.model';
import { UsersApiService } from '../../core/users/users-api.service';
import { ModalDialog } from '../../shared/modal/modal-dialog';

// Número de WhatsApp de un usuario (ADR 0017): lo registra el administrador; la API lo normaliza.
@Component({
  selector: 'app-edit-contact-dialog',
  imports: [ModalDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog appModalDialog aria-labelledby="edit-contact-title" (closed)="closed.emit()">
      <form class="modal-form" (submit)="$event.preventDefault(); save()">
        <h2 id="edit-contact-title">WhatsApp de {{ user().name }}</h2>

        @if (errorMessage(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }

        <label class="field">
          Número de WhatsApp
          <input
            type="tel"
            inputmode="tel"
            autocomplete="off"
            maxlength="30"
            aria-describedby="contact-phone-hint"
            [value]="phone()"
            (input)="phone.set($any($event.target).value)"
          />
          <span id="contact-phone-hint" class="field-hint">
            {{ hint }} Déjalo vacío para que no reciba mensajes.
          </span>
        </label>

        <div class="modal-actions">
          <button type="button" class="button" (click)="modal().close()">Cancelar</button>
          <button type="submit" class="button primary" [disabled]="isSaving()">
            {{ isSaving() ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class EditContactDialog implements OnInit {
  private readonly usersApi = inject(UsersApiService);
  protected readonly modal = viewChild.required(ModalDialog);

  readonly user = input.required<User>();
  readonly saved = output<User>();
  readonly closed = output();

  protected readonly hint = WHATSAPP_PHONE_HINT;
  protected readonly phone = signal('');
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.phone.set(formatWhatsappPhone(this.user().whatsappPhone));
  }

  protected async save(): Promise<void> {
    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      const phone = this.phone().trim();
      this.saved.emit(await this.usersApi.updateContact(this.user().id, phone || null));
      this.modal().close();
    } catch (error) {
      const problem = toApiProblem(error);
      this.errorMessage.set(
        problem.code === 'VALIDATION_FAILED'
          ? INVALID_WHATSAPP_PHONE_MESSAGE
          : problemMessage(problem),
      );
    } finally {
      this.isSaving.set(false);
    }
  }
}

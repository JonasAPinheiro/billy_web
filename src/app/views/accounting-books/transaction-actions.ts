import { Component, input, output } from '@angular/core';

export type TransactionAction = 'edit' | 'reverse';

@Component({
  selector: 'app-transaction-actions',
  template: `
    <button
      type="button"
      class="btn btn-sm btn-outline-primary"
      [attr.aria-label]="'Editar lançamento ' + number()"
      title="Editar lançamento"
      (click)="requested.emit('edit')"
    >
      <i class="bi bi-pencil" aria-hidden="true"></i>
    </button>
    <button
      type="button"
      class="btn btn-sm btn-outline-danger"
      [attr.aria-label]="'Estornar lançamento ' + number()"
      title="Estornar lançamento"
      (click)="requested.emit('reverse')"
    >
      <i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.5rem;
    }
  `,
})
export class TransactionActions {
  readonly number = input.required<string>();
  readonly requested = output<TransactionAction>();
}

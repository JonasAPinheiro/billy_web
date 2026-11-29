import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { bookDate } from '../../core/accounting/transaction-format';
import { apiErrorMessage } from '../../core/models/api-response';
import { StockMovement, StockReversalResult } from '../../core/models/inventory';
import { InventoryService } from '../../core/services/inventory';
import { InventoryDialog } from './inventory-dialog';
import { movementLabels } from './inventory-format';

@Component({
  selector: 'app-stock-reversal',
  imports: [FormsModule, InventoryDialog],
  template: `
    <app-inventory-dialog title="Estornar movimentação" [busy]="saving()" (closed)="closed.emit()">
      <p>
        <strong>{{ movementLabels[movement().tipo] }}</strong> ·
        {{ movement().produto?.nome ?? 'Produto' }} · {{ dateText(movement().data) }}
      </p>
      <p class="text-body-secondary">
        O estorno recompõe o saldo do produto e estorna os lançamentos contábeis vinculados. A API
        permite estornar a última movimentação ativa do produto.
      </p>
      <form (ngSubmit)="reverse()" novalidate>
        <label for="stock-reversal-reason" class="form-label">Motivo do estorno</label>
        <textarea
          id="stock-reversal-reason"
          name="reason"
          class="form-control"
          rows="2"
          [(ngModel)]="reason"
          placeholder="Opcional"
          [disabled]="saving()"
        ></textarea>
        @if (error()) {
          <p class="text-danger small mt-3 mb-0" role="alert">{{ error() }}</p>
        }
        <div class="d-flex flex-wrap justify-content-end gap-2 mt-4">
          <button
            type="button"
            class="btn btn-outline-secondary"
            [disabled]="saving()"
            (click)="closed.emit()"
          >
            Cancelar
          </button>
          <button type="submit" class="btn btn-danger" [disabled]="saving()">
            {{ saving() ? 'Estornando...' : 'Confirmar estorno' }}
          </button>
        </div>
      </form>
    </app-inventory-dialog>
  `,
})
export class StockReversal {
  private readonly inventory = inject(InventoryService);
  private readonly destroyRef = inject(DestroyRef);
  readonly movement = input.required<StockMovement>();
  readonly closed = output<void>();
  readonly saved = output<StockReversalResult>();
  readonly saving = signal(false);
  readonly error = signal('');
  readonly movementLabels = movementLabels;
  readonly dateText = bookDate;
  reason = '';

  reverse(): void {
    if (this.saving() || this.movement().estornada) {
      return;
    }

    this.error.set('');
    this.saving.set(true);
    this.inventory
      .reverseMovement(this.movement().id, this.reason.trim() || null)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (result) => this.saved.emit(result),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível estornar a movimentação.')),
      });
  }
}

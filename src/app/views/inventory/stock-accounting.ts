import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { bookDate, money } from '../../core/accounting/transaction-format';
import { AccountingTransaction } from '../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../core/models/api-response';
import { StockMovement } from '../../core/models/inventory';
import { TransactionsService } from '../../core/services/transactions';
import { InventoryDialog } from './inventory-dialog';

@Component({
  selector: 'app-stock-accounting',
  imports: [InventoryDialog],
  templateUrl: './stock-accounting.html',
})
export class StockAccounting implements OnInit {
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly movement = input.required<StockMovement>();
  readonly initialEntries = input<AccountingTransaction[] | null>(null);
  readonly title = input('Contabilização da movimentação');
  readonly closed = output<void>();
  readonly entries = signal<AccountingTransaction[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly money = money;
  readonly dateText = bookDate;

  ngOnInit(): void {
    const entries = this.initialEntries();
    if (entries) {
      this.entries.set(entries);
    } else {
      this.load();
    }
  }

  load(): void {
    const { principalId, custoId } = this.movement().lancamentos;
    const ids = [principalId, custoId].filter((id): id is string => Boolean(id));
    if (!ids.length) {
      return;
    }

    this.loading.set(true);
    this.error.set('');
    forkJoin(ids.map((id) => this.transactions.detail(id)))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (entries) => this.entries.set(entries),
        error: (failure: unknown) =>
          this.error.set(
            apiErrorMessage(failure, 'Não foi possível consultar os lançamentos vinculados.'),
          ),
      });
  }
}

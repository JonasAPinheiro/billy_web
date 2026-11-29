import {
  Component,
  DestroyRef,
  EventEmitter,
  OnInit,
  Output,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { todayIso, transactionRestriction } from '../../../core/accounting/transaction-format';
import { AccountingTransaction } from '../../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../../core/models/api-response';
import { TransactionsService } from '../../../core/services/transactions';

@Component({
  imports: [FormsModule],
  selector: 'app-reverse-transaction-modal',
  styleUrl: './reverse-transaction-modal.scss',
  templateUrl: './reverse-transaction-modal.html',
})
export class ReverseTransactionModal implements OnInit {
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly transactionId = input.required<string>();
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<void>();

  readonly transaction = signal<AccountingTransaction | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly restriction = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  date = todayIso();
  reason = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.transactions
      .detail(this.transactionId())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (transaction) => {
          this.transaction.set(transaction);
          this.restriction.set(transactionRestriction(transaction));
          this.date = this.date < transaction.data ? transaction.data : this.date;
        },
        error: (failure: unknown) =>
          this.loadError.set(apiErrorMessage(failure, 'Não foi possível carregar o lançamento.')),
      });
  }

  close(): void {
    if (!this.saving()) {
      this.closed.emit();
    }
  }

  reverse(): void {
    const transaction = this.transaction();
    if (!transaction || this.saving() || this.restriction()) {
      return;
    }

    this.error.set('');
    if (!this.date || this.date < transaction.data) {
      this.error.set('Informe uma data de estorno igual ou posterior à data do lançamento.');
      return;
    }

    this.saving.set(true);
    this.transactions
      .reverse(transaction.id, this.date, this.reason.trim() || null)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => this.saved.emit(),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível estornar o lançamento.')),
      });
  }
}

import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  bookDate,
  currentBookPeriod,
  debitTotal,
  money,
  transactionRestriction,
} from '../../core/accounting/transaction-format';
import { TransactionsService } from '../../core/services/transactions';
import { BookQuery } from '../accounting-books/book-query';
import { TransactionAction, TransactionActions } from '../accounting-books/transaction-actions';
import { NewTransactionModal } from '../transactions/new-transaction-modal/new-transaction-modal';
import { ReverseTransactionModal } from './reverse-transaction-modal/reverse-transaction-modal';

@Component({
  imports: [FormsModule, TransactionActions, NewTransactionModal, ReverseTransactionModal],
  selector: 'app-journal-book',
  styleUrl: './journal-book.scss',
  templateUrl: './journal-book.html',
})
export class JournalBook implements OnInit {
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filters = currentBookPeriod();
  readonly query = new BookQuery(
    this.filters,
    (filters, page) => this.transactions.journal(filters, page),
    this.destroyRef,
  );
  readonly dateText = bookDate;
  readonly money = money;
  readonly debitTotal = debitTotal;
  readonly restriction = transactionRestriction;

  action: { type: TransactionAction; id: string } | null = null;
  success = '';

  ngOnInit(): void {
    this.query.load();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.query.load());
  }

  openAction(type: TransactionAction, id: string): void {
    this.success = '';
    this.action = { type, id };
  }

  finishAction(): void {
    this.success = this.action?.type === 'reverse' ? 'Lançamento estornado.' : 'Alterações salvas.';
    this.action = null;
  }
}

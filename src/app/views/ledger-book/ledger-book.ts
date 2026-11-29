import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  balanceText,
  bookDate,
  currentBookPeriod,
  money,
} from '../../core/accounting/transaction-format';
import { Account } from '../../core/models/account';
import { apiErrorMessage } from '../../core/models/api-response';
import { AccountsService } from '../../core/services/accounts';
import { TransactionsService } from '../../core/services/transactions';
import { BookQuery } from '../accounting-books/book-query';
import { TransactionAction, TransactionActions } from '../accounting-books/transaction-actions';
import { ReverseTransactionModal } from '../journal-book/reverse-transaction-modal/reverse-transaction-modal';
import { NewTransactionModal } from '../transactions/new-transaction-modal/new-transaction-modal';

@Component({
  imports: [FormsModule, TransactionActions, NewTransactionModal, ReverseTransactionModal],
  selector: 'app-ledger-book',
  styleUrl: './ledger-book.scss',
  templateUrl: './ledger-book.html',
})
export class LedgerBook implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filters = { ...currentBookPeriod(), accountId: '' };
  readonly query = new BookQuery(
    this.filters,
    (filters, page) => this.transactions.ledger(filters, page, filters.accountId),
    this.destroyRef,
  );
  readonly accounts = signal<Account[]>([]);
  readonly accountsError = signal('');
  readonly dateText = bookDate;
  readonly money = money;
  readonly balanceText = balanceText;

  action: { type: TransactionAction; id: string } | null = null;
  success = '';

  ngOnInit(): void {
    this.query.load();
    this.loadAccounts();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.query.load());
  }

  loadAccounts(): void {
    this.accountsError.set('');
    this.accountsService
      .all()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (accounts) => this.accounts.set(accounts),
        error: (failure: unknown) =>
          this.accountsError.set(
            apiErrorMessage(failure, 'Não foi possível carregar as opções do filtro de contas.'),
          ),
      });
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

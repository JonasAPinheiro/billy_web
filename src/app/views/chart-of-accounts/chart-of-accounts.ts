import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { Account, AccountDomains, AccountPage } from '../../core/models/account';
import { apiErrorMessage } from '../../core/models/api-response';
import { AccountsService } from '../../core/services/accounts';
import { AccountTable } from './account-table/account-table';
import { NewAccountModal } from './new-account-modal/new-account-modal';

@Component({
  imports: [AccountTable, NewAccountModal],
  selector: 'app-chart-of-accounts',
  styleUrl: './chart-of-accounts.scss',
  templateUrl: './chart-of-accounts.html',
})
export class ChartOfAccounts implements OnInit {
  private readonly service = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);
  private listing?: Subscription;
  private requestedPage = 1;

  readonly accounts = signal<AccountPage | null>(null);
  readonly domains = signal<AccountDomains | null>(null);
  readonly listLoading = signal(false);
  readonly listError = signal('');
  readonly domainsError = signal('');
  readonly createdAccount = signal<Account | null>(null);
  isNewAccountModalOpen = false;

  ngOnInit(): void {
    this.loadAccounts();
    this.loadDomains();
  }

  loadAccounts(page = this.requestedPage): void {
    this.listing?.unsubscribe();
    this.requestedPage = page;
    this.listLoading.set(true);
    this.listError.set('');

    this.listing = this.service
      .list(page)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.listLoading.set(false)),
      )
      .subscribe({
        next: (result) => this.accounts.set(result),
        error: (failure: unknown) =>
          this.listError.set(apiErrorMessage(failure, 'Não foi possível carregar as contas.')),
      });
  }

  loadDomains(): void {
    this.domainsError.set('');
    this.service
      .domains()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (domains) => this.domains.set(domains),
        error: (failure: unknown) =>
          this.domainsError.set(
            apiErrorMessage(failure, 'Não foi possível carregar as opções da conta.'),
          ),
      });
  }

  openNewAccountModal(): void {
    this.createdAccount.set(null);
    this.isNewAccountModalOpen = true;
  }

  closeNewAccountModal(): void {
    this.isNewAccountModalOpen = false;
  }

  onAccountCreated(account: Account): void {
    this.closeNewAccountModal();
    this.createdAccount.set(account);
    this.loadAccounts();
  }
}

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
  readonly importing = signal(false);
  readonly updatingAccount = signal(false);
  readonly editor = signal<{ account: Account | null } | null>(null);
  readonly feedback = signal<{ type: 'success' | 'error'; message: string } | null>(null);

  get actionsBlocked(): boolean {
    return this.importing() || this.updatingAccount() || !!this.editor();
  }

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

  openAccountEditor(account: Account | null = null): void {
    if (this.actionsBlocked) return;
    this.feedback.set(null);
    this.editor.set({ account });
  }

  onAccountSaved(account: Account): void {
    const action = this.editor()?.account ? 'atualizada' : 'criada';
    this.editor.set(null);
    this.feedback.set({
      type: 'success',
      message: `Conta ${account.codigo} · ${account.nome} ${action} com sucesso.`,
    });
    this.loadAccounts();
  }

  importStandardPlan(): void {
    if (this.actionsBlocked) return;
    this.feedback.set(null);
    this.importing.set(true);

    this.service
      .importStandardPlan()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.importing.set(false)),
      )
      .subscribe({
        next: ({ criadas, jaExistentes }) => {
          const created = criadas === 1 ? 'conta criada' : 'contas criadas';
          const existing = jaExistentes === 1 ? 'já cadastrada' : 'já cadastradas';
          this.feedback.set({
            type: 'success',
            message: `Importação concluída. ${criadas} ${created} e ${jaExistentes} ${existing}.`,
          });
          this.loadAccounts();
        },
        error: (failure: unknown) =>
          this.feedback.set({
            type: 'error',
            message: apiErrorMessage(failure, 'Não foi possível importar o plano padrão.'),
          }),
      });
  }

  deactivateAccount(account: Account): void {
    if (this.actionsBlocked || !account.ativa) return;
    this.updatingAccount.set(true);
    this.feedback.set(null);

    this.service
      .update(account.id, { ativa: false })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingAccount.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.feedback.set({ type: 'success', message: `Conta ${updated.codigo} desativada.` });
          this.loadAccounts();
        },
        error: (failure: unknown) =>
          this.feedback.set({
            type: 'error',
            message: apiErrorMessage(failure, 'Não foi possível desativar a conta.'),
          }),
      });
  }
}

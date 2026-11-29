import { Component, DestroyRef, EventEmitter, Output, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account, AccountDomains, AccountOption, NewAccount } from '../../../core/models/account';
import { apiErrorMessage } from '../../../core/models/api-response';
import { AccountsService } from '../../../core/services/accounts';

const subtypesByType: Record<string, string[]> = {
  ATIVO: ['CIRCULANTE', 'REALIZAVEL_LONGO_PRAZO', 'INVESTIMENTO', 'IMOBILIZADO', 'INTANGIVEL'],
  PASSIVO: ['CIRCULANTE', 'NAO_CIRCULANTE'],
};
const defaultDreGroups: Record<string, string> = {
  RECEITA: 'RECEITA_BRUTA',
  DESPESA: 'DESPESAS_OPERACIONAIS',
};

@Component({
  imports: [FormsModule],
  selector: 'app-new-account-modal',
  styleUrl: './new-account-modal.scss',
  templateUrl: './new-account-modal.html',
})
export class NewAccountModal {
  private readonly service = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly domains = input<AccountDomains | null>(null);
  readonly domainsError = input('');
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<Account>();
  @Output() reloadDomains = new EventEmitter<void>();

  accountCode = '';
  accountName = '';
  selectedAccountType = 'ATIVO';
  selectedAccountSubtype = '';
  selectedNature = '';
  selectedDreGroup = '';
  selectedSystemFunction = '';

  readonly saving = signal(false);
  readonly error = signal('');

  get requiresSubtype(): boolean {
    return this.selectedAccountType === 'ATIVO' || this.selectedAccountType === 'PASSIVO';
  }

  get requiresDreGroup(): boolean {
    return this.selectedAccountType === 'RECEITA' || this.selectedAccountType === 'DESPESA';
  }

  get availableSubtypes(): AccountOption[] {
    const codes = subtypesByType[this.selectedAccountType] ?? [];
    return this.domains()?.subtiposConta.filter(({ codigo }) => codes.includes(codigo)) ?? [];
  }

  close(): void {
    if (!this.saving()) {
      this.closed.emit();
    }
  }

  onAccountTypeChange(type: string): void {
    this.selectedAccountType = type;
    this.selectedAccountSubtype = '';
    this.selectedDreGroup = defaultDreGroups[type] ?? '';
    this.selectedNature = '';
  }

  save(form: NgForm): void {
    if (this.saving()) {
      return;
    }

    this.error.set('');
    const codigo = this.accountCode.trim();
    const nome = this.accountName.trim();

    if (!/^\d+(\.\d+)*$/.test(codigo)) {
      this.error.set('Informe um número de conta válido, como 1.0.6.');
      return;
    }

    if (form.invalid || !nome) {
      form.control.markAllAsTouched();
      this.error.set('Preencha os campos obrigatórios da conta.');
      return;
    }

    const account: NewAccount = {
      codigo,
      nome,
      tipo: this.selectedAccountType,
      subtipo: this.selectedAccountSubtype || undefined,
      natureza: this.selectedNature || undefined,
      grupoDre: this.selectedDreGroup || undefined,
      funcaoSistema: this.selectedSystemFunction || undefined,
    };

    this.saving.set(true);
    this.service
      .create(account)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (created) => this.created.emit(created),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível criar a conta.')),
      });
  }
}

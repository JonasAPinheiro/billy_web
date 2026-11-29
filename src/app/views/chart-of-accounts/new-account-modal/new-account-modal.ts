import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { finalize } from 'rxjs';
import { Account, AccountDomains, AccountOption, AccountUpdate, NewAccount } from '../../../core/models/account';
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
export class NewAccountModal implements OnInit {
  private readonly service = inject(AccountsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly account = input<Account | null>(null);
  readonly domains = input<AccountDomains | null>(null);
  readonly domainsError = input('');
  readonly closed = output<void>();
  readonly saved = output<Account>();
  readonly reloadDomains = output<void>();

  accountCode = '';
  accountName = '';
  selectedAccountType = 'ATIVO';
  selectedAccountSubtype = '';
  selectedNature = '';
  selectedDreGroup = '';
  selectedSystemFunction = '';
  accountActive = true;

  readonly saving = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    const account = this.account();
    if (!account) return;

    this.accountCode = account.codigo;
    this.accountName = account.nome;
    this.selectedAccountType = account.tipo;
    this.selectedAccountSubtype = account.subtipo ?? '';
    this.selectedNature = account.natureza;
    this.selectedDreGroup = account.grupoDre ?? '';
    this.selectedSystemFunction = account.funcaoSistema ?? '';
    this.accountActive = account.ativa;
  }

  get structureLocked(): boolean {
    return this.account()?.possuiMovimento ?? false;
  }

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
    this.selectedNature = this.account()
      ? (type === 'ATIVO' || type === 'DESPESA' ? 'DEVEDORA' : 'CREDORA')
      : '';
  }

  save(form: NgForm): void {
    if (this.saving()) {
      return;
    }

    this.error.set('');
    const codigo = this.accountCode.trim();
    const nome = this.accountName.trim();
    const original = this.account();

    if (!this.structureLocked && !/^\d+(\.\d+)*$/.test(codigo)) {
      this.error.set('Informe um número de conta válido, como 1.0.6.');
      return;
    }

    if (form.invalid || !nome) {
      form.control.markAllAsTouched();
      this.error.set('Preencha os campos obrigatórios da conta.');
      return;
    }

    const request = original
      ? this.service.update(original.id, this.changes(original, codigo, nome))
      : this.service.create(this.newAccount(codigo, nome));

    this.saving.set(true);
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (saved) => this.saved.emit(saved),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(
            failure,
            original ? 'Não foi possível atualizar a conta.' : 'Não foi possível criar a conta.',
          )),
      });
  }

  private newAccount(codigo: string, nome: string): NewAccount {
    return {
      codigo,
      nome,
      tipo: this.selectedAccountType,
      subtipo: this.selectedAccountSubtype || undefined,
      natureza: this.selectedNature || undefined,
      grupoDre: this.selectedDreGroup || undefined,
      funcaoSistema: this.selectedSystemFunction || undefined,
    };
  }

  private changes(original: Account, codigo: string, nome: string): AccountUpdate {
    const fields: AccountUpdate = { nome, ativa: this.accountActive };
    if (!original.possuiMovimento) {
      Object.assign(fields, {
        codigo,
        tipo: this.selectedAccountType,
        subtipo: this.requiresSubtype ? this.selectedAccountSubtype : null,
        natureza: this.selectedNature,
        grupoDre: this.requiresDreGroup ? this.selectedDreGroup || null : null,
        funcaoSistema: this.selectedSystemFunction || null,
      });
    }
    const keys = Object.keys(fields) as (keyof AccountUpdate)[];
    return Object.fromEntries(
      keys.filter((key) => fields[key] !== original[key]).map((key) => [key, fields[key]]),
    );
  }
}

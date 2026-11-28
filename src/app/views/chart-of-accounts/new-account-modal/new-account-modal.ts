import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

type AccountType = 'ativo' | 'passivo' | 'patrimonio-liquido' | 'receita' | 'despesa' | 'apuracao-resultado';

@Component({
  imports: [FormsModule],
  selector: 'app-new-account-modal',
  styleUrl: './new-account-modal.scss',
  templateUrl: './new-account-modal.html',
})
export class NewAccountModal {
  @Output() closed = new EventEmitter<void>();

  selectedAccountType: AccountType = 'ativo';
  selectedAccountSubtype = '';

  readonly accountTypes: { value: AccountType; label: string }[] = [
    { value: 'ativo', label: 'Ativo' },
    { value: 'passivo', label: 'Passivo' },
    { value: 'patrimonio-liquido', label: 'Patrimônio líquido' },
    { value: 'receita', label: 'Receita' },
    { value: 'despesa', label: 'Despesa' },
    { value: 'apuracao-resultado', label: 'Apuração do resultado' },
  ];

  readonly accountSubtypes: Partial<Record<AccountType, string[]>> = {
    ativo: ['Nenhum', 'Circulante', 'Realizável a longo prazo', 'Investimento', 'Imobilizado', 'Intangível'],
    passivo: ['Nenhum', 'Circulante', 'Não circulante'],
  };

  get availableSubtypes(): string[] {
    return this.accountSubtypes[this.selectedAccountType] ?? [];
  }

  close(): void {
    this.closed.emit();
  }

  onAccountTypeChange(): void {
    this.selectedAccountSubtype = '';
  }
}

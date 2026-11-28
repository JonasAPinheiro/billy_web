import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

type Account = {
  id: string;
  number: string;
  name: string;
};

@Component({
  imports: [FormsModule],
  selector: 'app-ledger-book',
  styleUrl: './ledger-book.scss',
  templateUrl: './ledger-book.html',
})
export class LedgerBook {
  selectedAccountId = 'caixa';

  readonly accounts: Account[] = [
    { id: 'caixa', number: '1.1.1', name: 'Caixa' },
    { id: 'bancos', number: '1.1.2', name: 'Bancos conta movimento' },
    { id: 'capital-social', number: '2.4.1', name: 'Capital social' },
  ];

  get selectedAccountLabel(): string {
    const account = this.accounts.find((item) => item.id === this.selectedAccountId);

    return account ? `${account.number} - ${account.name}` : 'Conta selecionada';
  }
}

import { Component, input, output } from '@angular/core';
import { Account, AccountDomains, AccountOption } from '../../../core/models/account';

@Component({
  imports: [],
  selector: 'app-account-table',
  styleUrl: './account-table.scss',
  templateUrl: './account-table.html',
})
export class AccountTable {
  readonly accounts = input.required<Account[]>();
  readonly domains = input<AccountDomains | null>(null);
  readonly loading = input(false);
  readonly actionsDisabled = input(false);
  readonly editRequested = output<Account>();
  readonly deactivationRequested = output<Account>();

  label(code: string | null, options: AccountOption[] | undefined): string {
    return options?.find((option) => option.codigo === code)?.rotulo ?? code ?? '—';
  }
}

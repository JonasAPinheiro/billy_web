import { Component } from '@angular/core';
import { NewAccountModal } from './new-account-modal/new-account-modal';

@Component({
  imports: [NewAccountModal],
  selector: 'app-chart-of-accounts',
  styleUrl: './chart-of-accounts.scss',
  templateUrl: './chart-of-accounts.html',
})
export class ChartOfAccounts {
  isNewAccountModalOpen = false;

  openNewAccountModal(): void {
    this.isNewAccountModalOpen = true;
  }

  closeNewAccountModal(): void {
    this.isNewAccountModalOpen = false;
  }

}

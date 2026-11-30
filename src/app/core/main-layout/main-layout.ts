import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Sidebar } from '../sidebar/sidebar';
import { NewTransactionModal } from '../../views/transactions/new-transaction-modal/new-transaction-modal';
import { AssistantWidget } from '../assistant/assistant-widget/assistant-widget';

@Component({
  imports: [RouterOutlet, Sidebar, NewTransactionModal, AssistantWidget],
  selector: 'app-main-layout',
  styleUrl: './main-layout.scss',
  templateUrl: './main-layout.html',
})
export class MainLayout {
  isSidebarCollapsed = false;
  isNewTransactionModalOpen = false;
  createdTransactionNumber = '';

  openNewTransactionModal(): void {
    this.createdTransactionNumber = '';
    this.isNewTransactionModalOpen = true;
  }

  closeNewTransactionModal(): void {
    this.isNewTransactionModalOpen = false;
  }

  onTransactionSaved(number: string): void {
    this.createdTransactionNumber = number;
    this.closeNewTransactionModal();
  }
}

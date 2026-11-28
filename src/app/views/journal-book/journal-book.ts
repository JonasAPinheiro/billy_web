import { Component } from '@angular/core';
import { EditTransactionModal } from './edit-transaction-modal/edit-transaction-modal';
import { ReverseTransactionModal } from './reverse-transaction-modal/reverse-transaction-modal';

@Component({
  imports: [EditTransactionModal, ReverseTransactionModal],
  selector: 'app-journal-book',
  styleUrl: './journal-book.scss',
  templateUrl: './journal-book.html',
})
export class JournalBook {
  isEditModalOpen = false;
  isReverseModalOpen = false;

  openEditModal(): void {
    this.isEditModalOpen = true;
  }

  closeEditModal(): void {
    this.isEditModalOpen = false;
  }

  openReverseModal(): void {
    this.isReverseModalOpen = true;
  }

  closeReverseModal(): void {
    this.isReverseModalOpen = false;
  }
}

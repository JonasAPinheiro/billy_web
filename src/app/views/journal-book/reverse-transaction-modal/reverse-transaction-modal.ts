import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-reverse-transaction-modal',
  styleUrl: './reverse-transaction-modal.scss',
  templateUrl: './reverse-transaction-modal.html',
})
export class ReverseTransactionModal {
  @Output() closed = new EventEmitter<void>();

  close(): void {
    this.closed.emit();
  }
}

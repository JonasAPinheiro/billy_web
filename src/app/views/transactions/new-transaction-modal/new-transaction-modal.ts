import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [FormsModule],
  selector: 'app-new-transaction-modal',
  styleUrl: './new-transaction-modal.scss',
  templateUrl: './new-transaction-modal.html',
})
export class NewTransactionModal {
  @Output() closed = new EventEmitter<void>();

  amount = 'R$0,00';

  close(): void {
    this.closed.emit();
  }

  formatAmount(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '');
    const value = Number(digits || 0) / 100;

    this.amount = `R$${value.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

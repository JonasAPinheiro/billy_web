import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [FormsModule],
  selector: 'app-edit-transaction-modal',
  styleUrl: './edit-transaction-modal.scss',
  templateUrl: './edit-transaction-modal.html',
})
export class EditTransactionModal {
  @Output() closed = new EventEmitter<void>();

  amount = 'R$10.000,00';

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

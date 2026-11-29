import {
  Component,
  DestroyRef,
  EventEmitter,
  OnInit,
  Output,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { finalize, forkJoin, of } from 'rxjs';
import {
  money,
  parseEntryAmount,
  todayIso,
  transactionRestriction,
} from '../../../core/accounting/transaction-format';
import { Account } from '../../../core/models/account';
import {
  AccountingTransaction,
  EntrySide,
  TransactionEntryInput,
} from '../../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../../core/models/api-response';
import { AccountsService } from '../../../core/services/accounts';
import { TransactionsService } from '../../../core/services/transactions';

interface EntryDraft extends TransactionEntryInput {
  key: number;
  missingAccountLabel?: string;
  originalAccountId?: string;
}

@Component({
  imports: [FormsModule],
  selector: 'app-new-transaction-modal',
  styleUrl: './new-transaction-modal.scss',
  templateUrl: './new-transaction-modal.html',
})
export class NewTransactionModal implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);
  private nextEntryKey = 0;

  readonly transactionId = input<string>();
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<AccountingTransaction>();

  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly restriction = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');

  date = todayIso();
  description = '';
  document = '';
  entries = [this.entry('DEBITO'), this.entry('CREDITO')];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const id = this.transactionId();

    forkJoin({
      accounts: this.accountsService.all(true),
      transaction: id ? this.transactions.detail(id) : of(null),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ accounts, transaction }) => {
          this.accounts.set(accounts);
          if (!transaction) {
            return;
          }

          this.restriction.set(transactionRestriction(transaction));
          this.date = transaction.data;
          this.description = transaction.historico;
          this.document = transaction.documento ?? '';
          this.entries = transaction.partidas.map((entry) => ({
            key: this.nextEntryKey++,
            tipo: entry.tipo,
            contaId: entry.contaId,
            valor: entry.valor,
            originalAccountId: entry.contaId,
            missingAccountLabel: accounts.some(({ id }) => id === entry.contaId)
              ? undefined
              : `${entry.contaCodigo} · ${entry.contaNome} (inativa)`,
          }));
        },
        error: (failure: unknown) =>
          this.loadError.set(
            apiErrorMessage(failure, 'Não foi possível carregar os dados do lançamento.'),
          ),
      });
  }

  addEntry(): void {
    this.entries = [...this.entries, this.entry('DEBITO')];
  }

  removeEntry(key: number): void {
    if (this.entries.length > 2) {
      this.entries = this.entries.filter((entry) => entry.key !== key);
    }
  }

  amountText(value: string): string {
    return value ? money(value) : '';
  }

  updateAmount(entry: EntryDraft, field: HTMLInputElement, event: Event): void {
    const caret = field.selectionStart ?? field.value.length;
    const digitsToRight = field.value.slice(caret).replace(/\D/g, '').length;
    const digits = field.value
      .replace(/^R\$\s*/, '')
      .replace(/[.,\s]/g, '')
      .replace(/^0+/, '');

    if (/^\d{0,15}$/.test(digits)) {
      const cents = digits.padStart(3, '0');
      entry.valor = digits ? `${cents.slice(0, -2)}.${cents.slice(-2)}` : '';
    }

    field.value = this.amountText(entry.valor);
    if (digitsToRight && field.value) {
      const positions = Array.from(field.value.matchAll(/\d/g), (digit) => digit.index);
      const nextDigit = Math.max(0, positions.length - digitsToRight);
      const forward = (event as InputEvent).inputType === 'deleteContentForward';
      const newCaret =
        forward || nextDigit === 0 ? positions[nextDigit] : positions[nextDigit - 1] + 1;
      field.setSelectionRange(newCaret, newCaret);
    }
  }

  pasteAmount(entry: EntryDraft, field: HTMLInputElement, event: ClipboardEvent): void {
    event.preventDefault();
    const value =
      event.clipboardData
        ?.getData('text')
        .trim()
        .replace(/^R\$\s*/, '') ?? '';
    const amount = parseEntryAmount(value);
    if (amount) {
      entry.valor = amount.decimal;
      field.value = this.amountText(entry.valor);
    }
  }

  close(): void {
    if (!this.saving()) {
      this.closed.emit();
    }
  }

  save(form: NgForm): void {
    if (this.loading() || this.saving() || this.restriction()) {
      return;
    }

    this.saveError.set('');
    const historico = this.description.trim();
    if (form.invalid || !historico) {
      form.control.markAllAsTouched();
      this.saveError.set('Preencha a data, o histórico e os campos das partidas.');
      return;
    }

    const activeAccounts = new Set(this.accounts().map(({ id }) => id));
    const totals = { DEBITO: 0n, CREDITO: 0n };
    const partidas: TransactionEntryInput[] = [];
    for (const [index, entry] of this.entries.entries()) {
      const amount = parseEntryAmount(entry.valor);
      if (!amount || !activeAccounts.has(entry.contaId)) {
        this.saveError.set(
          `Na partida ${index + 1}, informe uma conta ativa e um valor válido maior que zero.`,
        );
        return;
      }

      totals[entry.tipo] += amount.cents;
      partidas.push({ contaId: entry.contaId, tipo: entry.tipo, valor: amount.decimal });
    }

    if (totals.DEBITO === 0n || totals.DEBITO !== totals.CREDITO) {
      this.saveError.set('O total de débitos deve ser igual ao total de créditos.');
      return;
    }

    this.saving.set(true);
    this.transactions
      .save(
        {
          data: this.date,
          historico,
          documento: this.document.trim() || null,
          partidas,
        },
        this.transactionId(),
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (transaction) => this.saved.emit(transaction),
        error: (failure: unknown) =>
          this.saveError.set(apiErrorMessage(failure, 'Não foi possível salvar o lançamento.')),
      });
  }

  private entry(tipo: EntrySide): EntryDraft {
    return { key: this.nextEntryKey++, contaId: '', tipo, valor: '' };
  }
}

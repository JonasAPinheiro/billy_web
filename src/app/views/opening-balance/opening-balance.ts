import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import {
  OpeningBalance as OpeningBalanceData,
  OpeningBalanceAccount,
  OpeningBalanceEntry,
} from '../../core/models/opening-balance';
import { OpeningBalanceService } from '../../core/services/opening-balance';

type Side = 'debit' | 'credit';

interface BalanceRow {
  account: OpeningBalanceAccount;
  debit: number;
  credit: number;
}

interface BalanceGroup {
  type: string;
  label: string;
  rows: BalanceRow[];
}

const TYPE_LABELS: Record<string, string> = {
  ATIVO: 'Ativo',
  PASSIVO: 'Passivo',
  PATRIMONIO_LIQUIDO: 'Patrimônio Líquido',
  RECEITA: 'Receita',
  DESPESA: 'Despesa',
  APURACAO: 'Apuração do Resultado',
};

const OTHER_TYPE = 'OUTRAS';
const TYPE_ORDER = [...Object.keys(TYPE_LABELS), OTHER_TYPE];

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const plain = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function toCents(value: string): number {
  return Math.round(Number(value) * 100);
}

function toDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

function rowsFrom(data: OpeningBalanceData): BalanceRow[] {
  return data.contas.map((account) => {
    const cents = toCents(account.saldo.valor);
    return {
      account,
      debit: account.saldo.lado === 'DEVEDOR' ? cents : 0,
      credit: account.saldo.lado === 'CREDOR' ? cents : 0,
    };
  });
}

@Component({
  imports: [],
  selector: 'app-opening-balance',
  styleUrl: './opening-balance.scss',
  templateUrl: './opening-balance.html',
})
export class OpeningBalance implements OnInit {
  private readonly service = inject(OpeningBalanceService);
  private readonly destroyRef = inject(DestroyRef);
  private loading$?: Subscription;

  private readonly data = signal<OpeningBalanceData | null>(null);
  private readonly savedRows = signal<BalanceRow[]>([]);

  readonly rows = signal<BalanceRow[]>([]);
  readonly search = signal('');
  readonly onlyWithBalance = signal(false);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly feedback = signal('');

  readonly fiscalYear = computed(() => this.data()?.exercicio ?? null);

  readonly totalDebit = computed(() => this.rows().reduce((sum, row) => sum + row.debit, 0));
  readonly totalCredit = computed(() => this.rows().reduce((sum, row) => sum + row.credit, 0));
  readonly difference = computed(() => Math.abs(this.totalDebit() - this.totalCredit()));
  readonly isBalanced = computed(() => this.difference() === 0);
  readonly filledCount = computed(() => this.rows().filter((row) => row.debit || row.credit).length);

  readonly isDirty = computed(() => {
    const saved = this.savedRows();
    return this.rows().some(
      (row, index) => row.debit !== saved[index]?.debit || row.credit !== saved[index]?.credit,
    );
  });

  readonly canSave = computed(
    () => this.isDirty() && this.isBalanced() && !this.saving() && !this.loading(),
  );

  readonly groups = computed<BalanceGroup[]>(() => {
    const term = this.search().trim().toLowerCase();
    const onlyFilled = this.onlyWithBalance();

    const visible = this.rows().filter((row) => {
      if (onlyFilled && !row.debit && !row.credit) return false;
      if (!term) return true;
      return `${row.account.codigo} ${row.account.nome}`.toLowerCase().includes(term);
    });

    return TYPE_ORDER.map((type) => ({
      type,
      label: TYPE_LABELS[type] ?? 'Outras contas',
      rows: visible.filter((row) =>
        type === OTHER_TYPE ? !(row.account.tipo in TYPE_LABELS) : row.account.tipo === type,
      ),
    })).filter((group) => group.rows.length > 0);
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading$?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');

    this.loading$ = this.service
      .get()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => this.apply(data),
        error: (failure: unknown) =>
          this.loadError.set(
            apiErrorMessage(failure, 'Não foi possível carregar o balancete inicial.'),
          ),
      });
  }

  save(): void {
    if (!this.canSave()) return;

    const entries: OpeningBalanceEntry[] = this.rows()
      .filter((row) => row.debit || row.credit)
      .map((row) => ({
        contaId: row.account.contaId,
        valor: toDecimal(row.debit || row.credit),
        lado: row.debit ? 'DEVEDOR' : 'CREDOR',
      }));

    this.saving.set(true);
    this.saveError.set('');
    this.feedback.set('');

    this.service
      .save(entries)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.apply(data);
          this.feedback.set('Balancete inicial salvo com sucesso.');
        },
        error: (failure: unknown) =>
          this.saveError.set(
            apiErrorMessage(failure, 'Não foi possível salvar o balancete inicial.'),
          ),
      });
  }

  money(cents: number): string {
    return currency.format(cents / 100);
  }

  inputValue(cents: number): string {
    return plain.format(cents / 100);
  }

  groupTotal(group: BalanceGroup, side: Side): number {
    return group.rows.reduce((sum, row) => sum + row[side], 0);
  }

  onAmountInput(row: BalanceRow, side: Side, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 15);
    const cents = Number(digits || '0');
    input.value = this.inputValue(cents);

    const other: Side = side === 'debit' ? 'credit' : 'debit';
    this.rows.update((rows) =>
      rows.map((current) =>
        current.account.contaId === row.account.contaId
          ? { ...current, [side]: cents, [other]: cents ? 0 : current[other] }
          : current,
      ),
    );
    this.clearMessages();
  }

  selectAll(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleOnlyWithBalance(event: Event): void {
    this.onlyWithBalance.set((event.target as HTMLInputElement).checked);
  }

  discardChanges(): void {
    this.rows.set(this.savedRows());
    this.clearMessages();
  }

  clearAll(): void {
    this.rows.update((rows) => rows.map((row) => ({ ...row, debit: 0, credit: 0 })));
    this.clearMessages();
  }

  formatDate(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  private apply(data: OpeningBalanceData): void {
    const rows = rowsFrom(data);
    this.data.set(data);
    this.rows.set(rows);
    this.savedRows.set(rows);
  }

  private clearMessages(): void {
    this.feedback.set('');
    this.saveError.set('');
  }
}

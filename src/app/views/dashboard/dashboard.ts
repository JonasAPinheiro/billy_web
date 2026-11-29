import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, finalize, forkJoin, from, map, mergeMap, of, toArray } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import { BalanceSheetReport, IncomeStatementReport } from '../../core/models/financial-report';
import { FiscalYear } from '../../core/models/fiscal-year';
import { MainLayout } from '../../core/main-layout/main-layout';
import { AccountsService } from '../../core/services/accounts';
import { FinancialReportsService } from '../../core/services/financial-reports';
import { FiscalYearsService } from '../../core/services/fiscal-years';
import { TransactionsService } from '../../core/services/transactions';
import { DashboardEmptyState } from './dashboard-empty-state/dashboard-empty-state';
import { MonthlyResult, MonthlyResultsChart } from './monthly-results-chart/monthly-results-chart';

interface PeriodMonth {
  label: string;
  fullLabel: string;
  start: string;
  end: string;
  available: boolean;
}

interface MonthReport {
  index: number;
  report: IncomeStatementReport;
}

interface ExpenseItem {
  label: string;
  value: number;
  share: number;
  width: number;
}

interface CompositionItem {
  label: string;
  value: number;
  share: number;
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

/** Grupos da DRE cujas contas com valor negativo representam saída de dinheiro. */
const EXPENSE_GROUPS = [
  'CUSTOS',
  'DESPESAS_OPERACIONAIS',
  'RESULTADO_FINANCEIRO',
  'OUTRAS_RECEITAS_DESPESAS',
  'IMPOSTO_RENDA',
];

const TOP_EXPENSES = 5;
const PARALLEL_REQUESTS = 3;

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Meses do exercício, recortados nas datas de início e fim do exercício. */
function monthsOf(fiscalYear: FiscalYear, today: string): PeriodMonth[] {
  const months: PeriodMonth[] = [];
  const first = parseDate(fiscalYear.dataInicio);
  const sameYear = first.getFullYear() === parseDate(fiscalYear.dataFim).getFullYear();
  let cursor = new Date(first.getFullYear(), first.getMonth(), 1);

  while (isoDate(cursor) <= fiscalYear.dataFim) {
    const monthStart = isoDate(cursor);
    const monthEnd = isoDate(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0));
    const start = monthStart < fiscalYear.dataInicio ? fiscalYear.dataInicio : monthStart;
    const end = monthEnd > fiscalYear.dataFim ? fiscalYear.dataFim : monthEnd;
    const shortName = MONTHS[cursor.getMonth()];
    months.push({
      label: sameYear ? shortName : `${shortName}/${String(cursor.getFullYear()).slice(2)}`,
      fullLabel: `${MONTH_NAMES[cursor.getMonth()]} de ${cursor.getFullYear()}`,
      start,
      end,
      available: start <= today,
    });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }

  return months;
}

/** Exercício exibido por padrão: o aberto que contém hoje, senão o aberto mais recente, senão o mais recente. */
function defaultFiscalYear(fiscalYears: FiscalYear[], today: string): FiscalYear | null {
  const newestFirst = [...fiscalYears].sort((a, b) => b.dataInicio.localeCompare(a.dataInicio));
  return (
    newestFirst.find((fy) => fy.status === 'ABERTO' && fy.dataInicio <= today && today <= fy.dataFim) ??
    newestFirst.find((fy) => fy.status === 'ABERTO') ??
    newestFirst[0] ??
    null
  );
}

function lineValue(report: IncomeStatementReport, code: string): number {
  return Number(report.linhas.find((line) => line.codigo === code)?.valor ?? 0);
}

@Component({
  imports: [DashboardEmptyState, MonthlyResultsChart, RouterLink],
  selector: 'app-dashboard',
  styleUrl: './dashboard.scss',
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnInit {
  private readonly reports = inject(FinancialReportsService);
  private readonly fiscalYearsService = inject(FiscalYearsService);
  private readonly transactions = inject(TransactionsService);
  private readonly accounts = inject(AccountsService);
  private readonly layout = inject(MainLayout, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly today = isoDate(new Date());
  private loading$?: Subscription;

  /** Exercícios em ordem cronológica (do mais antigo para o mais recente). */
  readonly fiscalYears = signal<FiscalYear[]>([]);
  readonly selected = signal<FiscalYear | null>(null);
  readonly fiscalYearsLoaded = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  private readonly monthReports = signal<MonthReport[]>([]);
  readonly balance = signal<BalanceSheetReport | null>(null);
  readonly baseDate = signal('');
  /** Os números do exercício escolhido já chegaram pelo menos uma vez. */
  readonly loaded = signal(false);
  /** null enquanto não se sabe se o plano de contas tem contas. */
  readonly hasAccounts = signal<boolean | null>(null);
  /** O exercício tem algum lançamento além do balancete inicial. */
  readonly hasEntries = signal(false);

  readonly selectedIndex = computed(() => {
    const selected = this.selected();
    return selected ? this.fiscalYears().findIndex((fy) => fy.id === selected.id) : -1;
  });

  private readonly periodMonths = computed(() => {
    const selected = this.selected();
    return selected ? monthsOf(selected, this.today) : [];
  });

  readonly months = computed<MonthlyResult[]>(() => {
    const byIndex = new Map(this.monthReports().map((item) => [item.index, item.report]));
    return this.periodMonths().map((month, index) => {
      const report = byIndex.get(index);
      const revenue = report ? lineValue(report, 'RECEITA_LIQUIDA') : 0;
      const result = report ? Number(report.resultadoLiquido) : 0;
      return {
        label: month.label,
        fullLabel: month.fullLabel,
        revenue,
        expenses: revenue - result,
        result,
        available: !!report,
      };
    });
  });

  readonly totals = computed(() => {
    const available = this.months().filter((month) => month.available);
    const revenue = available.reduce((sum, month) => sum + month.revenue, 0);
    const expenses = available.reduce((sum, month) => sum + month.expenses, 0);
    const result = available.reduce((sum, month) => sum + month.result, 0);
    const count = available.length || 1;
    return {
      revenue,
      expenses,
      result,
      margin: revenue ? result / revenue : null,
      averageRevenue: revenue / count,
      averageExpenses: expenses / count,
      monthsCount: available.length,
    };
  });

  readonly bestMonth = computed(() => {
    const available = this.months().filter((month) => month.available && (month.revenue || month.expenses));
    if (!available.length) return null;
    return available.reduce((best, month) => (month.result > best.result ? month : best));
  });

  readonly hasMovement = computed(() => this.totals().revenue !== 0 || this.totals().expenses !== 0);

  /** Exercício sem nenhum lançamento: mostra os primeiros passos no lugar do painel. */
  readonly showEmptyState = computed(() => this.loaded() && !this.hasMovement() && !this.hasEntries());

  readonly topExpenses = computed<ExpenseItem[]>(() => {
    const byAccount = new Map<string, { label: string; value: number }>();
    for (const { report } of this.monthReports()) {
      for (const line of report.linhas) {
        if (line.tipo !== 'GRUPO' || !EXPENSE_GROUPS.includes(line.codigo)) continue;
        for (const account of line.contas ?? []) {
          const value = Number(account.valor);
          if (value >= 0) continue;
          const current = byAccount.get(account.codigo) ?? { label: account.nome, value: 0 };
          current.value += -value;
          byAccount.set(account.codigo, current);
        }
      }
    }

    const sorted = [...byAccount.values()].sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, TOP_EXPENSES);
    const rest = sorted.slice(TOP_EXPENSES).reduce((sum, item) => sum + item.value, 0);
    if (rest > 0) top.push({ label: 'Outras despesas', value: rest });

    const total = sorted.reduce((sum, item) => sum + item.value, 0) || 1;
    const max = Math.max(...top.map((item) => item.value), 1);
    return top.map((item) => ({
      ...item,
      share: item.value / total,
      width: Math.max(2, (item.value / max) * 100),
    }));
  });

  readonly equity = computed(() => {
    const balance = this.balance();
    if (!balance) return null;

    const assets = Number(balance.ativo.total);
    const liabilities = Number(balance.passivo.total);
    const netWorth = Number(balance.patrimonioLiquido.total);
    const scale = Math.max(assets, liabilities + Math.max(netWorth, 0), 1);

    const currentAssets = Number(balance.ativo.grupos.find((g) => g.codigo === 'CIRCULANTE')?.total ?? 0);
    const currentLiabilities = Number(
      balance.passivo.grupos.find((g) => g.codigo === 'CIRCULANTE')?.total ?? 0,
    );

    const composition: CompositionItem[] = balance.ativo.grupos
      .map((group) => ({ label: group.nome, value: Number(group.total) }))
      .filter((item) => item.value > 0)
      .map((item) => ({ ...item, share: assets > 0 ? item.value / assets : 0 }));

    return {
      assets,
      liabilities,
      netWorth,
      assetsWidth: (assets / scale) * 100,
      liabilitiesWidth: (Math.max(liabilities, 0) / scale) * 100,
      netWorthWidth: (Math.max(netWorth, 0) / scale) * 100,
      liquidity: currentLiabilities > 0 ? currentAssets / currentLiabilities : null,
      debtRatio: assets > 0 ? liabilities / assets : null,
      composition,
      balanced: balance.conferido,
      isEmpty: !assets && !liabilities && !netWorth,
    };
  });

  ngOnInit(): void {
    this.loadFiscalYears();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  loadFiscalYears(): void {
    this.loading.set(true);
    this.error.set('');

    this.fiscalYearsService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fiscalYears) => {
          const ordered = [...fiscalYears].sort((a, b) => a.dataInicio.localeCompare(b.dataInicio));
          this.fiscalYears.set(ordered);
          this.selected.set(defaultFiscalYear(ordered, this.today));
          this.fiscalYearsLoaded.set(true);
          this.load();
        },
        error: (failure: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(failure, 'Não foi possível carregar os exercícios.'));
        },
      });
  }

  changeFiscalYear(step: number): void {
    const next = this.fiscalYears()[this.selectedIndex() + step];
    if (!next || this.loading()) return;
    this.selected.set(next);
    this.loaded.set(false);
    this.load();
  }

  retry(): void {
    if (this.fiscalYearsLoaded()) {
      this.load();
    } else {
      this.loadFiscalYears();
    }
  }

  load(): void {
    const fiscalYear = this.selected();
    this.loading$?.unsubscribe();

    if (!fiscalYear) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set('');

    const baseDate = fiscalYear.dataFim < this.today ? fiscalYear.dataFim : this.today;
    const months = this.periodMonths()
      .map((month, index) => ({ month, index }))
      .filter(({ month }) => month.available);

    const monthly = months.length
      ? from(months).pipe(
          mergeMap(
            ({ month, index }) =>
              this.reports
                .incomeStatement({
                  dataInicio: month.start,
                  dataFim: month.end,
                  incluirEncerramento: false,
                })
                .pipe(map((report) => ({ index, report }))),
            PARALLEL_REQUESTS,
          ),
          toArray(),
        )
      : of([] as MonthReport[]);

    const balance = baseDate >= fiscalYear.dataInicio
      ? this.reports.balanceSheet({ dataBase: baseDate, incluirZerados: false })
      : of(null);

    const entries = this.transactions.hasEntries(fiscalYear.dataInicio, fiscalYear.dataFim);

    this.loading$ = forkJoin({ monthly, balance, entries })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ monthly, balance, entries }) => {
          this.monthReports.set(monthly);
          this.hasEntries.set(entries);
          this.balance.set(balance);
          this.baseDate.set(balance ? baseDate : '');
          this.loaded.set(true);
          if (this.showEmptyState()) this.checkAccounts();
        },
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível carregar os dados do painel.')),
      });
  }

  openNewTransaction(): void {
    this.layout?.openNewTransactionModal();
  }

  private checkAccounts(): void {
    this.accounts
      .list(1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.hasAccounts.set(page.accounts.length > 0),
        error: () => this.hasAccounts.set(null),
      });
  }

  money(value: number): string {
    return currency.format(value);
  }

  percentage(value: number | null): string {
    return value === null ? '—' : percent.format(value);
  }

  ratio(value: number): string {
    return decimal.format(value);
  }

  formatDate(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
}

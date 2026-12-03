import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { balanceText, bookDate, money, todayIso } from '../../core/accounting/transaction-format';
import { apiErrorMessage } from '../../core/models/api-response';
import { IncomeStatementReport } from '../../core/models/financial-report';
import { FiscalYear } from '../../core/models/fiscal-year';
import { AuthenticationSessionStorage } from '../../core/services/authentication-session-storage';
import { FiscalYearsService } from '../../core/services/fiscal-years';
import { FullReport, FullReportService } from '../../core/services/full-report';
import { movementLabels, stockQuantity } from '../inventory/inventory-format';

/** Reúne Diário, Razão, Balanço, DRE, estoque e ativo do exercício numa página pronta para salvar em PDF. */
@Component({
  imports: [FormsModule],
  selector: 'app-reports',
  styleUrl: './reports.scss',
  templateUrl: './reports.html',
})
export class Reports implements OnInit {
  private readonly fiscalYears = inject(FiscalYearsService);
  private readonly fullReport = inject(FullReportService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(AuthenticationSessionStorage).getSession();
  private loading?: Subscription;

  readonly companyName = this.session?.empresa.nome ?? '';
  readonly userName = this.session?.usuario.nome ?? '';

  readonly years = signal<FiscalYear[]>([]);
  readonly yearId = signal('');
  readonly report = signal<FullReport | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly generatedAt = signal('');

  readonly money = money;
  readonly dateText = bookDate;
  readonly balanceText = balanceText;
  readonly quantity = stockQuantity;
  readonly movementLabels = movementLabels;
  readonly resultLabels: Record<IncomeStatementReport['tipoResultado'], string> = {
    LUCRO: 'Lucro líquido do período',
    PREJUIZO: 'Prejuízo líquido do período',
    NULO: 'Resultado líquido do período',
  };

  ngOnInit(): void {
    this.loadYears();
  }

  loadYears(): void {
    this.busy.set(true);
    this.error.set('');
    this.fiscalYears
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (years) => {
          this.years.set(years);
          const today = todayIso();
          const current = years.find((year) => year.dataInicio <= today && today <= year.dataFim) ?? years[0];
          if (!current) {
            this.busy.set(false);
            this.error.set('Nenhum exercício contábil encontrado para esta empresa.');
            return;
          }
          this.yearId.set(current.id);
          this.load();
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(failure, 'Não foi possível carregar os exercícios.'));
        },
      });
  }

  onYearChange(id: string): void {
    this.yearId.set(id);
    this.load();
  }

  load(): void {
    const year = this.years().find((item) => item.id === this.yearId());
    if (!year) return;
    this.loading?.unsubscribe();
    this.busy.set(true);
    this.error.set('');
    this.loading = this.fullReport
      .load(year)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.generatedAt.set(new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }));
        },
        error: (failure: unknown) => {
          this.report.set(null);
          this.error.set(apiErrorMessage(failure, 'Não foi possível montar o relatório. Tente de novo.'));
        },
      });
  }

  /** Abre a janela de impressão do navegador; lá o aluno escolhe "Salvar como PDF". */
  print(): void {
    window.print();
  }

  percent(value: string | null): string {
    return value === null ? '—' : `${value.replace('.', ',')}%`;
  }
}

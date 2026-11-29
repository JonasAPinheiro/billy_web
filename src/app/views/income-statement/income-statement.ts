import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { bookDate, currentBookPeriod, money } from '../../core/accounting/transaction-format';
import { IncomeStatementReport } from '../../core/models/financial-report';
import { FinancialReportsService } from '../../core/services/financial-reports';
import { TransactionsService } from '../../core/services/transactions';
import { ReportQuery, reportPeriodError } from '../reports/report-query';

@Component({
  imports: [FormsModule],
  selector: 'app-income-statement',
  styleUrl: './income-statement.scss',
  templateUrl: './income-statement.html',
})
export class IncomeStatement implements OnInit {
  private readonly reports = inject(FinancialReportsService);
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filters = currentBookPeriod();
  readonly query = new ReportQuery(
    this.filters,
    (filters) => this.reports.incomeStatement(filters),
    reportPeriodError,
    this.destroyRef,
  );
  readonly dateText = bookDate;
  readonly money = money;
  readonly resultLabels: Record<IncomeStatementReport['tipoResultado'], string> = {
    LUCRO: 'Lucro líquido do período',
    PREJUIZO: 'Prejuízo líquido do período',
    NULO: 'Resultado líquido do período',
  };

  ngOnInit(): void {
    this.query.load();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.query.load());
  }

  percent(value: string | null): string {
    return value === null ? '—' : `${value.replace('.', ',')}%`;
  }
}

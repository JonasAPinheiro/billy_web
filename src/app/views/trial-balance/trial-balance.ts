import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  balanceText,
  bookDate,
  currentBookPeriod,
  money,
} from '../../core/accounting/transaction-format';
import { FinancialReportsService } from '../../core/services/financial-reports';
import { TransactionsService } from '../../core/services/transactions';
import { ReportQuery, reportPeriodError } from '../reports/report-query';

@Component({
  imports: [FormsModule],
  selector: 'app-trial-balance',
  styleUrl: './trial-balance.scss',
  templateUrl: './trial-balance.html',
})
export class TrialBalance implements OnInit {
  private readonly reports = inject(FinancialReportsService);
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filters = { ...currentBookPeriod(), incluirZeradas: false };
  readonly query = new ReportQuery(
    this.filters,
    (filters) => this.reports.trialBalance(filters),
    reportPeriodError,
    this.destroyRef,
  );
  readonly dateText = bookDate;
  readonly money = money;
  readonly balanceText = balanceText;

  ngOnInit(): void {
    this.query.load();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.query.load());
  }
}

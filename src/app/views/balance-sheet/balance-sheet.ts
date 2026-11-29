import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { bookDate, money, todayIso } from '../../core/accounting/transaction-format';
import { FinancialReportsService } from '../../core/services/financial-reports';
import { TransactionsService } from '../../core/services/transactions';
import { ReportQuery } from '../reports/report-query';

@Component({
  imports: [FormsModule, NgTemplateOutlet],
  selector: 'app-balance-sheet',
  styleUrl: './balance-sheet.scss',
  templateUrl: './balance-sheet.html',
})
export class BalanceSheet implements OnInit {
  private readonly reports = inject(FinancialReportsService);
  private readonly transactions = inject(TransactionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filters = { dataBase: todayIso(), incluirZerados: false };
  readonly query = new ReportQuery(
    this.filters,
    (filters) => this.reports.balanceSheet(filters),
    ({ dataBase }) => (dataBase ? '' : 'Informe a data-base do balanço.'),
    this.destroyRef,
  );
  readonly dateText = bookDate;
  readonly money = money;

  ngOnInit(): void {
    this.query.load();
    this.transactions.changed
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.query.load());
  }
}

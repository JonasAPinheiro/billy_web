import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { BookPeriod } from '../models/accounting-transaction';
import { ApiResponse, responseData } from '../models/api-response';
import {
  BalanceSheetFilters,
  BalanceSheetReport,
  IncomeStatementReport,
  TrialBalanceFilters,
  TrialBalanceReport,
} from '../models/financial-report';
import { AuthenticatedRequest } from './authenticated-request';

@Injectable({ providedIn: 'root' })
export class FinancialReportsService {
  private readonly http = inject(HttpClient);
  private readonly authenticated = inject(AuthenticatedRequest);
  private readonly reportsUrl = `${apiConfiguration.baseUrl}/relatorios`;

  trialBalance(filters: TrialBalanceFilters): Observable<TrialBalanceReport> {
    return this.get<TrialBalanceReport>('balancete', { ...filters });
  }

  balanceSheet(filters: BalanceSheetFilters): Observable<BalanceSheetReport> {
    return this.get<BalanceSheetReport>('balanco-patrimonial', { ...filters });
  }

  incomeStatement(filters: BookPeriod): Observable<IncomeStatementReport> {
    return this.get<IncomeStatementReport>('dre', { ...filters });
  }

  private get<T>(path: string, params: Record<string, string | boolean>): Observable<T> {
    return this.authenticated
      .send((headers) =>
        this.http.get<ApiResponse<T>>(`${this.reportsUrl}/${path}`, { headers, params }),
      )
      .pipe(map(responseData));
  }
}

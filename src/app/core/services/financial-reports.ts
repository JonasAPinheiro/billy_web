import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import { BalanceSheetReport, IncomeStatementReport } from '../models/financial-reports';
import { AuthenticatedApi } from './authenticated-api';

@Injectable({ providedIn: 'root' })
export class FinancialReportsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly reportsUrl = `${apiConfiguration.baseUrl}/relatorios`;

  incomeStatement(dataInicio: string, dataFim: string): Observable<IncomeStatementReport> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<IncomeStatementReport>>(`${this.reportsUrl}/dre`, {
          headers,
          params: { dataInicio, dataFim },
        }),
      )
      .pipe(map(responseData));
  }

  balanceSheet(dataBase: string): Observable<BalanceSheetReport> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<BalanceSheetReport>>(`${this.reportsUrl}/balanco-patrimonial`, {
          headers,
          params: { dataBase },
        }),
      )
      .pipe(map(responseData));
  }
}

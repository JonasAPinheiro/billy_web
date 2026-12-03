import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, map, tap } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import {
  AccountingTransaction,
  BookPage,
  BookPeriod,
  JournalReport,
  LedgerReport,
  TransactionInput,
} from '../models/accounting-transaction';
import { ApiResponse, responseData } from '../models/api-response';
import { AuthenticatedApi } from './authenticated-api';

@Injectable({ providedIn: 'root' })
export class TransactionsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly transactionsUrl = `${apiConfiguration.baseUrl}/lancamentos`;
  private readonly changes = new Subject<void>();
  readonly changed = this.changes.asObservable();

  /** Para operações de outros módulos que criam lançamentos (ex.: depreciação, ativos). */
  notifyChanged(): void {
    this.changes.next();
  }

  detail(id: string): Observable<AccountingTransaction> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<AccountingTransaction>>(`${this.transactionsUrl}/${id}`, {
          headers,
        }),
      )
      .pipe(map(responseData));
  }

  save(data: TransactionInput, id?: string): Observable<AccountingTransaction> {
    const request = id
      ? this.api.request((headers) =>
          this.http.put<ApiResponse<AccountingTransaction>>(`${this.transactionsUrl}/${id}`, data, {
            headers,
          }),
        )
      : this.api.request((headers) =>
          this.http.post<ApiResponse<AccountingTransaction>>(this.transactionsUrl, data, {
            headers,
          }),
        );
    return request.pipe(
      map(responseData),
      tap(() => this.changes.next()),
    );
  }

  reverse(id: string, data: string, motivo: string | null): Observable<AccountingTransaction> {
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<AccountingTransaction>>(
          `${this.transactionsUrl}/${id}/estornar`,
          { data, motivo },
          { headers },
        ),
      )
      .pipe(
        map(responseData),
        tap(() => this.changes.next()),
      );
  }

  journal(period: BookPeriod, page: number, pageSize = 20): Observable<BookPage<JournalReport>> {
    return this.book<JournalReport>('livro-diario', period, page, pageSize);
  }

  ledger(
    period: BookPeriod,
    page: number,
    accountId: string,
    pageSize = 10,
  ): Observable<BookPage<LedgerReport>> {
    return this.book<LedgerReport>('livro-razao', period, page, pageSize, accountId);
  }

  /**
   * Indica se o período tem algum lançamento além do balancete inicial
   * (que é gravado como um lançamento de origem BALANCETE_INICIAL).
   */
  hasEntries(dataInicio: string, dataFim: string): Observable<boolean> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<AccountingTransaction[]>>(this.transactionsUrl, {
          headers,
          params: { dataInicio, dataFim, page: 1, pageSize: 2 },
        }),
      )
      .pipe(
        map((response) => {
          const entries = responseData(response);
          const total = response.meta?.pagination?.totalItems ?? entries.length;
          return total > 1 || entries.some((entry) => entry.origem !== 'BALANCETE_INICIAL');
        }),
      );
  }

  private book<T>(
    book: 'livro-diario' | 'livro-razao',
    period: BookPeriod,
    page: number,
    pageSize: number,
    accountId = '',
  ): Observable<BookPage<T>> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<T>>(`${apiConfiguration.baseUrl}/relatorios/${book}`, {
          headers,
          params: { ...period, page, pageSize, ...(accountId ? { contaId: accountId } : {}) },
        }),
      )
      .pipe(
        map((response) => ({
          data: responseData(response),
          page: response.meta?.pagination?.page ?? page,
          totalPages: Math.max(1, response.meta?.pagination?.totalPages ?? 1),
        })),
      );
  }
}

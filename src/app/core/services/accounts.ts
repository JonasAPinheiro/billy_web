import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import {
  Account,
  AccountDomains,
  AccountPage,
  AccountUpdate,
  NewAccount,
  StandardPlanImportResult,
} from '../models/account';
import { ApiResponse, responseData } from '../models/api-response';
import { AuthenticatedRequest } from './authenticated-request';

@Injectable({ providedIn: 'root' })
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly authenticated = inject(AuthenticatedRequest);
  private readonly accountsUrl = `${apiConfiguration.baseUrl}/contas`;

  domains(): Observable<AccountDomains> {
    return this.http
      .get<ApiResponse<AccountDomains>>(`${apiConfiguration.baseUrl}/dominios`)
      .pipe(map(responseData));
  }

  list(page: number): Observable<AccountPage> {
    return this.listPage(page, 20);
  }

  all(activeOnly = false): Observable<Account[]> {
    return this.listPage(1, 100, activeOnly).pipe(
      expand(({ page, totalPages }) =>
        page < totalPages ? this.listPage(page + 1, 100, activeOnly) : EMPTY,
      ),
      reduce((accounts, page) => accounts.concat(page.accounts), [] as Account[]),
    );
  }

  private listPage(page: number, pageSize: number, activeOnly = false): Observable<AccountPage> {
    return this.authenticated
      .send((headers) =>
        this.http.get<ApiResponse<Account[]>>(this.accountsUrl, {
          headers,
          params: { formato: 'lista', page, pageSize, ...(activeOnly ? { ativa: 'true' } : {}) },
        }),
      )
      .pipe(
        map((response) => ({
          accounts: responseData(response),
          page: response.meta?.pagination?.page ?? page,
          totalPages: Math.max(1, response.meta?.pagination?.totalPages ?? 1),
        })),
      );
  }

  create(account: NewAccount): Observable<Account> {
    return this.authenticated
      .send((headers) =>
        this.http.post<ApiResponse<Account>>(this.accountsUrl, account, {
          headers,
        }),
      )
      .pipe(map(responseData));
  }

  importStandardPlan(): Observable<StandardPlanImportResult> {
    return this.authenticated
      .send((headers) =>
        this.http.post<ApiResponse<StandardPlanImportResult>>(
          `${this.accountsUrl}/importar-padrao`,
          null,
          { headers },
        ),
      )
      .pipe(map(responseData));
  }

  update(accountId: string, changes: AccountUpdate): Observable<Account> {
    return this.authenticated
      .send((headers) =>
        this.http.patch<ApiResponse<Account>>(`${this.accountsUrl}/${accountId}`, changes, { headers }),
      )
      .pipe(map(responseData));
  }
}

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { Account, AccountDomains, AccountPage, NewAccount } from '../models/account';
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
    return this.authenticated
      .send((headers) =>
        this.http.get<ApiResponse<Account[]>>(this.accountsUrl, {
          headers,
          params: { formato: 'lista', page, pageSize: 20 },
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
}

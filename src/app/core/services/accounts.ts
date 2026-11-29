import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, switchMap, throwError } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { Account, AccountDomains, AccountPage, NewAccount } from '../models/account';
import { ApiResponse, responseData } from '../models/api-response';
import { AuthenticationService } from './authentication';
import { AuthenticationSessionStorage } from './authentication-session-storage';

@Injectable({ providedIn: 'root' })
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly authentication = inject(AuthenticationService);
  private readonly sessions = inject(AuthenticationSessionStorage);
  private readonly router = inject(Router);
  private readonly accountsUrl = `${apiConfiguration.baseUrl}/contas`;

  domains(): Observable<AccountDomains> {
    return this.http
      .get<ApiResponse<AccountDomains>>(`${apiConfiguration.baseUrl}/dominios`)
      .pipe(map(responseData));
  }

  list(page: number): Observable<AccountPage> {
    return this.withSession((headers) =>
      this.http.get<ApiResponse<Account[]>>(this.accountsUrl, {
        headers,
        params: { formato: 'lista', page, pageSize: 20 },
      }),
    ).pipe(
      map((response) => ({
        accounts: responseData(response),
        page: response.meta?.pagination?.page ?? page,
        totalPages: Math.max(1, response.meta?.pagination?.totalPages ?? 1),
      })),
    );
  }

  create(account: NewAccount): Observable<Account> {
    return this.withSession((headers) =>
      this.http.post<ApiResponse<Account>>(this.accountsUrl, account, {
        headers,
      }),
    ).pipe(map(responseData));
  }

  private withSession<T>(
    send: (headers: { Authorization: string }) => Observable<T>,
  ): Observable<T> {
    const session = this.sessions.getSession();
    if (!session) {
      return this.requireLogin();
    }

    return send({ Authorization: `Bearer ${session.accessToken}` }).pipe(
      catchError((failure: unknown) => {
        if (!(failure instanceof HttpErrorResponse) || failure.status !== 401) {
          return throwError(() => failure);
        }

        return this.authentication.recoverAccessToken(session, failure).pipe(
          switchMap((token) => {
            if (token) {
              return send({ Authorization: `Bearer ${token}` });
            }

            return this.sessions.getSession() ? throwError(() => failure) : this.requireLogin();
          }),
        );
      }),
    );
  }

  private requireLogin(): Observable<never> {
    void this.router.navigateByUrl('/login', { replaceUrl: true });
    return throwError(() => ({
      code: 'NAO_AUTENTICADO',
      message: 'Sessão expirada. Entre novamente.',
    }));
  }
}

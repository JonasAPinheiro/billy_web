import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { AuthenticationService } from './authentication';
import { AuthenticationSessionStorage } from './authentication-session-storage';

export type AuthorizationHeaders = { Authorization: string };


@Injectable({ providedIn: 'root' })
export class AuthenticatedRequest {
  private readonly authentication = inject(AuthenticationService);
  private readonly sessions = inject(AuthenticationSessionStorage);
  private readonly router = inject(Router);

  send<T>(request: (headers: AuthorizationHeaders) => Observable<T>): Observable<T> {
    const session = this.sessions.getSession();
    if (!session) {
      return this.requireLogin();
    }

    return request({ Authorization: `Bearer ${session.accessToken}` }).pipe(
      catchError((failure: unknown) => {
        if (!(failure instanceof HttpErrorResponse) || failure.status !== 401) {
          return throwError(() => failure);
        }

        return this.authentication.recoverAccessToken(session, failure).pipe(
          switchMap((token) => {
            if (token) {
              return request({ Authorization: `Bearer ${token}` });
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

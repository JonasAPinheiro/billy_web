import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Observable,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { AuthenticatedSession, AuthenticationTokens } from '../models/authenticated-session';
import { ApiResponse, apiError, apiErrorMessage, responseData } from '../models/api-response';
import { LoginCredentials } from '../models/login-credentials';
import { RegistrationCredentials } from '../models/registration-credentials';
import { AuthenticationSessionStorage } from './authentication-session-storage';

type Profile = Pick<AuthenticatedSession, 'usuario' | 'empresa'>;

@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(AuthenticationSessionStorage);
  private readonly authUrl = `${apiConfiguration.baseUrl}/auth`;
  private pendingRefresh?: { token: string; result: Observable<AuthenticationTokens> };

  authenticate(credentials: LoginCredentials): Observable<AuthenticatedSession> {
    return this.startSession('login', credentials, 'Não foi possível entrar. Tente novamente.');
  }

  register(credentials: RegistrationCredentials): Observable<AuthenticatedSession> {
    return this.startSession(
      'cadastro',
      credentials,
      'Não foi possível criar a conta. Tente novamente.',
    );
  }

  checkSession(): Observable<boolean> {
    const session = this.sessions.getSession();
    if (!session) {
      return of(false);
    }

    return this.http
      .get<ApiResponse<Profile>>(`${this.authUrl}/me`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      })
      .pipe(
        map(responseData),
        switchMap((profile) => this.confirmSession(session, { ...session, ...profile })),
        catchError((failure: unknown) => {
          if (!this.isCurrentSession(session)) {
            return this.checkSession();
          }

          if (apiError(failure)?.code !== 'TOKEN_EXPIRADO') {
            return this.rejectSession(session, failure);
          }

          return this.renewSession(session);
        }),
      );
  }

  recoverAccessToken(
    previous: AuthenticatedSession,
    failure: HttpErrorResponse,
  ): Observable<string | null> {
    const current = this.sessions.getSession();
    if (!belongsToUser(current, previous)) {
      return of(null);
    }

    if (current.accessToken !== previous.accessToken) {
      return of(current.accessToken);
    }

    if (apiError(failure)?.code !== 'TOKEN_EXPIRADO') {
      this.sessions.clear();
      return of(null);
    }

    return this.renewSession(current).pipe(
      map((renewed) => {
        const session = this.sessions.getSession();
        return renewed && belongsToUser(session, previous) ? session.accessToken : null;
      }),
    );
  }

  logout(): void {
    const session = this.sessions.getSession();
    this.sessions.clear();

    if (!session) {
      return;
    }

    const pendingRefresh =
      this.pendingRefresh?.token === session.refreshToken ? this.pendingRefresh.result : undefined;
    const revoke = pendingRefresh
      ? pendingRefresh.pipe(switchMap((tokens) => this.revokeTokens(tokens)))
      : this.revokeTokens(session).pipe(
          catchError((failure: unknown) => {
            if (apiError(failure)?.code !== 'TOKEN_EXPIRADO') {
              return throwError(() => failure);
            }

            return this.refreshTokens(session.refreshToken).pipe(
              switchMap((tokens) => this.revokeTokens(tokens)),
            );
          }),
        );

    revoke.subscribe({ error: () => undefined });
  }

  private startSession(
    endpoint: 'login' | 'cadastro',
    credentials: LoginCredentials | RegistrationCredentials,
    fallback: string,
  ): Observable<AuthenticatedSession> {
    return this.http
      .post<ApiResponse<AuthenticatedSession>>(`${this.authUrl}/${endpoint}`, credentials)
      .pipe(
        map(responseData),
        tap((session) => this.sessions.save(session)),
        catchError((failure: unknown) => {
          return throwError(() => new Error(apiErrorMessage(failure, fallback)));
        }),
      );
  }

  private renewSession(session: AuthenticatedSession): Observable<boolean> {
    return this.refreshTokens(session.refreshToken).pipe(
      switchMap((tokens) => this.confirmSession(session, { ...session, ...tokens })),
      catchError((failure: unknown) => this.rejectSession(session, failure)),
    );
  }

  private refreshTokens(token: string): Observable<AuthenticationTokens> {
    if (this.pendingRefresh?.token === token) {
      return this.pendingRefresh.result;
    }

    const result = this.http
      .post<ApiResponse<AuthenticationTokens>>(`${this.authUrl}/refresh`, {
        refreshToken: token,
      })
      .pipe(
        map(responseData),
        finalize(() => {
          if (this.pendingRefresh?.token === token) {
            this.pendingRefresh = undefined;
          }
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.pendingRefresh = { token, result };
    return result;
  }

  private revokeTokens(tokens: AuthenticationTokens): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(
      `${this.authUrl}/logout`,
      { refreshToken: tokens.refreshToken },
      { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
    );
  }

  private confirmSession(
    previous: AuthenticatedSession,
    current: AuthenticatedSession,
  ): Observable<boolean> {
    if (!this.isCurrentSession(previous)) {
      return this.checkSession();
    }

    this.sessions.save(current);
    return of(true);
  }

  private rejectSession(session: AuthenticatedSession, failure: unknown): Observable<boolean> {
    if (!this.isCurrentSession(session)) {
      return this.checkSession();
    }

    if (failure instanceof HttpErrorResponse && failure.status === 401) {
      this.sessions.clear();
    }

    return of(false);
  }

  private isCurrentSession(session: AuthenticatedSession): boolean {
    return this.sessions.getSession()?.refreshToken === session.refreshToken;
  }
}

function belongsToUser(
  current: AuthenticatedSession | null,
  previous: AuthenticatedSession,
): current is AuthenticatedSession {
  return (
    current !== null &&
    current.usuario?.id === previous.usuario?.id &&
    current.empresa?.id === previous.empresa?.id
  );
}

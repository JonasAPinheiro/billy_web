import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap, tap } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import { AuthenticatedCompany } from '../models/authenticated-company';
import { AuthenticatedSession } from '../models/authenticated-session';
import { AuthenticatedUser } from '../models/authenticated-user';
import { AuthenticatedApi } from './authenticated-api';
import { AuthenticationService } from './authentication';
import { AuthenticationSessionStorage } from './authentication-session-storage';

export interface Profile {
  usuario: AuthenticatedUser;
  empresa: AuthenticatedCompany;
}

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly authentication = inject(AuthenticationService);
  private readonly sessions = inject(AuthenticationSessionStorage);
  private readonly baseUrl = apiConfiguration.baseUrl;

  /** Dados atuais do usuário e da empresa (GET /auth/me). */
  load(): Observable<Profile> {
    return this.api
      .request((headers) => this.http.get<ApiResponse<Profile>>(`${this.baseUrl}/auth/me`, { headers }))
      .pipe(
        map(responseData),
        tap((profile) => this.updateSession(profile)),
      );
  }

  /** Renomeia a empresa (PATCH /empresa). */
  renameCompany(nome: string): Observable<AuthenticatedCompany> {
    return this.api
      .request((headers) =>
        this.http.patch<ApiResponse<AuthenticatedCompany>>(`${this.baseUrl}/empresa`, { nome }, { headers }),
      )
      .pipe(
        map(responseData),
        tap((empresa) => this.updateSession({ empresa })),
      );
  }

  /**
   * Troca a senha (PATCH /auth/senha). A API encerra todas as sessões do usuário,
   * então entramos de novo com a nova senha para manter esta sessão ativa.
   */
  changePassword(senhaAtual: string, novaSenha: string): Observable<AuthenticatedSession> {
    const email = this.sessions.getSession()?.usuario.email ?? '';
    return this.api
      .request((headers) =>
        this.http.patch<ApiResponse<null>>(`${this.baseUrl}/auth/senha`, { senhaAtual, novaSenha }, { headers }),
      )
      .pipe(switchMap(() => this.authentication.authenticate({ email, senha: novaSenha })));
  }

  private updateSession(changes: Partial<Profile>): void {
    const session = this.sessions.getSession();
    if (session) {
      this.sessions.save({ ...session, ...changes });
    }
  }
}

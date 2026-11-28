import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { AuthenticationResponse } from '../models/authentication-response';
import { LoginCredentials } from '../models/login-credentials';

@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private readonly http = inject(HttpClient);
  private readonly loginUrl = `${apiConfiguration.baseUrl}/auth/login`;

  authenticate(credentials: LoginCredentials): Observable<AuthenticationResponse> {
    return this.http.post<AuthenticationResponse>(this.loginUrl, credentials);
  }
}

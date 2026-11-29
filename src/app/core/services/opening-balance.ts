import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import { OpeningBalance, OpeningBalanceEntry } from '../models/opening-balance';
import { AuthenticatedRequest } from './authenticated-request';

@Injectable({ providedIn: 'root' })
export class OpeningBalanceService {
  private readonly http = inject(HttpClient);
  private readonly authenticated = inject(AuthenticatedRequest);
  private readonly url = `${apiConfiguration.baseUrl}/saldos-iniciais`;

  get(): Observable<OpeningBalance> {
    return this.authenticated
      .send((headers) => this.http.get<ApiResponse<OpeningBalance>>(this.url, { headers }))
      .pipe(map(responseData));
  }

  save(contas: OpeningBalanceEntry[]): Observable<OpeningBalance> {
    return this.authenticated
      .send((headers) =>
        this.http.put<ApiResponse<OpeningBalance>>(this.url, { contas }, { headers }),
      )
      .pipe(map(responseData));
  }
}

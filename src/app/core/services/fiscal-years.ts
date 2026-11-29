import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import { FiscalYear } from '../models/fiscal-year';
import { AuthenticatedApi } from './authenticated-api';

@Injectable({ providedIn: 'root' })
export class FiscalYearsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly url = `${apiConfiguration.baseUrl}/exercicios`;

  /** Exercícios da empresa, do mais recente para o mais antigo. */
  list(): Observable<FiscalYear[]> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<FiscalYear[]>>(this.url, {
          headers,
          params: { page: 1, pageSize: 100 },
        }),
      )
      .pipe(map(responseData));
  }
}

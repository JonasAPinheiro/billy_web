import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import {
  DepreciationPeriod,
  DepreciationProcessResult,
  DepreciationSimulation,
} from '../models/fixed-asset';
import { AuthenticatedApi } from './authenticated-api';
import { FixedAssetsService } from './fixed-assets';
import { TransactionsService } from './transactions';

export interface DepreciationPeriodPage {
  periods: DepreciationPeriod[];
  page: number;
  totalPages: number;
}

/** Processamento mensal da depreciação (/depreciacao). */
@Injectable({ providedIn: 'root' })
export class DepreciationService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly assets = inject(FixedAssetsService);
  private readonly transactions = inject(TransactionsService);
  private readonly url = `${apiConfiguration.baseUrl}/depreciacao`;

  /** competencia no formato AAAA-MM. */
  simulate(competencia: string): Observable<DepreciationSimulation> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<DepreciationSimulation>>(`${this.url}/simular`, {
          headers,
          params: { competencia },
        }),
      )
      .pipe(map(responseData));
  }

  process(competencia: string): Observable<DepreciationProcessResult> {
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<DepreciationProcessResult>>(
          `${this.url}/processar`,
          { competencia },
          { headers },
        ),
      )
      .pipe(
        map(responseData),
        tap(() => this.notify()),
      );
  }

  periods(page: number, pageSize = 12): Observable<DepreciationPeriodPage> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<DepreciationPeriod[]>>(`${this.url}/competencias`, {
          headers,
          params: { page, pageSize },
        }),
      )
      .pipe(
        map((response) => ({
          periods: responseData(response),
          page: response.meta?.pagination?.page ?? page,
          totalPages: Math.max(1, response.meta?.pagination?.totalPages ?? 1),
        })),
      );
  }

  /** Estorna uma competência inteira. A API só permite estornar a mais recente. */
  reversePeriod(competencia: string, motivo?: string, data?: string): Observable<unknown> {
    const body: Record<string, string> = {};
    if (motivo?.trim()) body['motivo'] = motivo.trim();
    if (data) body['data'] = data;

    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<unknown>>(
          `${this.url}/competencias/${competencia}/estornar`,
          body,
          { headers },
        ),
      )
      .pipe(
        map(responseData),
        tap(() => this.notify()),
      );
  }

  private notify(): void {
    // Depreciação muda o valor contábil dos ativos e cria lançamentos.
    this.assets.notifyChanged();
    this.transactions.notifyChanged();
  }
}

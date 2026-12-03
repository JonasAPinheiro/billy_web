import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, map, tap } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import {
  DepreciationPlan,
  FixedAsset,
  FixedAssetDisposalInput,
  FixedAssetInput,
  FixedAssetPage,
  FixedAssetReport,
  FixedAssetStatus,
} from '../models/fixed-asset';
import { AuthenticatedApi } from './authenticated-api';
import { TransactionsService } from './transactions';

export interface FixedAssetFilters {
  status?: FixedAssetStatus;
  busca?: string;
  page: number;
  pageSize?: number;
}

/** Ativos imobilizados e intangíveis (módulo 8 da API: /ativos). */
@Injectable({ providedIn: 'root' })
export class FixedAssetsService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly url = `${apiConfiguration.baseUrl}/ativos`;
  private readonly transactions = inject(TransactionsService);
  private readonly changes = new Subject<void>();

  /** Avisa quando algum ativo foi criado, alterado, baixado ou teve a baixa estornada. */
  readonly changed = this.changes.asObservable();

  /** Para operações de outros módulos que mudam ativos (ex.: depreciação). */
  notifyChanged(): void {
    this.changes.next();
  }

  list(filters: FixedAssetFilters): Observable<FixedAssetPage> {
    const params: Record<string, string | number> = {
      page: filters.page,
      pageSize: filters.pageSize ?? 20,
    };
    if (filters.status) params['status'] = filters.status;
    if (filters.busca?.trim()) params['busca'] = filters.busca.trim();

    return this.api
      .request((headers) => this.http.get<ApiResponse<FixedAsset[]>>(this.url, { headers, params }))
      .pipe(
        map((response) => ({
          assets: responseData(response),
          page: response.meta?.pagination?.page ?? filters.page,
          totalPages: Math.max(1, response.meta?.pagination?.totalPages ?? 1),
          totalItems: response.meta?.pagination?.totalItems ?? 0,
        })),
      );
  }

  detail(id: string): Observable<FixedAsset> {
    return this.api
      .request((headers) => this.http.get<ApiResponse<FixedAsset>>(`${this.url}/${id}`, { headers }))
      .pipe(map(responseData));
  }

  report(includeDisposed = false, dataBase?: string): Observable<FixedAssetReport> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<FixedAssetReport>>(`${this.url}/relatorio`, {
          headers,
          params: { incluirBaixados: String(includeDisposed), ...(dataBase ? { dataBase } : {}) },
        }),
      )
      .pipe(map(responseData));
  }

  plan(id: string): Observable<DepreciationPlan> {
    return this.api
      .request((headers) =>
        this.http.get<ApiResponse<DepreciationPlan>>(`${this.url}/${id}/plano-depreciacao`, {
          headers,
          params: { page: 1, pageSize: 600 },
        }),
      )
      .pipe(map(responseData));
  }

  create(input: FixedAssetInput): Observable<FixedAsset> {
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<{ ativo: FixedAsset }>>(this.url, input, { headers }),
      )
      .pipe(
        map((response) => responseData(response).ativo),
        tap(() => this.announce()),
      );
  }

  update(id: string, input: Partial<FixedAssetInput>): Observable<FixedAsset> {
    return this.api
      .request((headers) =>
        this.http.patch<ApiResponse<FixedAsset>>(`${this.url}/${id}`, input, { headers }),
      )
      .pipe(
        map(responseData),
        tap(() => this.announce()),
      );
  }

  dispose(id: string, input: FixedAssetDisposalInput): Observable<FixedAsset> {
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<{ ativo: FixedAsset }>>(`${this.url}/${id}/baixa`, input, { headers }),
      )
      .pipe(
        map((response) => responseData(response).ativo),
        tap(() => this.announce()),
      );
  }

  reverseDisposal(id: string, motivo: string | null): Observable<FixedAsset> {
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<{ ativo: FixedAsset }>>(
          `${this.url}/${id}/baixa/estornar`,
          { motivo },
          { headers },
        ),
      )
      .pipe(
        map((response) => responseData(response).ativo),
        tap(() => this.announce()),
      );
  }

  /** Cadastro, baixa e estorno geram lançamentos: avisa os dois lados. */
  private announce(): void {
    this.changes.next();
    this.transactions.notifyChanged();
  }
}

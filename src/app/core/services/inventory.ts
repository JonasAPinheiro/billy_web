import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, responseData } from '../models/api-response';
import {
  InventoryPage,
  KardexReport,
  MovementFilters,
  ProductFilters,
  StockMovement,
  StockMovementInput,
  StockMovementResult,
  StockPosition,
  StockProduct,
  StockProductInput,
  StockReversalResult,
} from '../models/inventory';
import { AuthenticatedRequest } from './authenticated-request';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly authenticated = inject(AuthenticatedRequest);
  private readonly productUrl = `${apiConfiguration.baseUrl}/produtos`;
  private readonly movementsUrl = `${apiConfiguration.baseUrl}/estoque/movimentacoes`;

  position(dataBase: string): Observable<StockPosition> {
    return this.authenticated
      .send((headers) =>
        this.http.get<ApiResponse<StockPosition>>(`${apiConfiguration.baseUrl}/estoque/posicao`, {
          headers,
          params: { dataBase },
        }),
      )
      .pipe(map(responseData));
  }

  products(filters: ProductFilters): Observable<InventoryPage<StockProduct>> {
    return this.productPage(filters, 20);
  }

  allProducts(activeOnly = false): Observable<StockProduct[]> {
    const filters: ProductFilters = {
      busca: '',
      ativo: activeOnly ? 'true' : '',
      abaixoDoMinimo: false,
      page: 1,
    };
    return this.productPage(filters, 100).pipe(
      expand((result) =>
        result.page < result.totalPages
          ? this.productPage({ ...filters, page: result.page + 1 }, 100)
          : EMPTY,
      ),
      reduce((products, result) => products.concat(result.items), [] as StockProduct[]),
    );
  }

  saveProduct(input: StockProductInput, id?: string): Observable<StockProduct> {
    if (id) return this.updateProduct(id, input);

    return this.authenticated
      .send((headers) =>
        this.http.post<ApiResponse<StockProduct>>(this.productUrl, input, { headers }),
      )
      .pipe(map(responseData));
  }

  updateProduct(id: string, changes: Partial<StockProductInput>): Observable<StockProduct> {
    return this.authenticated
      .send((headers) =>
        this.http.patch<ApiResponse<StockProduct>>(`${this.productUrl}/${id}`, changes, { headers }),
      )
      .pipe(map(responseData));
  }

  movements({
    page,
    produtoId,
    tipo,
    dataInicio,
    dataFim,
    incluirEstornadas,
  }: MovementFilters): Observable<InventoryPage<StockMovement>> {
    return this.list<StockMovement>(this.movementsUrl, {
      page,
      pageSize: 20,
      incluirEstornadas,
      ...(produtoId ? { produtoId } : {}),
      ...(tipo ? { tipo } : {}),
      ...(dataInicio ? { dataInicio } : {}),
      ...(dataFim ? { dataFim } : {}),
    });
  }

  postMovement(input: StockMovementInput): Observable<StockMovementResult> {
    return this.authenticated
      .send((headers) =>
        this.http.post<ApiResponse<StockMovementResult>>(this.movementsUrl, input, { headers }),
      )
      .pipe(map(responseData));
  }

  reverseMovement(id: string, motivo: string | null): Observable<StockReversalResult> {
    return this.authenticated
      .send((headers) =>
        this.http.post<ApiResponse<StockReversalResult>>(
          `${this.movementsUrl}/${id}/estornar`,
          { motivo },
          { headers },
        ),
      )
      .pipe(map(responseData));
  }

  kardex(produtoId: string, dataInicio: string, dataFim: string): Observable<KardexReport> {
    return this.authenticated
      .send((headers) =>
        this.http.get<ApiResponse<KardexReport>>(`${this.productUrl}/${produtoId}/kardex`, {
          headers,
          params: { dataInicio, dataFim },
        }),
      )
      .pipe(map(responseData));
  }

  private productPage(
    { page, busca, ativo, abaixoDoMinimo }: ProductFilters,
    pageSize: number,
  ): Observable<InventoryPage<StockProduct>> {
    return this.list<StockProduct>(this.productUrl, {
      page,
      pageSize,
      ...(busca.trim() ? { busca: busca.trim() } : {}),
      ...(ativo ? { ativo } : {}),
      ...(abaixoDoMinimo ? { abaixoDoMinimo } : {}),
    });
  }

  private list<T>(
    url: string,
    params: { page: number; pageSize: number; [key: string]: string | number | boolean },
  ): Observable<InventoryPage<T>> {
    return this.authenticated
      .send((headers) => this.http.get<ApiResponse<T[]>>(url, { headers, params }))
      .pipe(
        map((response) => {
          const items = responseData(response);
          const pagination = response.meta?.pagination;
          return {
            items,
            page: pagination?.page ?? params.page,
            totalPages: Math.max(1, pagination?.totalPages ?? 1),
            totalItems: pagination?.totalItems ?? items.length,
          };
        }),
      );
  }
}

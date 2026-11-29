import { HttpErrorResponse } from '@angular/common/http';

export interface ApiError {
  code: string;
  message: string;
  details?: { mensagem: string }[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  meta: {
    requestId: string;
    timestamp: string;
    pagination?: {
      page: number;
      pageSize: number;
      totalItems: number;
      totalPages: number;
    };
  };
  error: ApiError | null;
}

export function responseData<T>(response: ApiResponse<T>): T {
  if (!response?.success || response.data == null) {
    throw response?.error ?? new Error('Resposta inválida da API.');
  }

  return response.data;
}

export function apiError(failure: unknown): ApiError | null {
  const error =
    failure instanceof HttpErrorResponse
      ? (failure.error as ApiResponse<unknown> | null)?.error
      : failure;

  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error as ApiError;
  }

  return null;
}

export function apiErrorMessage(failure: unknown, fallback: string): string {
  const error = apiError(failure);
  const detail = Array.isArray(error?.details) ? error.details[0]?.mensagem : undefined;
  return detail || error?.message || fallback;
}

import { DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize } from 'rxjs';
import { BookPage, BookPeriod } from '../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../core/models/api-response';

export class BookQuery<T, Filters extends BookPeriod> {
  private request?: Subscription;
  private page = 1;
  private filters: Filters;

  readonly result = signal<BookPage<T> | null>(null);
  readonly loading = signal(false);
  readonly filterError = signal('');
  readonly error = signal('');

  constructor(
    initialFilters: Filters,
    private readonly fetch: (filters: Filters, page: number) => Observable<BookPage<T>>,
    private readonly destroyRef: DestroyRef,
  ) {
    this.filters = { ...initialFilters };
  }

  apply(filters: Filters): void {
    if (!filters.dataInicio || !filters.dataFim || filters.dataFim < filters.dataInicio) {
      this.filterError.set(
        'Informe um período válido. A data final deve ser igual ou posterior à inicial.',
      );
      return;
    }

    this.filterError.set('');
    this.filters = { ...filters };
    this.load(1);
  }

  load(page = this.page): void {
    this.request?.unsubscribe();
    this.page = page;
    this.loading.set(true);
    this.error.set('');

    this.request = this.fetch(this.filters, page)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (result) => {
          if (page > result.totalPages) {
            this.load(result.totalPages);
          } else {
            this.result.set(result);
          }
        },
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Não foi possível carregar o livro contábil.')),
      });
  }
}

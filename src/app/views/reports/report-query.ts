import { DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize } from 'rxjs';
import { BookPeriod } from '../../core/models/accounting-transaction';
import { apiErrorMessage } from '../../core/models/api-response';

export class ReportQuery<Filters, Report> {
  private request?: Subscription;
  private appliedFilters: Filters;

  readonly report = signal<Report | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filterError = signal('');

  constructor(
    filters: Filters,
    private readonly fetch: (filters: Filters) => Observable<Report>,
    private readonly validate: (filters: Filters) => string,
    private readonly destroyRef: DestroyRef,
    private readonly fallback = 'Não foi possível carregar o relatório.',
  ) {
    this.appliedFilters = { ...filters };
  }

  apply(filters: Filters): void {
    const error = this.validate(filters);
    this.filterError.set(error);
    if (!error) {
      this.appliedFilters = { ...filters };
      this.load();
    }
  }

  applyChanges(filters: Partial<Filters>): void {
    this.apply({ ...this.appliedFilters, ...filters });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = this.fetch(this.appliedFilters)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (report) => this.report.set(report),
        error: (failure: unknown) => this.error.set(apiErrorMessage(failure, this.fallback)),
      });
  }
}

export function reportPeriodError({ dataInicio, dataFim }: BookPeriod): string {
  return !dataInicio || !dataFim || dataFim < dataInicio
    ? 'Informe um período válido. A data final deve ser igual ou posterior à inicial.'
    : '';
}

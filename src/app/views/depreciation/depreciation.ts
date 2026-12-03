import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import { DepreciationPeriod, DepreciationSimulation } from '../../core/models/fixed-asset';
import { DepreciationPeriodPage, DepreciationService } from '../../core/services/depreciation';
import { longPeriod, money, shortPeriod } from '../assets/asset-format';

function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function addMonths(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-depreciation',
  templateUrl: './depreciation.html',
  styleUrl: './depreciation.scss',
})
export class Depreciation implements OnInit {
  private readonly service = inject(DepreciationService);
  private readonly destroyRef = inject(DestroyRef);
  private simulating?: Subscription;

  readonly money = money;
  readonly longPeriod = longPeriod;
  readonly shortPeriod = shortPeriod;
  readonly maxPeriod = currentPeriod();

  readonly period = signal(currentPeriod());
  readonly simulation = signal<DepreciationSimulation | null>(null);
  readonly simulationLoading = signal(false);
  readonly simulationError = signal('');

  readonly processing = signal(false);
  readonly processError = signal('');
  readonly notice = signal('');

  readonly history = signal<DepreciationPeriodPage | null>(null);
  readonly historyPage = signal(1);
  readonly historyError = signal('');

  readonly reversing = signal<DepreciationPeriod | null>(null);
  readonly reverseReason = signal('');
  readonly reverseSaving = signal(false);
  readonly reverseError = signal('');

  /** Meses anteriores ainda sem depreciação: a API só aceita lançar em ordem. */
  readonly pending = computed(() => {
    const items = this.simulation()?.pendentes ?? [];
    if (!items.length) return null;
    const first = items.flatMap((item) => item.competencias).sort()[0];
    return { first, assets: items.map((item) => item.codigo) };
  });

  readonly canProcess = computed(() => {
    const simulation = this.simulation();
    return (
      !!simulation && !simulation.jaProcessada && simulation.itens.length > 0 && !this.pending() && !this.processing()
    );
  });

  /** Competência mais recente processada: a única que a API deixa estornar. */
  readonly latestPeriod = computed(() => (this.historyPage() === 1 ? this.history()?.periods[0]?.competencia : null));

  ngOnInit(): void {
    this.loadHistory(true);
  }

  loadHistory(pickPeriod = false): void {
    this.historyError.set('');
    this.service
      .periods(this.historyPage())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.history.set(page);
          if (pickPeriod) {
            // Sugere o mês seguinte ao último processado (sem passar do mês atual)
            const latest = page.periods[0]?.competencia;
            const next = latest ? addMonths(latest, 1) : currentPeriod();
            this.period.set(next > this.maxPeriod ? this.maxPeriod : next);
            this.simulate();
          }
        },
        error: (failure: unknown) => {
          this.historyError.set(apiErrorMessage(failure, 'O histórico não carregou.'));
          if (pickPeriod) this.simulate();
        },
      });
  }

  simulate(): void {
    this.simulating?.unsubscribe();
    this.simulationLoading.set(true);
    this.simulationError.set('');
    this.processError.set('');

    this.simulating = this.service
      .simulate(this.period())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.simulationLoading.set(false)),
      )
      .subscribe({
        next: (simulation) => this.simulation.set(simulation),
        error: (failure: unknown) => {
          this.simulation.set(null);
          this.simulationError.set(apiErrorMessage(failure, 'A prévia não carregou. Tente de novo.'));
        },
      });
  }

  onPeriodChange(value: string): void {
    if (!value) return;
    this.period.set(value);
    this.notice.set('');
    this.simulate();
  }

  stepPeriod(months: number): void {
    const next = addMonths(this.period(), months);
    if (next > this.maxPeriod) return;
    this.onPeriodChange(next);
  }

  process(): void {
    if (!this.canProcess()) return;
    const period = this.period();
    this.processing.set(true);
    this.processError.set('');
    this.notice.set('');

    this.service
      .process(period)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.processing.set(false)),
      )
      .subscribe({
        next: (result) => {
          const count = result.quantidadeAtivos;
          const entry = result.lancamento?.numero ? ` no lançamento ${result.lancamento.numero}` : '';
          this.notice.set(
            `Depreciação de ${longPeriod(result.competencia)} lançada: ${money(result.totalDepreciacao)} em ${count} ${count === 1 ? 'bem' : 'bens'}${entry}.`,
          );
          this.historyPage.set(1);
          this.loadHistory();
          this.simulate();
        },
        error: (failure: unknown) =>
          this.processError.set(apiErrorMessage(failure, 'A depreciação não foi lançada. Tente de novo.')),
      });
  }

  goToHistoryPage(page: number): void {
    this.historyPage.set(page);
    this.loadHistory();
  }

  openReverse(period: DepreciationPeriod): void {
    this.reverseReason.set('');
    this.reverseError.set('');
    this.reversing.set(period);
  }

  closeReverse(): void {
    if (!this.reverseSaving()) this.reversing.set(null);
  }

  confirmReverse(): void {
    const period = this.reversing();
    if (!period || this.reverseSaving()) return;
    this.reverseSaving.set(true);
    this.reverseError.set('');

    this.service
      .reversePeriod(period.competencia, this.reverseReason())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.reverseSaving.set(false)),
      )
      .subscribe({
        next: () => {
          this.reversing.set(null);
          this.notice.set(`Depreciação de ${longPeriod(period.competencia)} estornada.`);
          this.historyPage.set(1);
          this.loadHistory();
          this.onPeriodChange(period.competencia);
        },
        error: (failure: unknown) =>
          this.reverseError.set(apiErrorMessage(failure, 'O estorno não foi feito. Tente de novo.')),
      });
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, finalize } from 'rxjs';
import { apiErrorMessage } from '../../core/models/api-response';
import { FixedAsset, FixedAssetPage, FixedAssetReport, FixedAssetStatus } from '../../core/models/fixed-asset';
import { FixedAssetsService } from '../../core/services/fixed-assets';
import { AssetFormModal } from './asset-form-modal/asset-form-modal';
import { date, lifeUsed, lifespan, money, percent } from './asset-format';

type StatusFilter = FixedAssetStatus | 'TODOS';

@Component({
  imports: [AssetFormModal, RouterLink],
  selector: 'app-assets',
  templateUrl: './assets.html',
  styleUrl: './assets.scss',
})
export class Assets implements OnInit {
  private readonly service = inject(FixedAssetsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searches = new Subject<string>();
  private listing?: Subscription;

  readonly money = money;
  readonly date = date;
  readonly percent = percent;
  readonly lifespan = lifespan;
  readonly lifeUsed = lifeUsed;

  readonly status = signal<StatusFilter>('EM_USO');
  readonly search = signal('');
  readonly page = signal(1);

  readonly assets = signal<FixedAssetPage | null>(null);
  readonly report = signal<FixedAssetReport | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly formOpen = signal(false);
  readonly created = signal<FixedAsset | null>(null);

  readonly statusOptions: { value: StatusFilter; label: string }[] = [
    { value: 'EM_USO', label: 'Em uso' },
    { value: 'BAIXADO', label: 'Baixados' },
    { value: 'TODOS', label: 'Todos' },
  ];

  /** Nenhum bem cadastrado (e não é só o filtro que esconde todos). */
  readonly isEmptyRegister = computed(
    () => !this.loading() && !this.error() && this.report()?.itens.length === 0 &&
      this.assets()?.totalItems === 0 && this.status() === 'EM_USO' && !this.search(),
  );

  readonly inUseCount = computed(() => this.report()?.itens.filter((item) => item.status === 'EM_USO').length ?? 0);

  ngOnInit(): void {
    this.searches
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.page.set(1);
        this.loadList();
      });
    this.service.changed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadAll());
    this.loadAll();
  }

  loadAll(): void {
    this.loadList();
    this.service
      .report()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => this.report.set(report),
        error: () => this.report.set(null),
      });
  }

  loadList(): void {
    this.listing?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    const status = this.status();

    this.listing = this.service
      .list({ page: this.page(), status: status === 'TODOS' ? undefined : status, busca: this.search() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (page) => this.assets.set(page),
        error: (failure: unknown) =>
          this.error.set(apiErrorMessage(failure, 'Os bens não carregaram. Verifique a conexão e tente de novo.')),
      });
  }

  setStatus(status: StatusFilter): void {
    if (status === this.status()) return;
    this.status.set(status);
    this.page.set(1);
    this.loadList();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.searches.next(this.search());
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.loadList();
  }

  openAsset(asset: FixedAsset): void {
    void this.router.navigate(['/app/assets', asset.id]);
  }

  openForm(): void {
    this.created.set(null);
    this.formOpen.set(true);
  }

  onCreated(asset: FixedAsset): void {
    this.formOpen.set(false);
    this.created.set(asset);
  }

  /** Largura da barra de vida útil: no mínimo um traço visível quando já começou a depreciar. */
  barWidth(fraction: number): number {
    return fraction > 0 ? Math.max(3, fraction * 100) : 0;
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, finalize, of } from 'rxjs';
import { apiErrorMessage } from '../../../core/models/api-response';
import { DepreciationPlan, FixedAsset } from '../../../core/models/fixed-asset';
import { FixedAssetsService } from '../../../core/services/fixed-assets';
import { AssetDisposalModal } from '../asset-disposal-modal/asset-disposal-modal';
import { AssetFormModal } from '../asset-form-modal/asset-form-modal';
import { date, lifeUsed, lifespan, money, percent, shortPeriod } from '../asset-format';
import { BookValueChart } from './book-value-chart/book-value-chart';

const SCHEDULE_PREVIEW = 12;

@Component({
  imports: [AssetDisposalModal, AssetFormModal, BookValueChart, RouterLink],
  selector: 'app-asset-detail',
  templateUrl: './asset-detail.html',
  styleUrl: './asset-detail.scss',
})
export class AssetDetail implements OnInit {
  private readonly service = inject(FixedAssetsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  readonly money = money;
  readonly date = date;
  readonly percent = percent;
  readonly lifespan = lifespan;
  readonly shortPeriod = shortPeriod;

  readonly asset = signal<FixedAsset | null>(null);
  readonly plan = signal<DepreciationPlan | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly modal = signal<'edit' | 'dispose' | 'reverse' | null>(null);
  readonly notice = signal('');
  readonly showFullSchedule = signal(false);

  private assetId = '';

  readonly used = computed(() => {
    const asset = this.asset();
    return asset ? lifeUsed(asset) : null;
  });

  readonly schedule = computed(() => {
    const parcels = this.plan()?.parcelas ?? [];
    if (this.showFullSchedule() || parcels.length <= SCHEDULE_PREVIEW) return parcels;
    // Mostra a partir de pouco antes da próxima parcela prevista, para o que interessa agora
    const next = parcels.findIndex((parcel) => parcel.situacao === 'PROJETADA');
    const start = Math.max(0, (next === -1 ? parcels.length : next) - 3);
    return parcels.slice(start, start + SCHEDULE_PREVIEW);
  });

  /** Frase de resumo da curva: quanto perde por mês, quando termina e quanto já foi lançado. */
  readonly curveSummary = computed(() => {
    const asset = this.asset();
    const plan = this.plan();
    if (!asset || !plan) return '';
    const end = this.endPeriod();
    const total = plan.resumo.competenciasRealizadas + plan.resumo.competenciasRestantes;
    const until = end ? ` em ${shortPeriod(end)}` : '';
    return `O bem perde ${money(asset.quotaMensal)} de valor por mês até chegar ao residual${until}. ${plan.resumo.competenciasRealizadas} de ${total} meses já estão lançados.`;
  });

  readonly hiddenCount = computed(() => (this.plan()?.parcelas.length ?? 0) - this.schedule().length);

  /** Data em que a depreciação termina, se o bem deprecia. */
  readonly endPeriod = computed(() => {
    const parcels = this.plan()?.parcelas ?? [];
    return parcels.length ? parcels[parcels.length - 1].competencia : null;
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.assetId = params.get('id') ?? '';
      this.load();
    });
    this.service.changed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(): void {
    if (!this.assetId) return;
    this.loading.set(true);
    this.error.set('');

    this.service
      .detail(this.assetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (asset) => {
          this.asset.set(asset);
          const plan$: Observable<DepreciationPlan | null> = asset.vidaUtilMeses
            ? this.service.plan(asset.id)
            : of(null);
          plan$
            .pipe(
              takeUntilDestroyed(this.destroyRef),
              finalize(() => this.loading.set(false)),
            )
            .subscribe({
              next: (plan) => this.plan.set(plan),
              error: () => this.plan.set(null),
            });
        },
        error: (failure: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(failure, 'O bem não carregou. Verifique a conexão e tente de novo.'));
        },
      });
  }

  onSaved(asset: FixedAsset, message: string): void {
    this.modal.set(null);
    this.asset.set(asset);
    this.notice.set(message);
  }
}

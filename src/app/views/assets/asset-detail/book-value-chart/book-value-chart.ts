import { AfterViewInit, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { DepreciationInstallment } from '../../../../core/models/fixed-asset';
import { longPeriod, money } from '../../asset-format';

interface Point {
  x: number;
  y: number;
  installment: DepreciationInstallment | null;
  label: string;
  value: number;
}

const HEIGHT = 260;
const MARGIN = { top: 16, right: 16, bottom: 30, left: 76 };
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

/**
 * Curva do valor contábil do bem ao longo da vida útil:
 * linha cheia até a última depreciação contabilizada, tracejada no que ainda está previsto.
 */
@Component({
  selector: 'app-book-value-chart',
  templateUrl: './book-value-chart.html',
  styleUrl: './book-value-chart.scss',
})
export class BookValueChart implements AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  readonly acquisitionValue = input.required<string>();
  readonly residualValue = input.required<string>();
  readonly acquisitionDate = input.required<string>();
  readonly installments = input.required<DepreciationInstallment[]>();

  readonly height = HEIGHT;
  readonly margin = MARGIN;
  readonly width = signal(720);
  readonly hovered = signal<number | null>(null);
  readonly money = money;

  private readonly maxValue = computed(() => Number(this.acquisitionValue()) || 1);

  private readonly scaleY = computed(() => {
    const max = this.maxValue();
    const inner = HEIGHT - MARGIN.top - MARGIN.bottom;
    return (value: number) => MARGIN.top + (1 - value / max) * inner;
  });

  readonly points = computed<Point[]>(() => {
    const list = this.installments();
    const inner = this.width() - MARGIN.left - MARGIN.right;
    const step = inner / Math.max(1, list.length);
    const y = this.scaleY();
    const start: Point = {
      x: MARGIN.left,
      y: y(this.maxValue()),
      installment: null,
      label: 'Aquisição',
      value: this.maxValue(),
    };
    return [
      start,
      ...list.map((installment, index) => ({
        x: MARGIN.left + (index + 1) * step,
        y: y(Number(installment.valorContabilApos)),
        installment,
        label: longPeriod(installment.competencia),
        value: Number(installment.valorContabilApos),
      })),
    ];
  });

  /** Índice do último ponto contabilizado (0 = só a aquisição). */
  private readonly lastBooked = computed(() => {
    const points = this.points();
    let last = 0;
    points.forEach((point, index) => {
      if (point.installment?.situacao === 'CONTABILIZADA') last = index;
    });
    return last;
  });

  readonly bookedPath = computed(() => this.path(this.points().slice(0, this.lastBooked() + 1)));
  readonly projectedPath = computed(() => this.path(this.points().slice(this.lastBooked())));

  readonly bookedArea = computed(() => {
    const points = this.points().slice(0, this.lastBooked() + 1);
    if (points.length < 2) return '';
    const base = HEIGHT - MARGIN.bottom;
    return `${this.path(points)} L${points[points.length - 1].x},${base} L${points[0].x},${base} Z`;
  });

  readonly current = computed(() => this.points()[this.lastBooked()]);

  readonly residualY = computed(() => this.scaleY()(Number(this.residualValue())));

  readonly ticks = computed(() => {
    const max = this.maxValue();
    const y = this.scaleY();
    return [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
      y: y(max * fraction),
      label: fraction === 0 ? 'R$ 0' : `R$ ${compact.format(max * fraction)}`,
    }));
  });

  /** Um rótulo por ano no eixo X (no mês de janeiro de cada ano, ou na aquisição). */
  readonly yearLabels = computed(() => {
    const labels: { x: number; text: string }[] = [];
    const points = this.points();
    labels.push({ x: points[0].x, text: this.acquisitionDate().slice(0, 4) });
    points.forEach((point) => {
      if (point.installment?.competencia.endsWith('-01')) {
        const x = point.x;
        if (x - labels[labels.length - 1].x > 36) labels.push({ x, text: point.installment.competencia.slice(0, 4) });
      }
    });
    return labels;
  });

  readonly tooltip = computed(() => {
    const index = this.hovered();
    if (index === null) return null;
    const point = this.points()[index];
    if (!point) return null;
    return { point, flip: point.x > this.width() * 0.62 };
  });

  ngAfterViewInit(): void {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0 && next !== this.width()) this.width.set(next);
    });
    observer.observe(this.plot().nativeElement);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  onMove(event: MouseEvent): void {
    const svg = event.currentTarget as SVGSVGElement;
    const x = event.clientX - svg.getBoundingClientRect().left;
    const points = this.points();
    let nearest = 0;
    points.forEach((point, index) => {
      if (Math.abs(point.x - x) < Math.abs(points[nearest].x - x)) nearest = index;
    });
    this.hovered.set(nearest);
  }

  private path(points: Point[]): string {
    return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  }
}

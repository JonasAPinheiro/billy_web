import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

export interface MonthlyResult {
  label: string;
  fullLabel: string;
  revenue: number;
  expenses: number;
  result: number;
  available: boolean;
}

interface Tick {
  value: number;
  y: number;
  label: string;
}

interface Column {
  month: MonthlyResult;
  x: number;
  center: number;
  bandX: number;
  bandWidth: number;
  revenuePath: string;
  expensesPath: string;
  resultY: number;
}

const HEIGHT = 300;
const MARGIN = { top: 16, right: 12, bottom: 34, left: 72 };

const compact = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function niceStep(range: number, count: number): number {
  const raw = range / count;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/** Barra com as pontas de dado arredondadas (4px), ancorada na linha de base. */
function barPath(x: number, width: number, baseline: number, top: number): string {
  const height = baseline - top;
  if (Math.abs(height) < 0.5 || width <= 0) return '';
  const direction = height > 0 ? 1 : -1;
  const r = Math.min(4, width / 2, Math.abs(height) / 2);
  const end = top + r * direction;
  return [
    `M${x},${baseline}`,
    `V${end}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${end}`,
    `V${baseline}`,
    'Z',
  ].join(' ');
}

@Component({
  selector: 'app-monthly-results-chart',
  templateUrl: './monthly-results-chart.html',
  styleUrl: './monthly-results-chart.scss',
})
export class MonthlyResultsChart implements AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  readonly months = input.required<MonthlyResult[]>();

  readonly height = HEIGHT;
  readonly margin = MARGIN;
  readonly width = signal(720);
  readonly hovered = signal<number | null>(null);
  readonly showTable = signal(false);

  private readonly domain = computed(() => {
    const values = this.months()
      .filter((month) => month.available)
      .flatMap((month) => [month.revenue, month.expenses, month.result]);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1000;
    const step = niceStep(span, 4);
    return {
      min: Math.floor(min / step) * step,
      max: Math.max(step, Math.ceil(max / step) * step),
      step,
    };
  });

  private readonly scaleY = computed(() => {
    const { min, max } = this.domain();
    const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    return (value: number) => MARGIN.top + ((max - value) / (max - min)) * innerHeight;
  });

  readonly baseline = computed(() => this.scaleY()(0));

  private readonly bandWidth = computed(() =>
    (this.width() - MARGIN.left - MARGIN.right) / Math.max(1, this.months().length),
  );

  readonly labelInterval = computed(() => {
    const labelWidth = this.months().some((month) => month.label.length > 3) ? 42 : 26;
    return Math.ceil(labelWidth / Math.max(1, this.bandWidth()));
  });

  readonly ticks = computed<Tick[]>(() => {
    const { min, max, step } = this.domain();
    const scale = this.scaleY();
    const ticks: Tick[] = [];
    for (let value = min; value <= max + step / 2; value += step) {
      ticks.push({ value, y: scale(value), label: value === 0 ? 'R$ 0' : `R$ ${compact.format(value)}` });
    }
    return ticks;
  });

  readonly columns = computed<Column[]>(() => {
    const months = this.months();
    const band = this.bandWidth();
    const barWidth = Math.min(18, band * 0.3);
    const gap = 2;
    const scale = this.scaleY();
    const baseline = this.baseline();

    return months.map((month, index) => {
      const bandX = MARGIN.left + index * band;
      const center = bandX + band / 2;
      const x = center - barWidth - gap / 2;
      return {
        month,
        x,
        center,
        bandX,
        bandWidth: band,
        revenuePath: month.available ? barPath(x, barWidth, baseline, scale(month.revenue)) : '',
        expensesPath: month.available
          ? barPath(x + barWidth + gap, barWidth, baseline, scale(month.expenses))
          : '',
        resultY: scale(month.result),
      };
    });
  });

  readonly resultLine = computed(() => {
    const points = this.columns().filter((column) => column.month.available);
    return points
      .map((column, index) => `${index === 0 ? 'M' : 'L'}${column.center},${column.resultY}`)
      .join(' ');
  });

  readonly tooltip = computed(() => {
    const index = this.hovered();
    if (index === null) return null;
    const column = this.columns()[index];
    if (!column?.month.available) return null;
    const flip = column.center > this.width() * 0.62;
    return { column, left: column.center, flip };
  });

  readonly hasData = computed(() =>
    this.months().some((month) => month.available && (month.revenue || month.expenses)),
  );

  ngAfterViewInit(): void {
    // Ambientes sem ResizeObserver (testes com jsdom) usam a largura padrão.
    if (typeof ResizeObserver === 'undefined') return;
    const element = this.plot().nativeElement;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0 && next !== this.width()) this.width.set(next);
    });
    observer.observe(element);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  money(value: number): string {
    return currency.format(value);
  }

  toggleTable(): void {
    this.showTable.update((value) => !value);
  }
}

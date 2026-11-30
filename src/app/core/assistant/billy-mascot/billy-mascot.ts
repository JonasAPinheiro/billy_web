import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { BillyState } from '../../models/assistant';

let nextId = 0;

/** Estados em que o Billy pisca e olha em volta sozinho. */
const ALIVE: ReadonlySet<BillyState> = new Set(['idle', 'atento', 'confuso']);

const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Animações ocasionais do repouso e quanto tempo cada uma dura (ms). */
const FIDGETS = { wink: 900, roll: 1400, wiggle: 900 } as const;
type Fidget = keyof typeof FIDGETS;

/**
 * Mascote do assistente: SVG inline com corpo, olhos e pontos separados,
 * animados por CSS conforme o estado. Piscar e olhar para os lados são
 * timers aleatórios que ligam classes temporárias.
 */
@Component({
  selector: 'app-billy-mascot',
  templateUrl: './billy-mascot.html',
  styleUrl: './billy-mascot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--billy-size]': 'size() + "px"' },
})
export class BillyMascot {
  readonly state = input<BillyState>('idle');
  readonly size = input(56);
  /** Direção do olhar (-1 a 1), ex.: seguindo o cursor. `null` deixa o Billy olhar sozinho. */
  readonly gaze = input<{ x: number; y: number } | null>(null);

  readonly gradientId = `billy-fill-${nextId++}`;
  readonly blinking = signal(false);
  readonly fidget = signal<Fidget | null>(null);
  private readonly glance = signal({ x: 0, y: 0 });

  readonly lookX = computed(() => {
    const gaze = this.gaze();
    return gaze ? gaze.x * 10 : this.glance().x;
  });
  readonly lookY = computed(() => {
    const gaze = this.gaze();
    return gaze ? gaze.y * 7 : this.glance().y;
  });

  private readonly reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private blinkTimer?: ReturnType<typeof setTimeout>;
  private glanceTimer?: ReturnType<typeof setTimeout>;
  private fidgetTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (!this.reducedMotion) {
      this.scheduleBlink();
      this.scheduleGlance();
      this.scheduleFidget();
    }

    // Saindo do repouso, desfaz piscada, olhar ou animação em andamento.
    effect(() => {
      const state = this.state();
      if (!ALIVE.has(state)) {
        this.blinking.set(false);
        this.glance.set({ x: 0, y: 0 });
      }
      if (state !== 'idle') this.fidget.set(null);
    });

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.blinkTimer);
      clearTimeout(this.glanceTimer);
      clearTimeout(this.fidgetTimer);
    });
  }

  /** O Billy está livre para piscar, olhar ou brincar (nenhuma animação extra rodando). */
  private isFree(): boolean {
    return ALIVE.has(this.state()) && !this.fidget();
  }

  private scheduleBlink(): void {
    this.blinkTimer = setTimeout(() => {
      if (this.isFree()) {
        const twice = Math.random() < 0.25;
        this.blink(() => (twice ? this.blink(() => this.scheduleBlink(), 120) : this.scheduleBlink()));
      } else {
        this.scheduleBlink();
      }
    }, random(3000, 6000));
  }

  private blink(done: () => void, delay = 0): void {
    this.blinkTimer = setTimeout(() => {
      this.blinking.set(true);
      this.blinkTimer = setTimeout(() => {
        this.blinking.set(false);
        done();
      }, 150);
    }, delay);
  }

  /** De vez em quando, no repouso, olha para um lado (às vezes um pouco para cima), pausa e volta. */
  private scheduleGlance(): void {
    this.glanceTimer = setTimeout(() => {
      if (this.state() === 'idle' && this.isFree() && !this.gaze()) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.glance.set({ x: side * 14, y: Math.random() < 0.3 ? -8 : 0 });
        this.glanceTimer = setTimeout(() => {
          this.glance.set({ x: 0, y: 0 });
          this.scheduleGlance();
        }, random(700, 1400));
      } else {
        this.scheduleGlance();
      }
    }, random(3500, 8000));
  }

  /** De tempos em tempos, no repouso, faz uma animação diferente: piscadinha, volta com os olhos ou balançadinha. */
  private scheduleFidget(): void {
    this.fidgetTimer = setTimeout(() => {
      if (this.state() === 'idle' && this.isFree() && !this.gaze()) {
        const options = Object.keys(FIDGETS) as Fidget[];
        const fidget = options[Math.floor(Math.random() * options.length)];
        this.blinking.set(false);
        this.glance.set({ x: 0, y: 0 });
        this.fidget.set(fidget);
        this.fidgetTimer = setTimeout(() => {
          this.fidget.set(null);
          this.scheduleFidget();
        }, FIDGETS[fidget]);
      } else {
        this.scheduleFidget();
      }
    }, random(15000, 30000));
  }
}

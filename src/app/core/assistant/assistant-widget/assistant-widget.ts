import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BillyState } from '../../models/assistant';
import { AssistantService } from '../../services/assistant';
import { AssistantPanel } from '../assistant-panel/assistant-panel';
import { BillyMascot } from '../billy-mascot/billy-mascot';

const HINT_DISMISSED_KEY = 'billy.assistant.hint-dismissed';
const HINT_DELAY_MS = 2500;
/** Sem interação por esse tempo, com o chat fechado, o Billy cochila (acorda no hover). */
const SLEEP_AFTER_MS = 3 * 60_000;

/** Botão flutuante do Billy, balão de boas-vindas e abertura do painel (carregado sob demanda). */
@Component({
  selector: 'app-assistant-widget',
  imports: [BillyMascot, AssistantPanel],
  templateUrl: './assistant-widget.html',
  styleUrl: './assistant-widget.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantWidget {
  private readonly assistant = inject(AssistantService);
  private readonly fab = viewChild.required<ElementRef<HTMLButtonElement>>('fab');

  readonly isOpen = this.assistant.isOpen;
  /** O painel só é baixado no primeiro clique e depois fica montado. */
  readonly hasOpened = signal(this.assistant.isOpen());
  /** O balão aparece depois de um instante e fica até o usuário fechá-lo no X ou abrir o chat. */
  private readonly hintReady = signal(false);
  private readonly hintDismissed = signal(readHintDismissed());
  readonly hintVisible = computed(() => this.hintReady() && !this.hintDismissed() && !this.isOpen());
  readonly gaze = signal<{ x: number; y: number } | null>(null);
  private readonly sleeping = signal(false);

  readonly state = this.assistant.mascotState;
  readonly fabState = computed<BillyState>(() => {
    const state = this.state();
    return state === 'idle' && this.sleeping() ? 'sono' : state;
  });

  private hintTimer?: ReturnType<typeof setTimeout>;
  private sleepTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.scheduleHint();
    this.wake();

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.hintTimer);
      clearTimeout(this.sleepTimer);
      this.assistant.isOpen.set(false);
    });
  }

  toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    this.dismissHint();
    this.hasOpened.set(true);
    this.assistant.isOpen.set(true);
    this.wake();
  }

  close(returnFocus = false): void {
    if (!this.isOpen()) return;
    this.assistant.isOpen.set(false);
    this.wake();
    // Depois da renderização: no celular o botão fica escondido enquanto o painel está aberto.
    if (returnFocus) setTimeout(() => this.fab().nativeElement.focus());
  }

  /** Os olhos seguem o cursor de leve enquanto ele está sobre o botão. */
  follow(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const box = this.fab().nativeElement.getBoundingClientRect();
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    this.gaze.set({
      x: clamp(((event.clientX - box.left) / box.width) * 2 - 1),
      y: clamp(((event.clientY - box.top) / box.height) * 2 - 1),
    });
  }

  /** Qualquer interação acorda o Billy e reinicia a contagem para o sono. */
  wake(): void {
    this.sleeping.set(false);
    clearTimeout(this.sleepTimer);
    this.sleepTimer = setTimeout(() => {
      if (!this.isOpen()) this.sleeping.set(true);
    }, SLEEP_AFTER_MS);
  }

  /** Fecha o balão (no X ou ao abrir o chat); ele não volta mais nesta aba. */
  dismissHint(): void {
    clearTimeout(this.hintTimer);
    this.hintDismissed.set(true);
    try {
      sessionStorage.setItem(HINT_DISMISSED_KEY, '1');
    } catch {
      // armazenamento indisponível: o balão fica fechado só até recarregar
    }
  }

  private scheduleHint(): void {
    if (this.hintDismissed()) return;
    this.hintTimer = setTimeout(() => this.hintReady.set(true), HINT_DELAY_MS);
  }
}

function readHintDismissed(): boolean {
  try {
    return sessionStorage.getItem(HINT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

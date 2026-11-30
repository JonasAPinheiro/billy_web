import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ASSISTANT_QUESTION_MAX_LENGTH, BillyState } from '../../models/assistant';
import { AssistantService } from '../../services/assistant';
import { BillyMascot } from '../billy-mascot/billy-mascot';
import { renderMarkdownLite } from '../markdown-lite';

/** Altura máxima do campo de texto: 4 linhas. */
const MAX_INPUT_LINES = 4;

/** Painel de chat do Billy (carregado sob demanda pelo widget). */
@Component({
  selector: 'app-assistant-panel',
  imports: [BillyMascot],
  templateUrl: './assistant-panel.html',
  styleUrl: './assistant-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantPanel {
  private readonly assistant = inject(AssistantService);
  private readonly input = viewChild.required<ElementRef<HTMLTextAreaElement>>('question');
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  readonly open = input(false);
  readonly state = input<BillyState>('atento');
  readonly closeRequested = output<void>();

  readonly maxLength = ASSISTANT_QUESTION_MAX_LENGTH;
  readonly suggestions = [
    'Como fazer um lançamento?',
    'Qual conta uso numa venda?',
    'Como cadastrar um produto?',
    'Como funciona a depreciação?',
  ];

  readonly messages = this.assistant.messages;
  readonly pending = this.assistant.pending;
  readonly draft = signal('');
  readonly canSend = computed(() => !!this.draft().trim() && !this.pending());

  /** HTML já escapado e convertido de cada resposta, calculado uma vez por mensagem. */
  private readonly renderCache = new Map<string, string>();
  readonly lastErrorId = computed(
    () => [...this.messages()].reverse().find((message) => message.papel === 'erro')?.id,
  );

  constructor() {
    // Ao abrir, o foco vai para o campo de texto.
    effect(() => {
      if (this.open()) setTimeout(() => this.input().nativeElement.focus({ preventScroll: true }));
    });

    // Rola quando a conversa muda ou o painel abre: até o fim, ou até o início
    // de uma resposta nova do Billy, para ler respostas longas de cima.
    effect(() => {
      const last = this.messages().at(-1);
      this.pending();
      if (!this.open()) return;
      requestAnimationFrame(() => {
        const element = this.scroller().nativeElement;
        const answer =
          last?.papel === 'assistente'
            ? [...element.querySelectorAll<HTMLElement>('.msg--billy')].at(-1)
            : undefined;
        const top = answer ? answer.offsetTop - 16 : element.scrollHeight;
        element.scrollTo({ top, behavior: 'smooth' });
      });
    });
  }

  html(id: string, text: string): string {
    let html = this.renderCache.get(id);
    if (html === undefined) {
      html = renderMarkdownLite(text);
      this.renderCache.set(id, html);
    }
    return html;
  }

  ask(question: string): void {
    this.assistant.send(question);
    this.input().nativeElement.focus();
  }

  submit(event?: Event): void {
    event?.preventDefault();
    if (!this.canSend()) return;
    this.assistant.send(this.draft());
    this.draft.set('');
    this.resize();
  }

  /** Enter envia; Shift+Enter quebra a linha. */
  onEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.shiftKey || keyboard.isComposing) return;
    event.preventDefault();
    this.submit();
  }

  onInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
    this.resize();
  }

  retry(): void {
    this.assistant.retry();
  }

  newConversation(): void {
    this.assistant.reset();
    this.renderCache.clear();
    this.draft.set('');
    this.resize();
    this.input().nativeElement.focus();
  }

  /** O campo cresce com o texto até 4 linhas; depois rola. */
  private resize(): void {
    const textarea = this.input().nativeElement;
    textarea.style.height = 'auto';
    const style = getComputedStyle(textarea);
    const lineHeight = parseFloat(style.lineHeight) || 20;
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const max = lineHeight * MAX_INPUT_LINES + padding;
    textarea.style.height = `${Math.min(textarea.scrollHeight, max)}px`;
    textarea.style.overflowY = textarea.scrollHeight > max ? 'auto' : 'hidden';
  }
}

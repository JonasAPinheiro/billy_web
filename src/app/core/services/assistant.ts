import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, Subscription, map } from 'rxjs';
import { apiConfiguration } from '../configuration/api-configuration';
import { ApiResponse, apiErrorMessage, responseData } from '../models/api-response';
import {
  ASSISTANT_QUESTION_MAX_LENGTH,
  AssistantAnswer,
  AssistantHistoryItem,
  AssistantMessage,
  AssistantQuestion,
  BillyState,
} from '../models/assistant';
import { AuthenticatedApi } from './authenticated-api';
import { AuthenticationSessionStorage } from './authentication-session-storage';

const STORAGE_KEY = 'billy.assistant.conversation';
const HISTORY_LIMIT = 10;
const HISTORY_TEXT_LIMIT = 2000;
const HAPPY_MS = 1200;
const CONFUSED_MS = 1500;

interface StoredConversation {
  /** Dono da conversa: outro usuário na mesma aba não herda o chat. */
  usuarioId: string;
  messages: AssistantMessage[];
}

@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(AuthenticatedApi);
  private readonly sessions = inject(AuthenticationSessionStorage);
  private readonly baseUrl = apiConfiguration.baseUrl;

  private request?: Subscription;
  private reactionTimer?: ReturnType<typeof setTimeout>;

  readonly messages = signal<AssistantMessage[]>(this.restore());
  readonly pending = signal(false);
  readonly isOpen = signal(false);
  /** Reação rápida do mascote depois de uma resposta. */
  private readonly reaction = signal<'feliz' | 'confuso' | null>(null);

  /** Estado do mascote derivado da conversa (o `sono` fica por conta do widget). */
  readonly mascotState = computed<BillyState>(() => {
    if (this.pending()) return 'pensando';
    const reaction = this.reaction();
    if (reaction) return reaction;
    return this.isOpen() ? 'atento' : 'idle';
  });

  constructor() {
    effect(() => this.persist(this.messages()));
  }

  /** POST /assistente/perguntas */
  ask(pergunta: string, historico: AssistantHistoryItem[]): Observable<AssistantAnswer> {
    const body: AssistantQuestion = { pergunta, historico };
    return this.api
      .request((headers) =>
        this.http.post<ApiResponse<AssistantAnswer>>(`${this.baseUrl}/assistente/perguntas`, body, {
          headers,
        }),
      )
      .pipe(map(responseData));
  }

  send(text: string): void {
    const pergunta = text.trim().slice(0, ASSISTANT_QUESTION_MAX_LENGTH);
    if (!pergunta || this.pending()) return;

    const historico = this.history();
    this.append({ papel: 'usuario', texto: pergunta });
    this.dispatch(pergunta, historico);
  }

  /** Remove o balão de erro e reenvia a última pergunta do usuário. */
  retry(): void {
    if (this.pending()) return;

    const list = this.messages().filter((message) => message.papel !== 'erro');
    const lastIndex = list.map((message) => message.papel).lastIndexOf('usuario');
    if (lastIndex < 0) return;

    this.messages.set(list);
    this.dispatch(list[lastIndex].texto, this.history(list.slice(0, lastIndex)));
  }

  /** Nova conversa: cancela o que estiver pendente e limpa o histórico. */
  reset(): void {
    this.request?.unsubscribe();
    this.request = undefined;
    this.pending.set(false);
    this.setReaction(null);
    this.messages.set([]);
  }

  /** Logout: limpa tudo, inclusive o que estiver guardado na aba. */
  clear(): void {
    this.reset();
    this.isOpen.set(false);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // armazenamento indisponível: nada a limpar
    }
  }

  private dispatch(pergunta: string, historico: AssistantHistoryItem[]): void {
    this.pending.set(true);
    this.setReaction(null);

    this.request = this.ask(pergunta, historico).subscribe({
      next: (answer) => {
        this.pending.set(false);
        this.append({ papel: 'assistente', texto: answer.resposta, origem: answer.origem });
        this.setReaction(answer.origem === 'FAQ' ? 'confuso' : 'feliz');
      },
      error: (failure: unknown) => {
        this.pending.set(false);
        this.append({
          papel: 'erro',
          texto: apiErrorMessage(
            failure,
            'Não consegui falar com o servidor. Verifique sua conexão e tente de novo.',
          ),
        });
        this.setReaction('confuso');
      },
    });
  }

  /** Últimas mensagens da conversa, no formato aceito pela API. */
  private history(list = this.messages()): AssistantHistoryItem[] {
    return list
      .filter((message): message is AssistantMessage & { papel: 'usuario' | 'assistente' } =>
        message.papel !== 'erro',
      )
      .slice(-HISTORY_LIMIT)
      .map(({ papel, texto }) => ({ papel, texto: texto.slice(0, HISTORY_TEXT_LIMIT) }));
  }

  private append(message: Omit<AssistantMessage, 'id' | 'data'>): void {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.messages.update((list) => [...list, { ...message, id, data: new Date().toISOString() }]);
  }

  private setReaction(reaction: 'feliz' | 'confuso' | null): void {
    clearTimeout(this.reactionTimer);
    this.reaction.set(reaction);
    if (reaction) {
      this.reactionTimer = setTimeout(
        () => this.reaction.set(null),
        reaction === 'feliz' ? HAPPY_MS : CONFUSED_MS,
      );
    }
  }

  private persist(messages: AssistantMessage[]): void {
    const usuarioId = this.sessions.getSession()?.usuario.id;
    try {
      if (!usuarioId || messages.length === 0) {
        sessionStorage.removeItem(STORAGE_KEY);
        return;
      }
      const stored: StoredConversation = { usuarioId, messages };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // armazenamento cheio ou bloqueado: a conversa segue só em memória
    }
  }

  private restore(): AssistantMessage[] {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const stored = JSON.parse(raw) as Partial<StoredConversation> | null;
      const usuarioId = this.sessions.getSession()?.usuario.id;
      if (!stored || stored.usuarioId !== usuarioId || !Array.isArray(stored.messages)) return [];
      return stored.messages.filter(
        (message) => typeof message?.texto === 'string' && typeof message?.id === 'string',
      );
    } catch {
      return [];
    }
  }
}

/** Quem escreveu cada mensagem enviada no histórico para a API. */
export type AssistantRole = 'usuario' | 'assistente';

/** De onde veio a resposta: da IA ou de um trecho do manual (IA fora do ar). */
export type AssistantSource = 'IA' | 'FAQ';

export interface AssistantHistoryItem {
  papel: AssistantRole;
  texto: string;
}

/** Corpo de POST /assistente/perguntas. */
export interface AssistantQuestion {
  pergunta: string;
  historico?: AssistantHistoryItem[];
}

/** `data` da resposta de POST /assistente/perguntas. */
export interface AssistantAnswer {
  resposta: string;
  origem: AssistantSource;
  modelo: string | null;
}

/** Mensagem exibida no chat. `erro` só existe na tela e nunca vai para o histórico. */
export interface AssistantMessage {
  id: string;
  papel: AssistantRole | 'erro';
  texto: string;
  origem?: AssistantSource;
  /** ISO 8601 */
  data: string;
}

/** Estados visuais do mascote. */
export type BillyState = 'idle' | 'atento' | 'pensando' | 'feliz' | 'confuso' | 'sono';

export const ASSISTANT_QUESTION_MAX_LENGTH = 500;

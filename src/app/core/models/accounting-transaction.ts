export type EntrySide = 'DEBITO' | 'CREDITO';

export interface TransactionEntryInput {
  contaId: string;
  tipo: EntrySide;
  valor: string;
}

export interface TransactionInput {
  data: string;
  historico: string;
  documento: string | null;
  partidas: TransactionEntryInput[];
}

export interface TransactionEntry extends TransactionEntryInput {
  id: string;
  contaCodigo: string;
  contaNome: string;
}

export interface AccountingTransaction extends Omit<TransactionInput, 'partidas'> {
  id: string;
  numero: string;
  origem: string;
  estornado: boolean;
  partidas: TransactionEntry[];
}

export interface BookPeriod {
  dataInicio: string;
  dataFim: string;
  incluirEncerramento: boolean;
}

export interface BookPage<T> {
  data: T;
  page: number;
  totalPages: number;
}

export interface JournalReport {
  lancamentos: AccountingTransaction[];
  totais: { quantidadeLancamentos: number; debito: string; credito: string };
}

export interface LedgerBalance {
  valor: string;
  lado: 'DEVEDOR' | 'CREDOR' | 'ZERADO';
}

export interface LedgerMovement {
  data: string;
  lancamentoId: string;
  numero: string;
  historico: string;
  debito: string;
  credito: string;
  saldo: LedgerBalance;
}

export interface LedgerAccount {
  conta: { id: string; codigo: string; nome: string };
  saldoAnterior: LedgerBalance;
  movimentos: LedgerMovement[];
  saldoFinal: LedgerBalance;
}

export interface LedgerReport {
  contas: LedgerAccount[];
}

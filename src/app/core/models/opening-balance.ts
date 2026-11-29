export type OpeningBalanceSide = 'DEVEDOR' | 'CREDOR' | 'ZERADO';

export interface OpeningBalanceAccount {
  contaId: string;
  codigo: string;
  nome: string;
  tipo: string;
  natureza: string;
  ativa: boolean;
  saldo: {
    valor: string;
    lado: OpeningBalanceSide;
  };
}

export interface OpeningBalanceEntry {
  contaId: string;
  valor: string;
  lado: 'DEVEDOR' | 'CREDOR';
}

export interface OpeningBalance {
  exercicio: {
    id: string;
    nome: string;
    dataInicio: string;
  };
  lancamentoId: string | null;
  contas: OpeningBalanceAccount[];
  totais: {
    devedor: string;
    credor: string;
    diferenca: string;
  };
  conferido: boolean;
}

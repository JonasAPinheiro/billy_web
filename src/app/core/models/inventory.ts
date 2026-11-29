import { AccountingTransaction } from './accounting-transaction';

export interface StockItemRef {
  id: string;
  codigo: string;
  nome: string;
}

export interface StockProduct extends StockItemRef {
  unidade: string;
  precoVenda: string | null;
  estoqueMinimo: string;
  quantidadeAtual: string;
  custoMedioAtual: string;
  valorTotalAtual: string;
  ativo: boolean;
}

export type StockProductInput = Pick<
  StockProduct,
  'codigo' | 'nome' | 'unidade' | 'precoVenda' | 'estoqueMinimo'
> & { ativo?: boolean };

export type StockEntryType = 'COMPRA' | 'SALDO_INICIAL' | 'AJUSTE_ENTRADA';
export type StockMovementType = StockEntryType | 'VENDA' | 'AJUSTE_SAIDA';

interface StockMovementFields {
  produtoId: string;
  data: string;
  quantidade: string;
  contaContrapartidaId: string;
  documento: string | null;
  observacao: string | null;
}

export type StockMovementInput = StockMovementFields &
  (
    | { tipo: StockEntryType; custoUnitario: string }
    | { tipo: 'VENDA'; precoUnitario?: string }
    | { tipo: 'AJUSTE_SAIDA' }
  );

export interface StockMovement {
  id: string;
  data: string;
  tipo: StockMovementType;
  produto: StockItemRef | null;
  quantidade: string;
  custoUnitario: string;
  custoTotal: string;
  valorVenda: string | null;
  contaContrapartida: StockItemRef | null;
  documento: string | null;
  observacao: string | null;
  saldoQuantidadeApos: string;
  saldoValorApos: string;
  estornada: boolean;
  lancamentos: { principalId: string | null; custoId: string | null };
}

export interface StockMovementResult {
  movimentacao: StockMovement;
  lancamentos: AccountingTransaction[];
}

export interface StockReversalResult {
  movimentacao: StockMovement;
  lancamentosEstorno: AccountingTransaction[];
}

interface StockBalance {
  quantidade: string;
  valorTotal: string;
}

export interface StockPosition {
  dataBase: string;
  itens: (StockBalance & {
    produtoId: string;
    codigo: string;
    nome: string;
    unidade: string;
    custoMedio: string;
    abaixoDoMinimo: boolean;
  })[];
  totalGeral: string;
  conciliacao: {
    contaEstoques: { codigo: string; saldo: string } | null;
    diferenca: string;
    conciliado: boolean;
  };
}

interface KardexMovementValue {
  quantidade: string;
  custoUnitario: string;
  custoTotal: string;
}

export interface KardexReport {
  produto: StockItemRef;
  periodo: { dataInicio: string; dataFim: string };
  saldoInicial: StockBalance;
  saldoFinal: StockBalance & { custoMedio: string };
  movimentos: {
    id: string;
    data: string;
    tipo: StockMovementType;
    documento: string | null;
    entrada: KardexMovementValue | null;
    saida: KardexMovementValue | null;
    saldo: StockBalance & { custoMedio: string };
  }[];
  totais: {
    entradas: Omit<KardexMovementValue, 'custoUnitario'>;
    saidas: Omit<KardexMovementValue, 'custoUnitario'>;
  };
}

export interface ProductFilters {
  busca: string;
  ativo: '' | 'true' | 'false';
  abaixoDoMinimo: boolean;
  page: number;
}

export interface MovementFilters {
  produtoId: string;
  tipo: StockMovementType | '';
  dataInicio: string;
  dataFim: string;
  incluirEstornadas: boolean;
  page: number;
}

export interface InventoryPage<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
}

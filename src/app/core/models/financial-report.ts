import { BookPeriod, LedgerBalance } from './accounting-transaction';

export interface TrialBalanceFilters extends BookPeriod {
  incluirZeradas: boolean;
}

export interface BalanceSheetFilters {
  dataBase: string;
  incluirZerados: boolean;
}

interface PeriodReport {
  periodo: Pick<BookPeriod, 'dataInicio' | 'dataFim'>;
}

export interface TrialBalanceReport extends PeriodReport {
  contas: {
    contaId: string;
    codigo: string;
    nome: string;
    saldoAnterior: LedgerBalance;
    debito: string;
    credito: string;
    saldoAtual: LedgerBalance;
  }[];
  totais: {
    saldoAnteriorDevedor: string;
    saldoAnteriorCredor: string;
    debito: string;
    credito: string;
    saldoAtualDevedor: string;
    saldoAtualCredor: string;
  };
  conferido: boolean;
}

export interface BalanceSheetAccount {
  contaId: string | null;
  codigo: string | null;
  nome: string;
  valor: string;
  redutora: boolean;
}

interface BalanceSheetSection {
  total: string;
  grupos: { codigo: string; nome: string; total: string; contas: BalanceSheetAccount[] }[];
}

export interface BalanceSheetReport {
  dataBase: string;
  ativo: BalanceSheetSection;
  passivo: BalanceSheetSection;
  patrimonioLiquido: { total: string; contas: BalanceSheetAccount[] };
  totalPassivoMaisPatrimonioLiquido: string;
  conferido: boolean;
}

interface IncomeStatementLine {
  codigo: string;
  descricao: string;
  valor: string;
  percentualReceitaLiquida: string | null;
}

export interface IncomeStatementReport extends PeriodReport {
  linhas: (IncomeStatementLine &
    (
      | { tipo: 'GRUPO'; contas: { codigo: string; nome: string; valor: string }[] }
      | { tipo: 'SUBTOTAL' }
    ))[];
  resultadoLiquido: string;
  tipoResultado: 'LUCRO' | 'PREJUIZO' | 'NULO';
}

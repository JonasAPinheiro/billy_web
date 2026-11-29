export interface IncomeStatementAccount {
  codigo: string;
  nome: string;
  valor: string;
}

export interface IncomeStatementLine {
  codigo: string;
  descricao: string;
  tipo: 'GRUPO' | 'SUBTOTAL';
  valor: string;
  percentualReceitaLiquida: string | null;
  contas?: IncomeStatementAccount[];
}

export interface IncomeStatementReport {
  periodo: { dataInicio: string; dataFim: string };
  linhas: IncomeStatementLine[];
  resultadoLiquido: string;
  tipoResultado: string;
}

export interface BalanceSheetAccount {
  contaId: string | null;
  codigo: string | null;
  nome: string;
  valor: string;
  redutora: boolean;
}

export interface BalanceSheetGroup {
  codigo: string;
  nome: string;
  total: string;
  contas: BalanceSheetAccount[];
}

export interface BalanceSheetReport {
  dataBase: string;
  ativo: { total: string; grupos: BalanceSheetGroup[] };
  passivo: { total: string; grupos: BalanceSheetGroup[] };
  patrimonioLiquido: { total: string; contas: BalanceSheetAccount[] };
  totalPassivoMaisPatrimonioLiquido: string;
  conferido: boolean;
}

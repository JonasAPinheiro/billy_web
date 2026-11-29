export type FiscalYearStatus = 'ABERTO' | 'ENCERRADO';

export interface FiscalYear {
  id: string;
  nome: string;
  dataInicio: string;
  dataFim: string;
  status: FiscalYearStatus;
  encerradoEm: string | null;
}

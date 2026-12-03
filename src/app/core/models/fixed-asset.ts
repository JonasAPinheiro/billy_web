export type FixedAssetStatus = 'EM_USO' | 'BAIXADO';

export interface AccountSummary {
  id: string;
  codigo: string;
  nome: string;
}

export interface FixedAssetDisposal {
  data: string;
  valor: string;
  resultado: { tipo: 'GANHO' | 'PERDA' | 'NULO'; valor: string };
  lancamentoId: string | null;
}

export interface FixedAsset {
  id: string;
  codigo: string;
  nome: string;
  contaAtivo: AccountSummary | null;
  dataAquisicao: string;
  valorAquisicao: string;
  valorResidual: string;
  vidaUtilMeses: number | null;
  quotaMensal: string | null;
  depreciacaoAcumulada: string;
  valorContabil: string;
  status: FixedAssetStatus;
  baixa: FixedAssetDisposal | null;
  lancamentoAquisicaoId: string | null;
  criadoEm: string;
}

export interface FixedAssetPage {
  assets: FixedAsset[];
  page: number;
  totalPages: number;
  totalItems: number;
}

export interface FixedAssetInput {
  codigo: string;
  nome: string;
  contaAtivoId: string;
  dataAquisicao: string;
  valorAquisicao: string;
  valorResidual: string;
  vidaUtilMeses: number | null;
  contabilizarAquisicao?: boolean;
  contaContrapartidaId?: string | null;
}

export interface FixedAssetDisposalInput {
  dataBaixa: string;
  valorBaixa: string;
  contaContrapartidaId: string | null;
}

export interface FixedAssetReport {
  dataBase: string;
  itens: {
    ativoId: string;
    codigo: string;
    nome: string;
    conta: AccountSummary | null;
    dataAquisicao: string;
    valorAquisicao: string;
    depreciacaoAcumulada: string;
    valorContabil: string;
    status: FixedAssetStatus;
  }[];
  totais: { valorAquisicao: string; depreciacaoAcumulada: string; valorContabil: string };
  conciliacao: {
    saldoContasDeAtivo: string;
    saldoContasDeDepreciacao: string;
    diferenca: string;
    conciliado: boolean;
  };
}

export interface DepreciationInstallment {
  competencia: string;
  valor: string;
  depreciacaoAcumuladaApos: string;
  valorContabilApos: string;
  situacao: 'CONTABILIZADA' | 'PROJETADA';
}

export interface DepreciationPlan {
  ativo: {
    id: string;
    codigo: string;
    nome: string;
    valorAquisicao: string;
    valorResidual: string;
    vidaUtilMeses: number | null;
    quotaMensal: string | null;
  };
  resumo: {
    depreciacaoAcumulada: string;
    valorContabil: string;
    competenciasRealizadas: number;
    competenciasRestantes: number;
  };
  parcelas: DepreciationInstallment[];
}

export interface DepreciationItem {
  ativoId: string;
  codigo: string;
  nome: string;
  valor: string;
  depreciacaoAcumuladaApos: string;
  valorContabilApos: string;
}

export interface DepreciationSimulation {
  competencia: string;
  jaProcessada: boolean;
  itens: DepreciationItem[];
  totalDepreciacao: string;
  partidasPrevistas: { contaCodigo: string; contaNome: string; tipo: 'DEBITO' | 'CREDITO'; valor: string }[];
  /** Bens com meses anteriores ainda não depreciados (competências "AAAA-MM", em ordem). */
  pendentes?: { codigo: string; competencias: string[] }[];
}

export interface DepreciationProcessResult {
  competencia: string;
  totalDepreciacao: string;
  quantidadeAtivos: number;
  itens: DepreciationItem[];
  lancamento: { id: string; numero: string } | null;
}

export interface DepreciationPeriod {
  competencia: string;
  totalDepreciacao: string;
  quantidadeAtivos: number;
  lancamentoId: string;
}

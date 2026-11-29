export interface NewAccount {
  codigo: string;
  nome: string;
  tipo: string;
  subtipo?: string;
  natureza?: string;
  grupoDre?: string;
  funcaoSistema?: string;
}

export interface Account {
  id: string;
  codigo: string;
  nome: string;
  tipo: string;
  subtipo: string | null;
  natureza: string;
  grupoDre: string | null;
  funcaoSistema: string | null;
  ativa: boolean;
  possuiMovimento: boolean;
}

export type AccountUpdate = Partial<Omit<Account, 'id' | 'possuiMovimento'>>;

export interface AccountPage {
  accounts: Account[];
  page: number;
  totalPages: number;
}

export interface StandardPlanImportResult {
  criadas: number;
  jaExistentes: number;
}

export interface AccountOption {
  codigo: string;
  rotulo: string;
}

export interface AccountDomains {
  tiposConta: AccountOption[];
  subtiposConta: AccountOption[];
  naturezas: AccountOption[];
  gruposDre: AccountOption[];
  funcoesSistema: AccountOption[];
}

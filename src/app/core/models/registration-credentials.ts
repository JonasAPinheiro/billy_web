import { LoginCredentials } from './login-credentials';

export interface RegistrationCredentials extends LoginCredentials {
  nome: string;
  nomeEmpresa: string;
  usarPlanoPadrao: boolean;
}

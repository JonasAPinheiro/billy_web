import { AuthenticatedCompany } from './authenticated-company';
import { AuthenticatedUser } from './authenticated-user';

export interface AuthenticationTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface AuthenticatedSession extends AuthenticationTokens {
  usuario: AuthenticatedUser;
  empresa: AuthenticatedCompany;
}

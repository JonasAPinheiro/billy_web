import { AuthenticatedCompany } from './authenticated-company';
import { AuthenticatedUser } from './authenticated-user';

export interface AuthenticatedSession {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  usuario: AuthenticatedUser;
  empresa: AuthenticatedCompany;
}

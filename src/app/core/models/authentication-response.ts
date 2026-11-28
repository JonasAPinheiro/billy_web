import { AuthenticatedSession } from './authenticated-session';

export interface AuthenticationResponse {
  success: boolean;
  data: AuthenticatedSession | null;
  meta: {
    requestId: string;
    timestamp: string;
  };
  error: unknown | null;
}

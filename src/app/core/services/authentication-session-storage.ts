import { Injectable } from '@angular/core';
import { AuthenticatedSession } from '../models/authenticated-session';

@Injectable({ providedIn: 'root' })
export class AuthenticationSessionStorage {
  private readonly storageKey = 'billy.authentication-session';

  save(session: AuthenticatedSession): void {
    sessionStorage.setItem(this.storageKey, JSON.stringify(session));
  }

  clear(): void {
    sessionStorage.removeItem(this.storageKey);
  }

  getAccessToken(): string | null {
    return this.getSession()?.accessToken ?? null;
  }

  getSession(): AuthenticatedSession | null {
    const serializedSession = sessionStorage.getItem(this.storageKey);

    if (!serializedSession) {
      return null;
    }

    try {
      const session = JSON.parse(serializedSession) as AuthenticatedSession | null;
      if (
        typeof session?.accessToken === 'string' &&
        session.accessToken &&
        typeof session.refreshToken === 'string' &&
        session.refreshToken
      ) {
        return session;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }

    this.clear();
    return null;
  }
}

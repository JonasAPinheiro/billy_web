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

    return JSON.parse(serializedSession) as AuthenticatedSession;
  }
}

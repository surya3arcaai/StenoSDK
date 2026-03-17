import Store from 'electron-store';
import { AuthCredentials, AuthResponse, LicenseValidation, User } from '../shared/types';

const API_URL = process.env.STENOVAULT_API_URL || 'https://api.stenovault.com';

interface AuthStore {
  token: string | null;
  user: User | null;
}

const store = new Store<AuthStore>({
  name: 'auth',
  defaults: {
    token: null,
    user: null,
  },
});

/**
 * Authentication manager. Handles login, session persistence,
 * license validation, and token refresh.
 */
export class AuthManager {
  private token: string | null;
  private user: User | null;

  constructor() {
    this.token = store.get('token');
    this.user = store.get('user');
  }

  async login(credentials: AuthCredentials): Promise<AuthResponse> {
    // In dev mode, allow any credentials for testing
    const isDev = !require('electron').app.isPackaged;
    if (isDev) {
      const devUser: User = {
        id: 'dev-user-1',
        email: credentials.email,
        name: credentials.email.split('@')[0],
      };
      const devResponse: AuthResponse = {
        token: 'dev-token-' + Date.now(),
        user: devUser,
      };
      this.token = devResponse.token;
      this.user = devResponse.user;
      store.set('token', devResponse.token);
      store.set('user', devResponse.user);
      return devResponse;
    }

    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Login failed' }));
      throw new Error(error.message || `Login failed with status ${response.status}`);
    }

    const data: AuthResponse = await response.json();
    this.token = data.token;
    this.user = data.user;

    store.set('token', data.token);
    store.set('user', data.user);

    return data;
  }

  async validateLicense(): Promise<LicenseValidation> {
    if (!this.token) {
      throw new Error('No auth token. Please login first.');
    }

    // In dev mode, always validate
    const isDev = !require('electron').app.isPackaged;
    if (isDev) {
      return { valid: true, user: this.user!, license: { type: 'dev', expiresAt: '2099-12-31' } };
    }

    const response = await fetch(`${API_URL}/auth/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
    });

    if (response.status === 401) {
      this.logout();
      throw new Error('Session expired. Please login again.');
    }

    if (!response.ok) {
      throw new Error('License validation failed');
    }

    const data: LicenseValidation = await response.json();

    if (!data.valid) {
      throw new Error('Invalid or expired license');
    }

    return data;
  }

  logout(): void {
    this.token = null;
    this.user = null;
    store.delete('token');
    store.delete('user');
  }

  getToken(): string | null {
    return this.token;
  }

  getUser(): User | null {
    return this.user;
  }

  isLoggedIn(): boolean {
    return this.token !== null && this.user !== null;
  }

  async getSession(): Promise<{ token: string; user: User } | null> {
    if (!this.token || !this.user) return null;

    try {
      await this.validateLicense();
      return { token: this.token, user: this.user };
    } catch {
      return null;
    }
  }
}

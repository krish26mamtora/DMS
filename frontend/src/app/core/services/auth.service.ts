import { HttpClient } from "@angular/common/http";
import { inject, Injectable, signal } from "@angular/core";
import { Observable, map, tap } from "rxjs";
import { API_BASE_URL } from "../config/api.config";

export interface AuthUser {
  id: number;
  email: string;
  role: "ADMIN" | "USER";
  status: "ACTIVE" | "INACTIVE";
}

export interface Credentials {
  email: string;
  password: string;
}

interface AuthResponse {
  success: boolean;
  data: {
    user: AuthUser;
    token: string;
  };
}

interface CurrentUserResponse {
  success: boolean;
  data: {
    user: AuthUser;
  };
}

const TOKEN_STORAGE_KEY = "dms.auth.token";

@Injectable({ providedIn: "root" })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly currentUser = signal<AuthUser | null>(null);

  get token(): string | null {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  }

  get isAuthenticated(): boolean {
    return Boolean(this.token);
  }

  login(credentials: Credentials): Observable<AuthUser> {
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/auth/login`, credentials)
      .pipe(
        tap((response) => this.saveSession(response.data)),
        map((response) => response.data.user),
      );
  }

  register(credentials: Credentials): Observable<AuthUser> {
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/auth/register`, credentials)
      .pipe(
        tap((response) => this.saveSession(response.data)),
        map((response) => response.data.user),
      );
  }

  getCurrentUser(): Observable<AuthUser> {
    return this.http
      .get<CurrentUserResponse>(`${API_BASE_URL}/auth/me`)
      .pipe(
        tap((response) => this.currentUser.set(response.data.user)),
        map((response) => response.data.user),
      );
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    this.currentUser.set(null);
  }

  private saveSession(session: AuthResponse["data"]): void {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, session.token);
    this.currentUser.set(session.user);
  }
}

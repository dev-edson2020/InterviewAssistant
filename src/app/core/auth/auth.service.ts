import { DOCUMENT, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { AuthChangeEvent, createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { InterviewDataService } from '../services/interview-data.service';
import { LOAD_AUTH_CONFIG } from './auth-config';

type AuthStatus = 'starting' | 'unavailable' | 'signed-out' | 'signed-in' | 'recovery';
const storageKey = 'interview-assistant-auth';
const recoveryKey = 'interview-assistant-recovery';

type ClientFactory = (...args: Parameters<typeof createClient>) => SupabaseClient | Promise<SupabaseClient>;
export const CREATE_SUPABASE_CLIENT = new InjectionToken<ClientFactory>('CREATE_SUPABASE_CLIENT', {
  providedIn: 'root',
  factory: () => async (...args) => (await import('@supabase/supabase-js')).createClient(...args),
});

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly data = inject(InterviewDataService);
  private readonly loadConfig = inject(LOAD_AUTH_CONFIG);
  private readonly createClient = inject(CREATE_SUPABASE_CLIENT);
  private readonly state = signal<AuthStatus>('starting');
  private client?: SupabaseClient;
  private initialization?: Promise<void>;
  private session: Session | null = null;
  private rejectedRestoredSession?: string;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private explicitLogout = false;

  readonly status = this.state.asReadonly();

  initialize(): Promise<void> {
    return (this.initialization ??= this.connect());
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.configuredClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signUp(email: string, password: string): Promise<boolean> {
    const { data, error } = await this.configuredClient.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: this.callbackUrl },
    });
    if (error) throw error;
    return !!data.session;
  }

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await this.configuredClient.auth.resetPasswordForEmail(email, {
      redirectTo: this.callbackUrl,
    });
    if (error) throw error;
  }

  async completeCallback(code: string): Promise<boolean> {
    const { error } = await this.configuredClient.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return this.status() === 'recovery';
  }

  async resetPassword(password: string): Promise<void> {
    if (this.status() !== 'recovery') throw new Error('Sessão de recuperação indisponível.');
    const { error } = await this.configuredClient.auth.updateUser({ password });
    if (error) throw error;
    await this.signOut();
  }

  async signOut(): Promise<void> {
    this.explicitLogout = true;
    try {
      const { error } = await this.configuredClient.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } finally {
      this.explicitLogout = false;
    }
  }

  navigationTarget(value: string | null): string {
    const path = this.routePath(value ?? '');
    return value && path !== '/' && this.isPrivatePath(path) ? value : '/';
  }

  private routePath(url: string): string {
    return url.split(/[?#]/, 1)[0].replace(/;[^/]*/g, '');
  }

  private isPrivatePath(path: string): boolean {
    return path === '/' || path === '/preparations' || path === '/configuracoes' || /^\/preparations\/[^/]+\/responses(?:\/new|\/[^/]+\/edit)?$/.test(path);
  }

  private get configuredClient(): SupabaseClient {
    if (!this.client || this.status() === 'unavailable') {
      throw new Error('Autenticação indisponível.');
    }
    return this.client;
  }

  private get callbackUrl(): string {
    return new URL('auth/callback', this.document.baseURI).href;
  }

  private get recoveryStorage(): Storage | undefined {
    return this.document.defaultView?.localStorage;
  }

  private async connect(): Promise<void> {
    try {
      const config = await this.loadConfig();
      const client = await this.createClient(config.supabaseUrl, config.publishableKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
          storageKey,
        },
      });
      this.client = client;
      let signedOutDuringRestore = false;
      client.auth.onAuthStateChange((event, session) => {
        if (this.status() === 'starting') {
          if (event === 'SIGNED_OUT') signedOutDuringRestore = true;
          return;
        }
        if (event === 'INITIAL_SESSION') return;
        if (session && this.rejectedRestoredSession === (this.sessionId(session) ?? session.refresh_token)) return;
        if (event === 'TOKEN_REFRESHED' && !this.session) return;
        this.acceptSession(event, session);
      });
      const { data, error } = await client.auth.getSession();
      const restored = error ? null : data.session;
      if (!restored) {
        this.acceptSession('INITIAL_SESSION', null);
        return;
      }

      // A cached session must not unlock private routes until Auth validates its user.
      const verified = await client.auth.getUser(restored.access_token);
      const valid = !signedOutDuringRestore && !verified.error &&
        verified.data.user?.id === restored.user.id;
      if (!valid) this.rejectedRestoredSession = this.sessionId(restored) ?? restored.refresh_token;
      this.acceptSession('INITIAL_SESSION', valid ? restored : null);
    } catch {
      this.state.set('unavailable');
    }
  }

  private acceptSession(event: AuthChangeEvent, session: Session | null): void {
    const oldUser = this.session?.user.id;
    const user = session?.user.id;
    const previousStatus = this.status();
    const previousSessionId = this.sessionId(this.session);
    const sessionId = this.sessionId(session);
    const changedSession = oldUser !== user || (!!previousSessionId && previousSessionId !== sessionId);
    const path = this.routePath(this.router.url);
    if (changedSession || event === 'SIGNED_OUT') this.data.resetSessionData();

    if (event === 'PASSWORD_RECOVERY' && sessionId) {
      this.recoveryStorage?.setItem(recoveryKey, sessionId);
    } else if (!session && previousSessionId &&
               this.recoveryStorage?.getItem(recoveryKey) === previousSessionId) {
      this.recoveryStorage?.removeItem(recoveryKey);
    }

    this.session = session;
    this.scheduleExpiry(session);
    if (session) {
      const recovery = event === 'PASSWORD_RECOVERY' ||
        (!!sessionId && this.recoveryStorage?.getItem(recoveryKey) === sessionId);
      this.state.set(recovery ? 'recovery' : 'signed-in');
      if (recovery) this.data.resetSessionData();
      else if (this.client) this.data.activateSession(this.client, session.user.id, session.access_token);
      if (recovery && this.isPrivatePath(path)) {
        void this.router.navigate(['/redefinir-senha'], { replaceUrl: true });
      } else if (changedSession && previousStatus === 'signed-in' && this.isPrivatePath(path)) {
        // Leave the old component tree so selected cards and unsaved form text are discarded.
        void this.router.navigate(['/login'], { replaceUrl: true });
      }
      return;
    }

    this.state.set('signed-out');
    if (previousStatus === 'signed-in' && this.isPrivatePath(path)) {
      const expired = this.explicitLogout ? undefined : '1';
      void this.router.navigate(['/login'], {
        queryParams: expired ? { expirada: expired } : undefined,
        replaceUrl: true,
      });
    } else if (previousStatus === 'recovery' && path === '/redefinir-senha' && !this.explicitLogout) {
      void this.router.navigate(['/recuperar-senha'], { replaceUrl: true });
    }
  }

  private sessionId(session: Session | null): string | undefined {
    const payload = session?.access_token.split('.')[1];
    if (!payload) return undefined;
    try {
      // The SDK validates the session. This claim correlates the recovery UI across tabs.
      const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      return typeof claims.session_id === 'string' ? claims.session_id : undefined;
    } catch {
      return undefined;
    }
  }

  private scheduleExpiry(session: Session | null): void {
    clearTimeout(this.expiryTimer);
    if (session?.expires_at) {
      const remaining = session.expires_at * 1000 - Date.now();
      this.expiryTimer = setTimeout(() => void this.checkExpiry(session), Math.max(remaining, 0));
    }
  }

  private async checkExpiry(expected: Session): Promise<void> {
    if (this.session !== expected) return;
    try {
      const { data, error } = await this.configuredClient.auth.getSession();
      if (this.session !== expected) return;
      if (error || !data.session?.expires_at || data.session.expires_at * 1000 <= Date.now()) {
        this.acceptSession('INITIAL_SESSION', null);
      } else {
        this.acceptSession('TOKEN_REFRESHED', data.session);
      }
    } catch {
      if (this.session === expected) this.acceptSession('INITIAL_SESSION', null);
    }
  }
}

export function authErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && '__isAuthError' in error &&
      error.__isAuthError === true && 'status' in error && error.status === 429) {
    return 'Limite de tentativas atingido. Aguarde antes de tentar novamente.';
  }
  return fallback;
}

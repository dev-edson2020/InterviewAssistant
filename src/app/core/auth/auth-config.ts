import { DOCUMENT, inject, InjectionToken } from '@angular/core';

const projectUrl = 'https://bvhoxbqroxqvslbibdvr.supabase.co';

interface AuthConfig {
  supabaseUrl: string;
  publishableKey: string;
}

export function parseAuthConfig(value: unknown): AuthConfig {
  const config = value as Partial<AuthConfig> | null;
  if (
    typeof config?.supabaseUrl !== 'string' ||
    config.supabaseUrl.replace(/\/$/, '') !== projectUrl ||
    typeof config.publishableKey !== 'string' ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey) ||
    config.publishableKey === 'sb_publishable_REPLACE_ME'
  ) {
    throw new Error('Configuração pública de autenticação inválida.');
  }

  return { supabaseUrl: projectUrl, publishableKey: config.publishableKey };
}

export const LOAD_AUTH_CONFIG = new InjectionToken<() => Promise<AuthConfig>>('LOAD_AUTH_CONFIG', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT);
    return async () => {
      const response = await fetch(new URL('auth-config.local.json', document.baseURI), {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('Configuração pública de autenticação indisponível.');
      return parseAuthConfig(await response.json());
    };
  },
});

import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { InterviewDataService } from '../services/interview-data.service';
import { LOAD_AUTH_CONFIG, parseAuthConfig } from './auth-config';
import { AuthService, CREATE_SUPABASE_CLIENT } from './auth.service';

const url = 'https://bvhoxbqroxqvslbibdvr.supabase.co';

describe('AuthService', () => {
  let service: AuthService;
  let data: InterviewDataService;
  let emit: (event: AuthChangeEvent, session: Session | null) => void;
  const createClient = vi.fn();
  const navigate = vi.fn();
  const sdk = {
    onAuthStateChange: vi.fn(),
    getSession: vi.fn(),
    getUser: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    exchangeCodeForSession: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
  };

  function session(id: string, seconds = 120): Session {
    const now = Math.floor(Date.now() / 1000);
    return {
      access_token: `header.${btoa(JSON.stringify({ session_id: id }))}.signature`,
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: seconds,
      expires_at: now + seconds,
      user: { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    localStorage.clear();
    sdk.onAuthStateChange.mockImplementation((callback) => { emit = callback; });
    sdk.getSession.mockResolvedValue({ data: { session: null }, error: null });
    sdk.getUser.mockResolvedValue({ data: { user: null }, error: null });
    sdk.signOut.mockImplementation(async () => {
      emit('SIGNED_OUT', null);
      return { error: null };
    });
    createClient.mockReturnValue({ auth: sdk });
    TestBed.configureTestingModule({
      providers: [
        { provide: LOAD_AUTH_CONFIG, useValue: async () => ({ supabaseUrl: url, publishableKey: 'sb_publishable_test' }) },
        { provide: CREATE_SUPABASE_CLIENT, useValue: createClient },
        { provide: Router, useValue: { url: '/', navigate } },
      ],
    });
    service = TestBed.inject(AuthService);
    data = TestBed.inject(InterviewDataService);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('validates the exact project URL and rejects privileged keys and example values', () => {
    expect(parseAuthConfig({ supabaseUrl: url, publishableKey: 'sb_publishable_test' }).supabaseUrl).toBe(url);
    expect(() => parseAuthConfig({ supabaseUrl: url, publishableKey: 'sb_secret_test' })).toThrow();
    expect(() => parseAuthConfig({ supabaseUrl: url, publishableKey: 'sb_publishable_REPLACE_ME' })).toThrow();
    expect(() => parseAuthConfig({ supabaseUrl: 'https://other.supabase.co', publishableKey: 'sb_publishable_test' })).toThrow();
  });

  it('restores a persisted session and explicitly enables PKCE, persistence and renewal', async () => {
    const saved = session('A');
    sdk.getSession.mockResolvedValue({ data: { session: saved }, error: null });
    sdk.getUser.mockResolvedValue({ data: { user: saved.user }, error: null });
    await service.initialize();
    expect(service.status()).toBe('signed-in');
    expect(sdk.getUser).toHaveBeenCalledWith(saved.access_token);
    expect(createClient).toHaveBeenCalledWith(url, 'sb_publishable_test', {
      auth: expect.objectContaining({
        flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true,
      }),
    });
  });

  it('keeps a cached session out of private routes when Supabase rejects it', async () => {
    const saved = session('A');
    sdk.getSession.mockImplementation(async () => {
      emit('INITIAL_SESSION', saved);
      expect(service.status()).toBe('starting');
      return { data: { session: saved }, error: null };
    });
    sdk.getUser.mockImplementation(async () => {
      expect(service.status()).toBe('starting');
      return { data: { user: null }, error: new Error('Session rejected') };
    });
    await service.initialize();
    emit('TOKEN_REFRESHED', saved);
    emit('SIGNED_IN', saved);
    expect(service.status()).toBe('signed-out');
  });

  it('registers, sends the recovery link and logs in with the hosted SDK', async () => {
    await service.initialize();
    sdk.signUp.mockResolvedValue({ data: { session: null }, error: null });
    sdk.resetPasswordForEmail.mockResolvedValue({ error: null });
    sdk.signInWithPassword.mockResolvedValue({ error: null });
    expect(await service.signUp('a@example.test', 'password')).toBe(false);
    expect(sdk.signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback$/) },
    }));
    await service.requestPasswordReset('a@example.test');
    expect(sdk.resetPasswordForEmail).toHaveBeenCalledWith('a@example.test', {
      redirectTo: expect.stringMatching(/\/auth\/callback$/),
    });
    await service.signIn('a@example.test', 'password');
    expect(sdk.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.test', password: 'password' });
  });

  it('distinguishes confirmation from recovery and ends the recovery session after reset', async () => {
    await service.initialize();
    await expect(service.resetPassword('new password')).rejects.toThrow();
    sdk.exchangeCodeForSession.mockImplementation(async (code: string) => {
      const recovery = code === 'reset-code';
      emit(recovery ? 'PASSWORD_RECOVERY' : 'SIGNED_IN', session('A'));
      return { data: { redirectType: recovery ? 'recovery' : null }, error: null };
    });
    expect(await service.completeCallback('signup-code')).toBe(false);
    expect(service.status()).toBe('signed-in');
    expect(await service.completeCallback('reset-code')).toBe(true);
    expect(service.status()).toBe('recovery');
    sdk.updateUser.mockResolvedValue({ error: null });
    await service.resetPassword('new password');
    expect(sdk.updateUser).toHaveBeenCalledWith({ password: 'new password' });
    expect(sdk.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(service.status()).toBe('signed-out');
  });

  it('preserves data on token renewal and clears it on account change or logout', async () => {
    await service.initialize();
    emit('SIGNED_IN', session('A'));
    const demo = data.getResponses('angular')[0];
    await data.saveResponse('angular', { ...demo, title: 'Alteração de A' },
      { response: demo, updatedAt: null });
    emit('TOKEN_REFRESHED', session('A'));
    expect(data.getResponse('angular', demo.id)?.title).toBe('Alteração de A');
    emit('SIGNED_IN', session('B'));
    expect(data.getResponse('angular', demo.id)?.title).toBe(demo.title);
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    await data.saveResponse('angular', { ...demo, title: 'Alteração de B' },
      { response: demo, updatedAt: null });
    await service.signOut();
    expect(data.getResponse('angular', demo.id)?.title).toBe(demo.title);
    expect(service.status()).toBe('signed-out');
    expect(navigate).toHaveBeenLastCalledWith(['/login'], { queryParams: undefined, replaceUrl: true });
  });

  it('clears private state and requests login when an expired session cannot be renewed', async () => {
    await service.initialize();
    emit('SIGNED_IN', session('A', 2));
    const demo = data.getResponses('angular')[0];
    await data.saveResponse('angular', { ...demo, title: 'Alteração antes da expiração' },
      { response: demo, updatedAt: null });
    sdk.getSession.mockResolvedValue({ data: { session: null }, error: new Error('expired') });
    await vi.advanceTimersByTimeAsync(2001);
    expect(service.status()).toBe('signed-out');
    expect(data.getResponse('angular', demo.id)?.title).toBe(demo.title);
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.objectContaining({
      queryParams: { expirada: '1' },
    }));
  });

  it('rejects external and unrelated post-login redirects', () => {
    expect(service.navigationTarget('//example.test')).toBe('/');
    expect(service.navigationTarget('/auth/callback')).toBe('/');
    expect(service.navigationTarget('/preparations/angular/responses/java/edit')).toBe('/preparations/angular/responses/java/edit');
    expect(service.navigationTarget('/preparations')).toBe('/preparations');
    expect(service.navigationTarget('/preparations/lista/responses')).toBe('/preparations/lista/responses');
  });

  it('treats the preparations list as private on account change and logout', async () => {
    Object.defineProperty(TestBed.inject(Router), 'url', { value: '/preparations' });
    await service.initialize();
    emit('SIGNED_IN', session('A'));
    navigate.mockClear();
    emit('SIGNED_IN', session('B'));
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    navigate.mockClear();
    await service.signOut();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: undefined, replaceUrl: true });
  });

  it('redirects an expired session and recovery session away from the preparations list', async () => {
    Object.defineProperty(TestBed.inject(Router), 'url', { value: '/preparations' });
    await service.initialize();
    emit('SIGNED_IN', session('A', 2));
    sdk.getSession.mockResolvedValue({ data: { session: null }, error: new Error('expired') });
    await vi.advanceTimersByTimeAsync(2001);
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.objectContaining({ queryParams: { expirada: '1' } }));
    navigate.mockClear();
    emit('PASSWORD_RECOVERY', session('A'));
    expect(navigate).toHaveBeenCalledWith(['/redefinir-senha'], { replaceUrl: true });
  });
});

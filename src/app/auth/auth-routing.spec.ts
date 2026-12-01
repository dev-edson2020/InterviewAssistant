import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { AuthService } from '../core/auth/auth.service';

describe('authentication through the application routes', () => {
  let fixture: ComponentFixture<App>;
  let router: Router;
  const status = signal('signed-out');
  const initialize = vi.fn();
  const signIn = vi.fn();
  const signOut = vi.fn();

  function heading(): string | undefined {
    return fixture.nativeElement.querySelector('main h1')?.textContent?.trim();
  }

  async function navigate(path: string): Promise<void> {
    await router.navigateByUrl(path);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function submitLogin(): Promise<void> {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    for (const [name, value] of [['email', 'conta@example.test'], ['password', 'senha-teste']]) {
      const field = form.querySelector(`input[name="${name}"]`) as HTMLInputElement;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    status.set('signed-out');
    initialize.mockReset().mockResolvedValue(undefined);
    signIn.mockReset().mockImplementation(async () => { status.set('signed-in'); });
    signOut.mockReset().mockImplementation(async () => {
      status.set('signed-out');
      await router.navigateByUrl('/login');
    });
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: { status, initialize, signIn, signOut, navigationTarget: (target: string | null) => target ?? '/' },
        },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
  });

  it('opens login from the root and blocks every registered private route without a session', async () => {
    for (const path of [
      '/',
      '/preparations',
      '/preparations/lista/responses',
      '/preparations/angular/responses',
      '/preparations/angular/responses/new',
      '/preparations/angular/responses/angular/edit',
    ]) {
      await navigate(path);
      expect(router.url).toBe('/login');
      expect(heading()).toBe('Entrar');
    }
    expect(fixture.nativeElement.querySelector('a[href="/cadastro"]')?.textContent).toContain('Criar conta');
    expect(fixture.nativeElement.querySelector('a[href="/recuperar-senha"]')?.textContent).toContain('Esqueci a senha');
  });

  it('waits for session restoration before rendering Preparações', async () => {
    status.set('starting');
    let finishRestore!: () => void;
    initialize.mockReturnValue(new Promise<void>((resolve) => { finishRestore = resolve; }));
    const pending = router.navigateByUrl('/');
    await vi.waitFor(() => expect(initialize).toHaveBeenCalled());
    expect(heading()).toBeUndefined();

    status.set('signed-in');
    finishRestore();
    await pending;
    fixture.detectChanges();
    expect(router.url).toBe('/preparations');
    expect(heading()).toBe('Preparações');
    expect(fixture.nativeElement.querySelector('app-preparations')).not.toBeNull();
  });

  it('opens Preparações after login and exposes logout', async () => {
    await navigate('/login?retornar=%2Fpreparations%2Fangular%2Fresponses');
    await submitLogin();
    expect(signIn).toHaveBeenCalledWith('conta@example.test', 'senha-teste');
    expect(router.url).toBe('/preparations');
    expect(fixture.nativeElement.querySelector('app-preparations')).not.toBeNull();
    await navigate('/preparations');
    expect(router.url).toBe('/preparations');
    expect(heading()).toBe('Preparações');
    expect(fixture.nativeElement.querySelectorAll('.preparation-grid')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.preparation-grid [data-preparation="angular"]')).not.toBeNull();
    await navigate('/preparations/lista/responses');
    expect(router.url).toBe('/preparations');
    expect(heading()).toBe('Prepara\u00e7\u00f5es');

    const avatar = fixture.nativeElement.querySelector('app-header button[aria-label="Conta"]') as HTMLButtonElement;
    avatar.click();
    fixture.detectChanges();
    const logout = fixture.nativeElement.querySelector('.app-header__menu button') as HTMLButtonElement;
    expect(logout.textContent?.trim()).toBe('Sair da conta');
    logout.click();
    fixture.detectChanges();
    expect(signOut).not.toHaveBeenCalled();
    const confirmLogout = fixture.nativeElement.querySelector('[aria-labelledby="logout-title"] .button--primary') as HTMLButtonElement;
    confirmLogout.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(signOut).toHaveBeenCalledOnce();
    expect(heading()).toBe('Entrar');
    expect(router.url).toBe('/login');
    await submitLogin();
    expect(router.url).toBe('/preparations');
  });

  it('returns to a private route explicitly requested before login', async () => {
    await navigate('/preparations/angular/responses');
    expect(router.url).toBe('/login');
    await submitLogin();
    expect(router.url).toBe('/preparations/angular/responses');
    expect(heading()).toBe('Angular');
  });

  it('keeps the requested route when an active session is restored on opening the app', async () => {
    status.set('starting');
    initialize.mockImplementation(async () => { status.set('signed-in'); });
    await navigate('/preparations/angular/responses');
    expect(router.url).toBe('/preparations/angular/responses');
    expect(heading()).toBe('Angular');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('uses the original account form when a recovery session opens the reset route', async () => {
    status.set('recovery');
    await navigate('/redefinir-senha');
    expect(heading()).toBe('Redefinir senha');
    expect(fixture.nativeElement.querySelector('.auth-panel .auth-form input[name="password"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.auth-panel .auth-form input[name="confirmation"]')).not.toBeNull();
  });
});

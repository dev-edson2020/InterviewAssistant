import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RedirectCommand, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { requireAuth, requireRecovery } from './auth.guard';
import { AuthService } from './auth.service';

describe('authentication guards', () => {
  const status = signal('signed-out');
  const initialize = vi.fn().mockResolvedValue(undefined);
  const state = { url: '/preparations/angular/responses' } as RouterStateSnapshot;
  const route = {} as ActivatedRouteSnapshot;

  beforeEach(() => {
    status.set('signed-out');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { status, initialize } }],
    });
  });

  it('blocks a private route without an authenticated session', async () => {
    const result = await TestBed.runInInjectionContext(() => requireAuth(route, state));
    expect(initialize).toHaveBeenCalled();
    expect(result).toBeInstanceOf(RedirectCommand);
    const redirect = result as RedirectCommand;
    expect(TestBed.inject(Router).serializeUrl(redirect.redirectTo)).toBe('/login');
    expect(redirect.navigationBehaviorOptions?.state).toEqual({ protectedReturnTo: state.url });
  });

  it('allows private routes only after authentication and reserves reset for recovery', async () => {
    const router = TestBed.inject(Router);
    status.set('signed-in');
    expect(await TestBed.runInInjectionContext(() => requireAuth(route, state))).toBe(true);
    const reset = await TestBed.runInInjectionContext(() => requireRecovery(route, state));
    expect(router.serializeUrl(reset as UrlTree)).toBe('/recuperar-senha');

    status.set('recovery');
    expect(await TestBed.runInInjectionContext(() => requireRecovery(route, state))).toBe(true);
    const privateRoute = await TestBed.runInInjectionContext(() => requireAuth(route, state));
    expect(router.serializeUrl(privateRoute as UrlTree)).toBe('/redefinir-senha');
  });
});

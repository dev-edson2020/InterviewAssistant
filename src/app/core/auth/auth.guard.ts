import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const requireAuth: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();

  if (auth.status() === 'signed-in') return true;
  if (auth.status() === 'recovery') return router.createUrlTree(['/redefinir-senha']);
  const protectedPath = state.url.split(/[?#]/, 1)[0];
  const login = router.createUrlTree(['/login']);
  return protectedPath === '/' ? login : new RedirectCommand(login, {
    state: { protectedReturnTo: state.url },
  });
};

export const requireRecovery: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();
  return auth.status() === 'recovery' || router.createUrlTree(['/recuperar-senha']);
};

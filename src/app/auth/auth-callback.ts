import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'app-auth-callback',
  template: '<main id="main-content"><p role="status">Verificando o link de autenticação…</p></main>',
})
export class AuthCallback implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const code = params.get('code');

    try {
      if (!code || params.has('error')) throw new Error('Link indisponível.');
      await this.auth.initialize();
      const recovery = await this.auth.completeCallback(code);
      await this.router.navigateByUrl(recovery ? '/redefinir-senha' : '/', { replaceUrl: true });
    } catch {
      await this.router.navigate(['/login'], {
        queryParams: { linkInvalido: '1' },
        replaceUrl: true,
      });
    }
  }
}

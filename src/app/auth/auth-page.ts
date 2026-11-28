import { Location } from '@angular/common';
import { Component, ElementRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../core/auth/auth.service';
import { NoticeComponent } from '../shared/notice.component';

const pages = {
  login: { title: 'Entrar', action: 'Entrar', error: 'Não foi possível entrar. Confira o e-mail, a senha e a confirmação da conta.' },
  signup: { title: 'Criar conta', action: 'Criar conta', error: 'Não foi possível criar a conta. Confira os dados e tente novamente.' },
  request: { title: 'Recuperar senha', action: 'Enviar link', error: 'Não foi possível enviar o link. Tente novamente.' },
  reset: { title: 'Redefinir senha', action: 'Salvar nova senha', error: 'Não foi possível redefinir a senha. Solicite um novo link se a sessão expirou.' },
};

@Component({
  selector: 'app-auth-page',
  imports: [FormsModule, RouterLink, NoticeComponent],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly element = inject(ElementRef<HTMLElement>);
  protected readonly auth = inject(AuthService);
  protected readonly mode = this.route.snapshot.data['authMode'] as keyof typeof pages;
  protected readonly page = pages[this.mode];
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected email = '';
  protected password = '';
  protected confirmation = '';

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.has('expirada')) this.notice.set('Sua sessão terminou. Entre novamente.');
    if (params.has('senhaAtualizada')) this.notice.set('Senha alterada. Entre com sua nova senha.');
    if (params.has('linkInvalido')) {
      this.error.set('O link é inválido ou expirou. Abra o e-mail no navegador usado para fazer a solicitação.');
    }
    void this.auth.initialize().then(() => {
      if (this.mode !== 'reset' && this.auth.status() === 'recovery') {
        void this.router.navigateByUrl('/redefinir-senha', { replaceUrl: true });
      } else if (this.mode === 'login' && !params.has('linkInvalido') && this.auth.status() === 'signed-in') {
        void this.enter(null);
      }
    });
  }

  protected async submit(form: NgForm): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    this.notice.set('');
    form.control.markAllAsTouched();
    const invalidEmail = this.mode !== 'reset' && (!this.email.trim() || !!form.controls['email']?.invalid);
    const invalidPassword = this.mode !== 'request' && (!this.password.trim() || !!form.controls['password']?.invalid);
    const invalidConfirmation = this.mode === 'reset' && (!this.confirmation.trim() || this.password !== this.confirmation);
    if (invalidEmail || invalidPassword || invalidConfirmation) {
      const name = invalidEmail ? 'email' : invalidPassword ? 'password' : 'confirmation';
      const input = (this.element.nativeElement as HTMLElement).querySelector<HTMLElement>(`[name="${name}"]`);
      input?.focus(); input?.scrollIntoView?.({ block: 'center' });
      return;
    }
    if (this.mode === 'reset' && this.password !== this.confirmation) {
      this.error.set('As senhas precisam ser iguais.');
      return;
    }

    this.busy.set(true);
    try {
      switch (this.mode) {
        case 'login': {
          const destination = this.protectedReturnTo();
          await this.auth.signIn(this.email.trim(), this.password);
          await this.enter(destination);
          break;
        }
        case 'signup':
          if (await this.auth.signUp(this.email.trim(), this.password)) {
            await this.enter(null);
          } else {
            this.notice.set('Confira seu e-mail para confirmar a conta. Abra o link neste navegador.');
          }
          break;
        case 'request':
          await this.auth.requestPasswordReset(this.email.trim());
          this.notice.set('Se houver uma conta para esse e-mail, você receberá um link. Abra-o neste navegador.');
          break;
        case 'reset':
          await this.auth.resetPassword(this.password);
          await this.router.navigate(['/login'], {
            queryParams: { senhaAtualizada: '1' },
            replaceUrl: true,
          });
          break;
      }
    } catch (error) {
      this.error.set(authErrorMessage(error, this.page.error));
    } finally {
      this.busy.set(false);
    }
  }

  private async enter(returnTo: string | null): Promise<void> {
    await this.router.navigateByUrl(this.auth.navigationTarget(returnTo), { replaceUrl: true });
  }

  private protectedReturnTo(): string | null {
    const state = this.location.getState() as { protectedReturnTo?: unknown } | null;
    const target = state?.protectedReturnTo;
    return typeof target === 'string' ? target : null;
  }
}

import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { Router } from '@angular/router';
import { DialogFocusDirective } from '../dialog-focus.directive';
import { OverlayHistory, OverlayHistoryDirective } from '../overlay-history.directive';

@Component({
  selector: 'app-header',
  imports: [DialogFocusDirective, OverlayHistoryDirective],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly history = inject(OverlayHistory);
  protected readonly leaving = signal(false);
  protected readonly logoutError = signal(false);
  protected readonly accountOpen = signal(false);
  protected readonly confirmLeave = signal(false);

  protected openSettings(event: MouseEvent): void {
    event.preventDefault();
    this.history.afterClose(() => void this.router.navigateByUrl('/configuracoes'));
    this.accountOpen.set(false);
  }

  protected async leave(): Promise<void> {
    if (this.leaving()) return;
    this.accountOpen.set(false);
    this.confirmLeave.set(false);
    this.leaving.set(true);
    this.logoutError.set(false);
    try {
      await this.auth.signOut();
    } catch {
      this.logoutError.set(true);
    } finally {
      this.leaving.set(false);
    }
  }
}

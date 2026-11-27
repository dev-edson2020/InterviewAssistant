import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  protected readonly auth = inject(AuthService);
  protected readonly leaving = signal(false);
  protected readonly logoutError = signal(false);

  protected async leave(): Promise<void> {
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

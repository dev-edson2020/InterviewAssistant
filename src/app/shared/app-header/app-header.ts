import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-header',
  imports: [RouterLink],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
})
export class AppHeader {
  protected readonly auth = inject(AuthService);
  protected readonly leaving = signal(false);
  protected readonly logoutError = signal(false);
  protected readonly accountOpen = signal(false);
  protected readonly confirmLeave = signal(false);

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

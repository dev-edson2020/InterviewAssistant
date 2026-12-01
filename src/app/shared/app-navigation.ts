import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ActivePreparation } from '../core/services/active-preparation.service';
import { InterviewDataService } from '../core/services/interview-data.service';

@Component({
  selector: 'app-navigation',
  imports: [RouterLink],
  templateUrl: './app-navigation.html',
  styleUrl: './app-navigation.scss',
})
export class AppNavigation {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly active = inject(ActivePreparation);
  private readonly data = inject(InterviewDataService);
  private owner: string | null = null;
  protected readonly currentPath = signal(this.router.url);
  protected readonly isPreparationsPath = computed(() => {
    const path = this.currentPath();
    return path === '/preparations' || path.startsWith('/preparations/');
  });

  constructor() {
    this.updatePath(this.router.url);
    this.router.events.pipe(takeUntilDestroyed(this.destroy)).subscribe(event => {
      if (event instanceof NavigationEnd) this.updatePath(event.urlAfterRedirects);
    });
    effect(() => {
      const owner = this.data.audioOwner();
      if ((this.owner && owner !== this.owner) || this.auth.status() === 'signed-out') this.active.clear();
      this.owner = owner;
    });
  }

  private updatePath(url: string): void {
    const path = url.split(/[?#]/, 1)[0];
    this.currentPath.set(path);
    const match = path.match(/^\/preparations\/([^/]+)\/responses(?:\/|$)/);
    if (match && path !== '/preparations/lista/responses') {
      try { this.active.select(decodeURIComponent(match[1])); }
      catch { this.active.clear(); }
    }
  }
}

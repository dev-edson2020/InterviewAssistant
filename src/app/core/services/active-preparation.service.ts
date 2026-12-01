import { Injectable, signal } from '@angular/core';

/** The preparation most recently opened during the current authenticated session. */
@Injectable({ providedIn: 'root' })
export class ActivePreparation {
  private readonly activeId = signal<string | null>(null);
  readonly id = this.activeId.asReadonly();

  select(id: string): void {
    this.activeId.set(id || null);
  }

  clear(): void {
    this.activeId.set(null);
  }
}

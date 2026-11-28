import { Directive, DestroyRef, ElementRef, inject, Injectable, OnDestroy, AfterViewInit } from '@angular/core';
import { DOCUMENT } from '@angular/common';

@Injectable({ providedIn: 'root' })
export class OverlayHistory {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly stack: HTMLElement[] = [];
  private armed = false;
  private pendingNavigation?: () => void;
  private replaceEntryOnClose = false;
  private readonly key = '__interviewOverlay';
  constructor() {
    const onPop = () => {
      if (this.pendingNavigation) { const action = this.pendingNavigation; this.pendingNavigation = undefined; action(); return; }
      if (!this.armed || !this.stack.length) return;
      this.armed = false;
      this.stack.at(-1)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      setTimeout(() => {
        if (this.stack.length && !this.armed) this.arm();
      }, 50);
    };
    this.window?.addEventListener('popstate', onPop);
    inject(DestroyRef).onDestroy(() => this.window?.removeEventListener('popstate', onPop));
  }
  open(element: HTMLElement): void {
    this.stack.push(element);
    if (!this.armed) this.arm();
  }
  close(element: HTMLElement): void {
    const index = this.stack.lastIndexOf(element);
    if (index >= 0) this.stack.splice(index, 1);
    queueMicrotask(() => {
      if (this.stack.length || !this.armed || !this.window) return;
      this.armed = false;
      if (this.pendingNavigation && this.replaceEntryOnClose) {
        const action = this.pendingNavigation; this.pendingNavigation = undefined; this.replaceEntryOnClose = false; action();
      } else if (this.window.history.state?.[this.key]) this.window.history.back();
      else if (this.pendingNavigation) { const action = this.pendingNavigation; this.pendingNavigation = undefined; action(); }
    });
  }
  afterClose(action: () => void, replaceEntry = false): void { this.pendingNavigation = action; this.replaceEntryOnClose = replaceEntry; }
  private arm(): void {
    if (!this.window) return;
    this.window.history.pushState({ ...this.window.history.state, [this.key]: true }, '', this.window.location.href);
    this.armed = true;
  }
}

@Directive({ selector: '[appOverlayHistory]' })
export class OverlayHistoryDirective implements AfterViewInit, OnDestroy {
  private readonly history = inject(OverlayHistory);
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  ngAfterViewInit(): void { this.history.open(this.element); }
  ngOnDestroy(): void { this.history.close(this.element); }
}

import { AfterViewInit, Directive, ElementRef, HostListener, OnDestroy, inject } from '@angular/core';
import { OverlayHistory } from './overlay-history.directive';

@Directive({ selector: '[appDialogFocus]' })
export class DialogFocusDirective implements AfterViewInit, OnDestroy {
  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly document = this.element.nativeElement.ownerDocument;
  private readonly previousFocus = this.document.activeElement as HTMLElement | null;
  private readonly previousOverflow = this.document.body.style.overflow;
  private readonly history = inject(OverlayHistory);

  ngAfterViewInit(): void {
    this.document.body.style.overflow = 'hidden';
    this.history.open(this.element.nativeElement);
    this.focusable()[0]?.focus();
  }

  @HostListener('keydown.tab', ['$event']) trap(rawEvent: Event): void {
    const event = rawEvent as KeyboardEvent;
    const elements = this.focusable();
    if (!elements.length) { event.preventDefault(); return; }
    const first = elements[0]; const last = elements[elements.length - 1];
    if (event.shiftKey && this.document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && this.document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  ngOnDestroy(): void {
    this.history.close(this.element.nativeElement);
    this.document.body.style.overflow = this.previousOverflow;
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
  }

  private focusable(): HTMLElement[] {
    return Array.from((this.element.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex]:not([tabindex="-1"])',
    )).filter((item) => !item.closest('details:not([open])') || item.tagName === 'SUMMARY');
  }
}

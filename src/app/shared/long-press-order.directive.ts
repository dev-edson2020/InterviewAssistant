import { Directive, ElementRef, EventEmitter, HostListener, inject, Input, OnDestroy, Output } from '@angular/core';

@Directive({ selector: '[appLongPressOrder]' })
export class LongPressOrderDirective implements OnDestroy {
  @Input() appLongPressOrder = '';
  @Input() orderDisabled = false;
  @Output() orderStart = new EventEmitter<string>();
  @Output() orderDrop = new EventEmitter<{ from: string; to: string }>();
  @Output() orderHover = new EventEmitter<{ from: string; to: string }>();
  @Output() orderCancel = new EventEmitter<void>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private timer?: ReturnType<typeof setTimeout>;
  private suppressTimer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private x = 0;
  private y = 0;
  private currentX = 0;
  private currentY = 0;
  private mousePointer: number | null = null;
  private hoverTo?: string;
  private active = false;
  private suppress = false;
  private readonly captureClick = (event: Event) => {
    if (this.suppress) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
  private readonly touchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    if (!this.active && Math.hypot(touch.clientX - this.x, touch.clientY - this.y) > 10) this.clear();
    if (this.active) { event.preventDefault(); this.updatePosition(touch.clientX, touch.clientY); }
  };

  constructor() {
    this.element.nativeElement.addEventListener('click', this.captureClick, true);
    this.element.nativeElement.addEventListener('touchmove', this.touchMove, { passive: false });
  }

  @HostListener('touchstart', ['$event']) touchStart(event: TouchEvent): void {
    if (this.orderDisabled || event.touches.length !== 1 || (event.target as Element).closest('[data-no-drag]')) return;
    this.x = this.currentX = event.touches[0].clientX; this.y = this.currentY = event.touches[0].clientY;
    this.clear(); this.timer = setTimeout(() => this.start(), 500);
  }
  @HostListener('touchend', ['$event']) touchEnd(event: TouchEvent): void {
    this.clear(); if (!this.active) return;
    const touch = event.changedTouches[0];
    this.finish(touch?.clientX ?? this.currentX, touch?.clientY ?? this.currentY);
  }
  @HostListener('touchcancel') touchCancel(): void { this.cancel(); }

  @HostListener('pointerdown', ['$event']) down(event: PointerEvent): void {
    if (event.pointerType === 'touch' || this.orderDisabled || event.button !== 0 || (event.target as Element).closest('[data-no-drag]')) return;
    this.x = this.currentX = event.clientX; this.y = this.currentY = event.clientY;
    this.mousePointer = event.pointerId;
  }
  @HostListener('document:pointermove', ['$event']) move(event: PointerEvent): void {
    if (event.pointerType === 'touch' || this.mousePointer !== event.pointerId) return;
    if (!this.active && Math.hypot(event.clientX - this.x, event.clientY - this.y) > 6) {
      this.element.nativeElement.setPointerCapture(event.pointerId);
      this.start();
    }
    if (this.active) { event.preventDefault(); this.updatePosition(event.clientX, event.clientY); }
  }
  @HostListener('document:pointerup', ['$event']) up(event: PointerEvent): void {
    if (event.pointerType === 'touch' || this.mousePointer !== event.pointerId) return;
    this.mousePointer = null;
    if (this.active) this.finish(event.clientX, event.clientY);
  }
  @HostListener('document:pointercancel', ['$event']) cancel(event?: PointerEvent): void {
    if (event?.pointerType === 'touch') return;
    this.clear(); this.stopScroll(); this.mousePointer = null;
    if (this.active) { this.active = false; this.orderCancel.emit(); this.releaseClick(); }
  }
  @HostListener('dragstart', ['$event']) nativeDrag(event: DragEvent): void { event.preventDefault(); }
  @HostListener('contextmenu', ['$event']) contextMenu(event: MouseEvent): void { if (this.active || this.suppress) event.preventDefault(); }
  ngOnDestroy(): void {
    this.clear(); this.stopScroll(); clearTimeout(this.suppressTimer);
    this.element.nativeElement.removeEventListener('click', this.captureClick, true);
    this.element.nativeElement.removeEventListener('touchmove', this.touchMove);
  }
  private start(): void {
    this.active = true; this.suppress = true; this.hoverTo = undefined;
    this.orderStart.emit(this.appLongPressOrder);
  }
  private finish(x: number, y: number): void {
    this.updatePosition(x, y);
    this.active = false; this.stopScroll();
    // Hover already rearranged the preview; dropping must not move it a second time.
    this.orderDrop.emit({ from: this.appLongPressOrder, to: this.appLongPressOrder });
    this.releaseClick();
  }
  private updatePosition(x: number, y: number): void {
    this.currentX = x; this.currentY = y;
    this.hover(x, y);
    if (this.frame === undefined) this.frame = requestAnimationFrame(() => this.scroll());
  }
  private scroll(): void {
    this.frame = undefined;
    if (!this.active) return;
    const edge = Math.min(96, window.innerHeight / 4);
    const distance = this.currentY < edge ? this.currentY - edge :
      this.currentY > window.innerHeight - edge ? this.currentY - (window.innerHeight - edge) : 0;
    if (!distance) return;
    const amount = Math.sign(distance) * Math.max(2, Math.min(20, Math.abs(distance) / 4));
    window.scrollBy({ top: amount, behavior: 'instant' });
    this.hover(this.currentX, this.currentY);
    this.frame = requestAnimationFrame(() => this.scroll());
  }
  private stopScroll(): void { if (this.frame !== undefined) cancelAnimationFrame(this.frame); this.frame = undefined; }
  private releaseClick(): void { clearTimeout(this.suppressTimer); this.suppressTimer = setTimeout(() => this.suppress = false, 500); }
  private hover(x: number, y: number): void {
    let to = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    if (!to) {
      // The finger may be over the fixed header or in a grid gap while the page scrolls.
      let nearest = Infinity;
      this.element.nativeElement.parentElement?.querySelectorAll<HTMLElement>('[data-order-id]').forEach(card => {
        const rect = card.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
        const dx = Math.max(rect.left - x, 0, x - rect.right);
        const dy = Math.max(rect.top - y, 0, y - rect.bottom);
        const distance = dx * dx + dy * dy;
        if (distance < nearest) { nearest = distance; to = card.dataset['orderId']; }
      });
    }
    if (to && to !== this.appLongPressOrder && to !== this.hoverTo) this.orderHover.emit({ from: this.appLongPressOrder, to });
    this.hoverTo = to;
  }
  private clear(): void { clearTimeout(this.timer); this.timer = undefined; }
}

import { Directive, ElementRef, EventEmitter, HostListener, inject, Input, OnDestroy, Output } from '@angular/core';

@Directive({ selector: '[appLongPressOrder]' })
export class LongPressOrderDirective implements OnDestroy {
  @Input() appLongPressOrder = '';
  @Input() orderDisabled = false;
  @Output() orderStart = new EventEmitter<string>();
  @Output() orderDrop = new EventEmitter<{ from: string; to: string }>();
  @Output() orderHover = new EventEmitter<{ from: string; to: string }>();
  @Output() orderCancel = new EventEmitter<void>();
  private readonly element = inject(ElementRef<HTMLElement>);
  private timer?: ReturnType<typeof setTimeout>;
  private x = 0;
  private y = 0;
  private active = false;
  private suppress = false;
  private readonly captureClick = (event: Event) => {
    if (this.suppress) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
  private readonly touchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    if (!this.active && Math.hypot(touch.clientX - this.x, touch.clientY - this.y) > 10) this.clear();
    if (this.active) { event.preventDefault(); this.hover(touch.clientX, touch.clientY); }
  };

  constructor() {
    this.element.nativeElement.addEventListener('click', this.captureClick, true);
    this.element.nativeElement.addEventListener('touchmove', this.touchMove, { passive: false });
  }

  @HostListener('touchstart', ['$event']) touchStart(event: TouchEvent): void {
    if (this.orderDisabled || event.touches.length !== 1 || (event.target as Element).closest('[data-no-drag]')) return;
    this.x = event.touches[0].clientX; this.y = event.touches[0].clientY;
    this.timer = setTimeout(() => { this.active = true; this.suppress = true; this.orderStart.emit(this.appLongPressOrder); }, 500);
  }
  @HostListener('touchend', ['$event']) touchEnd(event: TouchEvent): void {
    this.clear(); if (!this.active) return;
    const touch = event.changedTouches[0];
    const to = touch && document.elementFromPoint(touch.clientX, touch.clientY)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    this.active = false;
    if (to) this.orderDrop.emit({ from: this.appLongPressOrder, to }); else this.orderCancel.emit();
    setTimeout(() => this.suppress = false, 300);
  }
  @HostListener('touchcancel') touchCancel(): void { this.cancel(); }

  @HostListener('pointerdown', ['$event']) down(event: PointerEvent): void {
    if (event.pointerType === 'touch' || this.orderDisabled || event.button !== 0 || (event.target as Element).closest('[data-no-drag]')) return;
    this.x = event.clientX; this.y = event.clientY;
    this.timer = setTimeout(() => {
      this.active = true; this.suppress = true;
      this.element.nativeElement.setPointerCapture(event.pointerId);
      this.element.nativeElement.style.touchAction = 'none';
      this.orderStart.emit(this.appLongPressOrder);
    }, 500);
  }
  @HostListener('document:pointermove', ['$event']) move(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    if (!this.active && Math.hypot(event.clientX - this.x, event.clientY - this.y) > 10) this.clear();
    if (this.active) { event.preventDefault(); this.hover(event.clientX, event.clientY); }
  }
  @HostListener('document:pointerup', ['$event']) up(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    this.clear();
    if (!this.active) return;
    const to = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    this.active = false; this.element.nativeElement.style.touchAction = '';
    if (to) this.orderDrop.emit({ from: this.appLongPressOrder, to }); else this.orderCancel.emit();
    setTimeout(() => this.suppress = false, 300);
  }
  @HostListener('document:pointercancel', ['$event']) cancel(event?: PointerEvent): void {
    if (event?.pointerType === 'touch') return;
    this.clear(); if (this.active) this.orderCancel.emit();
    this.active = false; this.element.nativeElement.style.touchAction = '';
  }
  @HostListener('click', ['$event']) click(event: MouseEvent): void {
    if (this.suppress) { event.preventDefault(); event.stopPropagation(); }
  }
  @HostListener('dragstart', ['$event']) nativeDrag(event: DragEvent): void { event.preventDefault(); }
  @HostListener('contextmenu', ['$event']) contextMenu(event: MouseEvent): void { if (this.active || this.suppress) event.preventDefault(); }
  ngOnDestroy(): void { this.clear(); this.element.nativeElement.removeEventListener('click', this.captureClick, true); this.element.nativeElement.removeEventListener('touchmove', this.touchMove); }
  private hover(x: number, y: number): void {
    const to = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    if (to && to !== this.appLongPressOrder) this.orderHover.emit({ from: this.appLongPressOrder, to });
  }
  private clear(): void { clearTimeout(this.timer); this.timer = undefined; }
}

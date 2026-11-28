import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LongPressOrderDirective } from './long-press-order.directive';

@Component({ imports: [LongPressOrderDirective], template: '<div appLongPressOrder="first" (orderStart)="started = $event" (orderHover)="hovered = $event.to; hoverCount = hoverCount + 1" (orderDrop)="dropped = $event.to"><a href="/">Card</a></div><div data-order-id="second">Outro</div>' })
class Host {
  started = ''; hovered = ''; dropped = ''; hoverCount = 0;
}

describe('LongPressOrderDirective', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('acompanha o mouse depois do toque prolongado e cancela a navegação', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('[appLongPressOrder]') as HTMLElement;
    const target = fixture.nativeElement.querySelector('[data-order-id]') as HTMLElement;
    Object.defineProperty(host, 'setPointerCapture', { value: vi.fn(), configurable: true });
    Object.defineProperty(document, 'elementFromPoint', { value: vi.fn(() => target), configurable: true });
    const pointer = (type: string, x = 0) => { const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x }); Object.defineProperty(event, 'pointerType', { value: 'mouse' }); Object.defineProperty(event, 'pointerId', { value: 1 }); return event; };
    host.dispatchEvent(pointer('pointerdown'));
    document.dispatchEvent(pointer('pointermove', 20)); document.dispatchEvent(pointer('pointerup', 20));
    expect(fixture.componentInstance.started).toBe('first');
    expect(fixture.componentInstance.hovered).toBe('second');
    expect(fixture.componentInstance.hoverCount).toBe(1);
    expect(fixture.componentInstance.dropped).toBe('first');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    host.querySelector('a')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    fixture.destroy();
  });

  it('permite rolagem quando o dedo se move antes de completar o toque prolongado', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('[appLongPressOrder]') as HTMLElement;
    const touch = (type: string, x: number) => { const event = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(event, 'touches', { value: [{ clientX: x, clientY: 0 }] }); return event; };
    host.dispatchEvent(touch('touchstart', 0));
    const move = touch('touchmove', 20); host.dispatchEvent(move);
    vi.advanceTimersByTime(500);
    expect(move.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.started).toBe('');
    fixture.destroy();
  });
  it('arrasta por toque prolongado e impede o clique ao soltar', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('[appLongPressOrder]') as HTMLElement;
    const target = fixture.nativeElement.querySelector('[data-order-id]') as HTMLElement;
    Object.defineProperty(document, 'elementFromPoint', { value: vi.fn(() => target), configurable: true });
    const touch = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'touches', { value: [{ clientX: 20, clientY: 10 }] });
      Object.defineProperty(event, 'changedTouches', { value: [{ clientX: 20, clientY: 10 }] });
      return event;
    };
    host.dispatchEvent(touch('touchstart')); vi.advanceTimersByTime(500);
    const move = touch('touchmove'); host.dispatchEvent(move); host.dispatchEvent(touch('touchend'));
    expect(move.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.started).toBe('first');
    expect(fixture.componentInstance.hovered).toBe('second');
    expect(fixture.componentInstance.hoverCount).toBe(1);
    expect(fixture.componentInstance.dropped).toBe('first');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    host.querySelector('a')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    fixture.destroy();
  });

  it('rola automaticamente em ambas as bordas durante o arraste e para ao soltar', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('[appLongPressOrder]') as HTMLElement;
    Object.defineProperty(host, 'setPointerCapture', { value: vi.fn(), configurable: true });
    Object.defineProperty(document, 'elementFromPoint', { value: vi.fn(() => host), configurable: true });
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame = callback; return 1; });
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const pointer = (type: string, y: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientY: y });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' }); Object.defineProperty(event, 'pointerId', { value: 1 }); return event;
    };
    host.dispatchEvent(pointer('pointerdown', 200));
    document.dispatchEvent(pointer('pointermove', 1)); frame!(0);
    expect((scroll.mock.calls[0][0] as ScrollToOptions).top).toBeLessThan(0);
    document.dispatchEvent(pointer('pointermove', window.innerHeight - 1)); frame!(0);
    expect((scroll.mock.calls[1][0] as ScrollToOptions).top).toBeGreaterThan(0);
    document.dispatchEvent(pointer('pointerup', window.innerHeight - 1));
    expect(cancel).toHaveBeenCalled();
    fixture.destroy();
  });

});

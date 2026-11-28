import { TestBed } from '@angular/core/testing';
import { CardAppearance } from './card-appearance';
import { CARD_COLORS } from '../../core/models/card-colors';

describe('CardAppearance', () => {
  it('alterna as grades e comunica as escolhas sem alterar as op??es', () => {
    const fixture = TestBed.createComponent(CardAppearance);
    fixture.componentRef.setInput('icon', 'projects');
    fixture.componentRef.setInput('color', CARD_COLORS[0]);
    fixture.componentRef.setInput('options', [{ id: 'projects', label: 'Projetos', path: 'M3 3' }, { id: 'angular', label: 'Angular', path: '' }]);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const iconChange = vi.spyOn(fixture.componentInstance.iconChange, 'emit');
    const colorChange = vi.spyOn(fixture.componentInstance.colorChange, 'emit');
    expect(element.querySelectorAll('.appearance__icons button').length).toBe(2);
    expect(element.querySelector('.appearance__colors')).toBeNull();
    (element.querySelector('[aria-label="Angular"]') as HTMLButtonElement).click();
    expect(iconChange).toHaveBeenCalledWith('angular');
    (element.querySelector('[data-tab="colors"]') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(element.querySelector('.appearance__icons')).toBeNull();
    const colors = element.querySelectorAll<HTMLButtonElement>('.appearance__colors button');
    expect(colors.length).toBe(22);
    colors[1].click(); expect(colorChange).toHaveBeenCalledWith(CARD_COLORS[1]);
    expect(colors[0].getAttribute('aria-pressed')).toBe('true');
  });
});

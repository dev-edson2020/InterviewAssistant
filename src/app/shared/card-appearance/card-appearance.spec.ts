import { TestBed } from '@angular/core/testing';
import { CardAppearance } from './card-appearance';
import { CARD_COLORS } from '../../core/models/card-colors';
import { CARD_ICON_CATEGORIES, CARD_ICONS, cardIconUrl } from '../../core/models/card-icons';

describe('CardAppearance', () => {
  it('organiza ícones, pesquisa sem acento e mantém as 22 cores', () => {
    const fixture = TestBed.createComponent(CardAppearance);
    fixture.componentRef.setInput('icon', 'projects');
    fixture.componentRef.setInput('color', CARD_COLORS[0]);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const iconChange = vi.spyOn(fixture.componentInstance.iconChange, 'emit');
    const colorChange = vi.spyOn(fixture.componentInstance.colorChange, 'emit');
    expect(element.querySelectorAll('.appearance__category').length).toBe(8);
    expect(element.querySelectorAll('.appearance__icons button').length).toBe(CARD_ICONS.length);
    const selectedMask = element.querySelector<HTMLElement>('.appearance__selection app-card-icon span')!.style.maskImage;
    expect(selectedMask).toContain('data:image/svg+xml');
    expect(element.querySelector<HTMLElement>('.appearance__icons button[aria-pressed=true] app-card-icon span')!.style.maskImage).toBe(selectedMask);
    const search = element.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'experiencia'; search.dispatchEvent(new Event('input')); fixture.detectChanges();
    const options = element.querySelectorAll<HTMLButtonElement>('.appearance__icons button');
    expect(options.length).toBe(1);
    expect(options[0].getAttribute('aria-label')).toBe('Experiência');
    options[0].click(); expect(iconChange).toHaveBeenCalledWith('briefcase');
    (element.querySelector('[data-tab="colors"]') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(element.querySelector('.appearance__icons')).toBeNull();
    const colors = element.querySelectorAll<HTMLButtonElement>('.appearance__colors button');
    expect(colors.length).toBe(22);
    colors[1].click(); expect(colorChange).toHaveBeenCalledWith(CARD_COLORS[1]);
    expect(colors[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('inclui recursos incorporados e identificadores exclusivos em todas as categorias', () => {
    expect(new Set(CARD_ICONS.map(icon => icon.id)).size).toBe(CARD_ICONS.length);
    expect(CARD_ICON_CATEGORIES.every(category => category.icons.length)).toBe(true);
    for (const icon of CARD_ICONS) {
      expect(icon.id).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
      expect(cardIconUrl(icon.id)).toMatch(/^data:image\/svg\+xml,/);
    }
    expect(cardIconUrl('about-me')).toBe(cardIconUrl('profile'));
    expect(cardIconUrl('rest-apis')).toBe(cardIconUrl('api'));
  });
});

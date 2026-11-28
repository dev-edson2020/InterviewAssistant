import { CARD_COLORS, cardColor } from './card-colors';

describe('cardColor', () => {
  it('preserva cores personalizadas e determina a cor ausente pela identidade', () => {
    expect(cardColor('um', '#123456')).toBe('#123456');
    const original = cardColor('exemplo', null);
    expect(CARD_COLORS).toContain(original);
    expect(['outro', 'exemplo'].map(id => cardColor(id))[1]).toBe(original);
    expect(cardColor('exemplo', undefined)).toBe(original);
  });
});

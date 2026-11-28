import { Component, ElementRef, EventEmitter, Input, Output, inject } from '@angular/core';
import { CARD_COLORS } from '../../core/models/card-colors';
import { CARD_ICON_CATEGORIES, cardIcon } from '../../core/models/card-icons';
import { CardIconComponent } from '../card-icon/card-icon';

let nextId = 0;

@Component({
  selector: 'app-card-appearance',
  imports: [CardIconComponent],
  templateUrl: './card-appearance.html',
  styleUrl: './card-appearance.scss',
})
export class CardAppearance {
  @Input({ required: true }) icon = '';
  @Input({ required: true }) color = '';
  @Input() disabled = false;
  @Output() iconChange = new EventEmitter<string>();
  @Output() colorChange = new EventEmitter<string>();
  protected readonly colors = CARD_COLORS;
  protected readonly id = `appearance-${nextId++}`;
  protected tab: 'icons' | 'colors' = 'icons';
  protected query = '';
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  protected get selected() { return cardIcon(this.icon); }
  protected get categories() {
    const query = this.normalize(this.query.trim());
    return CARD_ICON_CATEGORIES.map(category => ({ ...category, icons: category.icons.filter(option =>
      !query || this.normalize(option.label + ' ' + option.id).includes(query)) })).filter(category => category.icons.length);
  }
  protected search(event: Event): void { this.query = (event.target as HTMLInputElement).value; }
  private normalize(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  protected switchTab(tab: 'icons' | 'colors', focus = false): void {
    this.tab = tab;
    if (focus) this.element.nativeElement.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
  }
}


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
  @Input() showColors = true;
  @Output() iconChange = new EventEmitter<string>();
  @Output() colorChange = new EventEmitter<string>();
  protected readonly colors = CARD_COLORS;
  protected readonly id = `appearance-${nextId++}`;
  protected tab: 'icons' | 'colors' = 'icons';
  protected expanded = false;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  protected get selected() { return cardIcon(this.icon); }
  protected readonly categories = CARD_ICON_CATEGORIES;
  protected switchTab(tab: 'icons' | 'colors', focus = false): void {
    this.tab = tab;
    if (focus) this.element.nativeElement.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
  }
}


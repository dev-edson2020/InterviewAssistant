import { Component, Input, Output, EventEmitter } from '@angular/core';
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
  @Input() disabled = false;
  @Output() iconChange = new EventEmitter<string>();
  protected readonly id = `appearance-${nextId++}`;
  protected expanded = false;
  protected get selected() { return cardIcon(this.icon); }
  protected readonly categories = CARD_ICON_CATEGORIES;
}

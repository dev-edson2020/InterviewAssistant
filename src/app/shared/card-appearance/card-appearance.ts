import { Component, ElementRef, EventEmitter, Input, Output, inject } from '@angular/core';
import { CARD_COLORS } from '../../core/models/card-colors';
import { technologyIcon } from '../../core/models/technology-icons';

export interface AppearanceIcon { id: string; label: string; path: string; }
let nextId = 0;

@Component({
  selector: 'app-card-appearance',
  templateUrl: './card-appearance.html',
  styleUrl: './card-appearance.scss',
})
export class CardAppearance {
  @Input({ required: true }) icon = '';
  @Input({ required: true }) color = '';
  @Input({ required: true }) options: readonly AppearanceIcon[] = [];
  @Input() disabled = false;
  @Output() iconChange = new EventEmitter<string>();
  @Output() colorChange = new EventEmitter<string>();
  protected readonly colors = CARD_COLORS;
  protected readonly technologyIcon = technologyIcon;
  protected readonly id = `appearance-${nextId++}`;
  protected tab: 'icons' | 'colors' = 'icons';
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  protected get selected(): AppearanceIcon | undefined { return this.options.find(option => option.id === this.icon); }
  protected switchTab(tab: 'icons' | 'colors', focus = false): void {
    this.tab = tab;
    if (focus) this.element.nativeElement.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
  }
}


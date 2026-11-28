import { Component, Input } from '@angular/core';
import { cardIconUrl } from '../../core/models/card-icons';

@Component({
  selector: 'app-card-icon',
  template: '<span [style.mask-image]="mask" aria-hidden="true"></span>',
  styles: ':host{display:inline-block;inline-size:22px;block-size:22px;flex:none}span{display:block;inline-size:100%;block-size:100%;background:currentColor;mask-size:contain;mask-repeat:no-repeat;mask-position:center}',
})
export class CardIconComponent {
  @Input() icon = '';
  protected get mask(): string { return `url("${cardIconUrl(this.icon)}")`; }
}

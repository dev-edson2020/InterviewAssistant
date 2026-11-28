import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';

@Component({
  selector: 'app-notice',
  template: `@if (message) { <p class="status-message" [class.status-message--success]="kind === 'success'" [class.status-message--error]="kind === 'error'" [class.status-message--info]="kind === 'info'" [class.status-message--warning]="kind === 'warning'" [attr.role]="kind === 'error' ? 'alert' : 'status'">{{ message }}</p> }`,
})
export class NoticeComponent implements OnChanges, OnDestroy {
  @Input() message = '';
  @Input() kind: 'success' | 'error' | 'info' | 'warning' = 'success';
  @Output() dismissed = new EventEmitter<void>();
  private timer?: ReturnType<typeof setTimeout>;

  ngOnChanges(): void {
    clearTimeout(this.timer);
    if (this.message && this.kind === 'success') this.timer = setTimeout(() => this.dismissed.emit(), 3000);
  }
  ngOnDestroy(): void { clearTimeout(this.timer); }
}

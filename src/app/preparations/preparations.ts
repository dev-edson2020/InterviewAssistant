import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InterviewDataService } from '../core/services/interview-data.service';

@Component({
  selector: 'app-preparations',
  imports: [FormsModule, RouterLink],
  templateUrl: './preparations.html',
  styleUrl: './preparations.scss',
})
export class Preparations {
  protected readonly data = inject(InterviewDataService);
  protected readonly createOpen = signal(false);
  protected readonly newTitle = signal('');
  protected readonly notice = signal('');

  protected createPreparation(): void {
    const title = this.newTitle().trim();
    if (!title) return;
    this.data.createPreparation(title);
    this.newTitle.set('');
    this.createOpen.set(false);
    this.notice.set('Preparação criada nesta sessão.');
  }

}

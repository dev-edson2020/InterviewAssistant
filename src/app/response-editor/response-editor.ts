import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { InterviewDataService } from '../core/services/interview-data.service';
import { ResponseCard } from '../core/models/response-card.model';

@Component({
  selector: 'app-response-editor',
  imports: [FormsModule],
  templateUrl: './response-editor.html',
  styleUrl: './response-editor.scss',
})
export class ResponseEditor {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly data = inject(InterviewDataService);
  protected readonly preparationId = this.route.snapshot.paramMap.get('preparationId') ?? '';
  protected readonly preparation = this.data.getPreparation(this.preparationId);
  private readonly responseId = this.route.snapshot.paramMap.get('responseId');
  protected readonly existing = this.responseId ? this.data.getResponse(this.preparationId, this.responseId) : undefined;
  protected readonly isEditing = !!this.existing;
  protected readonly title = signal(this.existing?.title ?? '');
  protected readonly category = signal(this.existing?.category ?? '');
  protected readonly answer = signal(this.existing?.answer ?? '');
  protected readonly canSave = computed(() => !!this.title().trim() && !!this.answer().trim());
  protected readonly audioMessage = signal('');

  protected save(): void {
    if (!this.canSave()) return;
    const response: ResponseCard = {
      id: this.existing?.id ?? `response-${Date.now()}`,
      title: this.title().trim(),
      category: this.category().trim() || 'Geral',
      answer: this.answer().trim(),
      icon: this.existing?.icon ?? 'sparkles',
      audioAvailable: this.existing?.audioAvailable ?? false,
    };
    this.data.saveResponse(this.preparationId, response);
    void this.router.navigate(['/preparations', this.preparationId, 'responses']);
  }

  protected cancel(): void {
    void this.router.navigate(['/preparations', this.preparationId, 'responses']);
  }
}

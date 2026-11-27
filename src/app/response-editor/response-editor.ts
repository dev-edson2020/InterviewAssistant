import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { AudioLibrary } from '../core/services/audio-library.service';
import { AudioPlayer } from '../shared/audio-player/audio-player';

@Component({
  selector: 'app-response-editor',
  imports: [FormsModule, RouterLink, AudioPlayer],
  providers: [AudioLibrary],
  templateUrl: './response-editor.html',
  styleUrl: './response-editor.scss',
})
export class ResponseEditor {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly data = inject(InterviewDataService);
  protected readonly audio = inject(AudioLibrary);
  private readonly destroyRef = inject(DestroyRef);
  private request = 0;
  private responseId: string | null = null;
  protected readonly preparationId = signal('');
  protected readonly preparation = signal<Preparation | null>(null);
  protected readonly existing = signal<Awaited<ReturnType<InterviewDataService['loadResponse']>> | null>(null);
  protected readonly isEditing = computed(() => !!this.existing());
  protected readonly isDemo = computed(() => this.data.isDemo(this.preparationId()));
  protected readonly title = signal('');
  protected readonly category = signal('');
  protected readonly answer = signal('');
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly saving = signal(false);
  protected readonly canSave = computed(() =>
    !!this.preparation() && !this.loading() && !this.loadError() &&
    !!this.title().trim() && !!this.answer().trim());

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.preparationId.set(params.get('preparationId') ?? '');
      this.audio.open(this.preparationId());
      this.responseId = params.get('responseId');
      void this.load();
    });
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    const preparationId = this.preparationId();
    const responseId = this.responseId;
    this.loading.set(true);
    this.saving.set(false);
    this.loadError.set('');
    this.saveError.set('');
    this.preparation.set(null);
    this.existing.set(null);
    try {
      const preparation = await this.data.loadPreparation(preparationId);
      if (!this.isCurrent(request)) return;
      const existing = responseId ? await this.data.loadResponse(preparationId, responseId) : null;
      if (!this.isCurrent(request)) return;
      this.preparation.set(preparation);
      this.existing.set(existing);
      this.title.set(existing?.response.title ?? '');
      this.category.set(existing?.response.category ?? '');
      this.answer.set(existing?.response.answer ?? '');
    } catch (error) {
      if (this.isCurrent(request)) this.loadError.set(interviewDataMessage(error));
    } finally {
      if (this.isCurrent(request)) this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (!this.canSave() || this.saving()) return;
    const request = this.request;
    const existing = this.existing();
    this.saving.set(true);
    this.saveError.set('');
    try {
      await this.data.saveResponse(this.preparationId(), {
        title: this.title(),
        category: this.category(),
        answer: this.answer(),
        icon: existing?.response.icon ?? 'sparkles',
      }, existing);
      if (this.isCurrent(request)) {
        await this.router.navigate(['/preparations', this.preparationId(), 'responses'], {
          info: this.isDemo() ? 'demo-response-saved' : 'response-saved',
        });
      }
    } catch (error) {
      if (this.isCurrent(request)) this.saveError.set(interviewDataMessage(error));
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  protected cancel(): void {
    if (!this.saving()) void this.router.navigate(['/preparations', this.preparationId(), 'responses']);
  }

  private isCurrent(request: number): boolean {
    return !this.destroyRef.destroyed && request === this.request;
  }
}

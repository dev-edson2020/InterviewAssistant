import { CardAppearance } from '../shared/card-appearance/card-appearance';
import { Component, computed, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { AudioLibrary } from '../core/services/audio-library.service';
import { ResponseIcon } from '../core/models/response-card.model';
import { CARD_COLORS } from '../core/models/card-colors';
import { TECHNOLOGY_OPTIONS } from '../core/models/technology-icons';

@Component({
  selector: 'app-response-editor',
  imports: [FormsModule, RouterLink, CardAppearance],
  providers: [AudioLibrary],
  templateUrl: './response-editor.html',
  styleUrl: './response-editor.scss',
})
export class ResponseEditor {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly data = inject(InterviewDataService);
  private readonly element = inject(ElementRef<HTMLElement>);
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
  protected readonly icon = signal<ResponseIcon>('sparkles');
  protected readonly color = signal<string>(CARD_COLORS[0]);
  private iconChosen = false;
  protected readonly iconOptions: { id: ResponseIcon; label: string; path: string }[] = [
    { id: 'profile', label: 'Perfil', path: 'M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z' },
    { id: 'briefcase', label: 'Experiência', path: 'M3 7h18v13H3zM8 7V4h8v3m-13 5h18m-11 0v2h4v-2' },
    { id: 'projects', label: 'Projetos', path: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v11H3V7Zm4 4h10M7 14h2m3 0h2m3 0h1' },
    { id: 'code', label: 'Código', path: 'm8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14' },
    { id: 'api', label: 'API', path: 'M7 7h10v10H7zM2 12h5m10 0h5M12 2v5m0 10v5' },
    { id: 'database', label: 'Banco de dados', path: 'M4 5c0-3 16-3 16 0v14c0 3-16 3-16 0V5Zm0 0c0 3 16 3 16 0m-16 7c0 3 16 3 16 0' },
    ...TECHNOLOGY_OPTIONS.map(option => ({ ...option, path: '' })),
    { id: 'layers', label: 'Arquitetura', path: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5' },
    { id: 'team', label: 'Equipe', path: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m6 8v-2a4 4 0 0 0-3-3.87' },
    { id: 'sparkles', label: 'Geral', path: 'm12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z' },
  ];
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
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
    this.submitted.set(false);
    this.preparation.set(null);
    this.existing.set(null);
    this.iconChosen = false;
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
      this.icon.set(existing?.response.icon ?? 'sparkles');
      this.color.set(existing?.response.color ?? CARD_COLORS[(this.data.getResponses?.(preparationId).length ?? 0) % CARD_COLORS.length]);
      this.iconChosen = !!existing;
    } catch (error) {
      if (this.isCurrent(request)) this.loadError.set(interviewDataMessage(error));
    } finally {
      if (this.isCurrent(request)) this.loading.set(false);
    }
  }

  protected async save(form: NgForm): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    form.control.markAllAsTouched();
    if (!this.canSave()) {
      const field = !this.title().trim() ? '[name="title"]' : '[name="answer"]';
      const input = (this.element.nativeElement as HTMLElement).querySelector<HTMLElement>(field);
      input?.focus(); input?.scrollIntoView?.({ block: 'center' });
      return;
    }
    const request = this.request;
    const existing = this.existing();
    this.saving.set(true);
    this.saveError.set('');
    try {
      const id = await this.data.saveResponse(this.preparationId(), {
        title: this.title(),
        category: this.category(),
        answer: this.answer(),
        icon: this.icon(),
        color: this.color(),
      }, existing);
      let audioFailed = false;
      if (!this.isDemo() && id && (!existing || this.answer().trim() !== existing.response.answer.trim())) {
        try { await this.audio.enqueue(id, !!existing); }
        catch { audioFailed = true; }
      }
      if (this.isCurrent(request)) {
        await this.router.navigate(['/preparations', this.preparationId(), 'responses'], {
          info: this.isDemo() ? 'demo-response-saved' : audioFailed ? 'response-saved-audio-failed' : 'response-saved',
        });
      }
    } catch (error) {
      if (this.isCurrent(request)) this.saveError.set(interviewDataMessage(error));
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  protected updateTitle(value: string): void {
    this.title.set(value);
    if (this.iconChosen) return;
    const text = value.toLocaleLowerCase('pt-BR');
    this.icon.set(/angular/.test(text) ? 'angular' : /spring/.test(text) ? 'spring-boot' : /postgres/.test(text) ? 'postgresql' : /docker/.test(text) ? 'docker' : /react/.test(text) ? 'react' : /typescript/.test(text) ? 'typescript' : /javascript/.test(text) ? 'javascript' : /\.net|dotnet/.test(text) ? 'dotnet' : /banco|sql|database/.test(text) ? 'database' : /equipe|time|lider/.test(text) ? 'team' :
      /projeto/.test(text) ? 'projects' : /experi|trabalho/.test(text) ? 'briefcase' :
      /api|backend/.test(text) ? 'api' : /docker|cloud|infra/.test(text) ? 'docker' :
      /código|codigo|programa|frontend/.test(text) ? 'code' : 'sparkles');
  }

  protected chooseAppearanceIcon(value: string): void { const option = this.iconOptions.find(item => item.id === value); if (option) this.chooseIcon(option.id); }
  protected chooseIcon(icon: ResponseIcon): void { this.iconChosen = true; this.icon.set(icon); }

  protected cancel(): void {
    if (!this.saving()) void this.router.navigate(['/preparations', this.preparationId(), 'responses']);
  }

  private isCurrent(request: number): boolean {
    return !this.destroyRef.destroyed && request === this.request;
  }
}

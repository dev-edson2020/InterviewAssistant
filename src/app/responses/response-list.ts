import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { ResponseCard } from '../core/models/response-card.model';
import { AudioPlayer } from '../shared/audio-player/audio-player';
import { AudioLibrary } from '../core/services/audio-library.service';

@Component({
  selector: 'app-response-list',
  imports: [AudioPlayer, RouterLink],
  providers: [AudioLibrary],
  templateUrl: './response-list.html',
  styleUrl: './response-list.scss',
})
export class ResponseList {
  private readonly route = inject(ActivatedRoute);
  protected readonly data = inject(InterviewDataService);
  protected readonly audio = inject(AudioLibrary);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private request = 0;
  protected readonly preparationId = signal('');
  protected readonly preparation = signal<Preparation | null>(null);
  protected readonly responses = computed(() => this.data.getResponses(this.preparationId()));
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly selectedResponse = computed<ResponseCard | null>(
    () => this.responses().find((response) => response.id === this.selectedId()) ?? null,
  );
  protected readonly responseIcons: Record<string, string> = {
    'about-me': 'M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    experience: 'M3 7h18v13H3zM8 7V4h8v3m-13 5h18m-11 0v2h4v-2',
    projects: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v11H3V7Zm4 4h10M7 14h2m3 0h2m3 0h1',
    java: 'M7 4h9v5h2a3 3 0 0 1 0 6h-2a5 5 0 0 1-9 0V4Zm9 8h2a1 1 0 0 0 0-2h-2M5 21h14',
    'spring-boot': 'M20 4C10 4 5 8 5 15a5 5 0 0 0 5 5c7 0 10-7 10-16ZM5 20c3-5 6-8 11-11',
    dotnet: 'm8 5-5 7 5 7m8-14 5 7-5 7m-2-16-4 18',
    'rest-apis': 'M7 7h4v4H7zM13 13h4v4h-4zM11 9h4a2 2 0 0 1 2 2v2M5 9H3m18 6h-4M9 5V3m6 18v-4',
    postgresql: 'M4 5c0-3 16-3 16 0v14c0 3-16 3-16 0V5Zm0 0c0 3 16 3 16 0m-16 7c0 3 16 3 16 0',
    docker: 'M3 13h18v5H3zM6 8h3v3H6zm5 0h3v3h-3zm5 0h3v3h-3zM9 4h3v3H9z',
    angular: 'm12 2 9 3-1.5 13L12 22l-7.5-4L3 5l9-3Zm-4 13 4-9 4 9m-6-3h4',
    'technical-challenges':
      'M8 4h8v3h3v2a5 5 0 0 1-4 5 4 4 0 0 1-3 2v3h4v2H8v-2h4v-3a4 4 0 0 1-3-2 5 5 0 0 1-4-5V7h3V4Zm0 5H6v1a3 3 0 0 0 2 3m8-4h2v1a3 3 0 0 1-2 3',
    teamwork:
      'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m6 8v-2a4 4 0 0 0-3-3.87',
    profile: 'M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    briefcase: 'M3 7h18v13H3zM8 7V4h8v3m-13 5h18m-11 0v2h4v-2',
    code: 'm8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14',
    api: 'M7 7h10v10H7zM2 12h5m10 0h5M12 2v5m0 10v5',
    database: 'M4 5c0-3 16-3 16 0v14c0 3-16 3-16 0V5Zm0 0c0 3 16 3 16 0m-16 7c0 3 16 3 16 0',
    layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5',
    team: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7a4 4 0 0 1 0 8m6 8v-2a4 4 0 0 0-3-3.87',
    sparkles:
      'm12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Zm7 11 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z',
  };

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const info = this.router.currentNavigation()?.extras.info;
      this.notice.set(info === 'response-saved' ? 'Resposta salva.' :
        info === 'demo-response-saved' ? 'Resposta de demonstração atualizada nesta sessão.' : '');
      this.preparationId.set(params.get('preparationId') ?? '');
      this.audio.open(this.preparationId());
      this.selectedId.set(null);
      void this.load();
    });
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    const id = this.preparationId();
    this.loading.set(true);
    this.error.set('');
    this.preparation.set(null);
    try {
      const preparation = await this.data.loadPreparation(id);
      if (!this.isCurrent(request)) return;
      await this.data.loadResponses(id);
      if (this.isCurrent(request)) this.preparation.set(preparation);
    } catch (error) {
      if (this.isCurrent(request)) this.error.set(interviewDataMessage(error));
    } finally {
      if (this.isCurrent(request)) this.loading.set(false);
    }
  }

  private isCurrent(request: number): boolean {
    return !this.destroyRef.destroyed && request === this.request;
  }
}

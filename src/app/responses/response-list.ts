import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { ResponseCard } from '../core/models/response-card.model';
import { AudioLibrary } from '../core/services/audio-library.service';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { CARD_COLORS } from '../core/models/card-colors';
import { DeletionService } from '../core/services/deletion.service';
import { technologyIcon } from '../core/models/technology-icons';
import { LongPressOrderDirective } from '../shared/long-press-order.directive';
import { DialogFocusDirective } from '../shared/dialog-focus.directive';
import { NoticeComponent } from '../shared/notice.component';
import { OverlayHistory } from '../shared/overlay-history.directive';

@Component({
  selector: 'app-response-list',
  imports: [RouterLink, LongPressOrderDirective, DialogFocusDirective, NoticeComponent],
  providers: [AudioLibrary],
  templateUrl: './response-list.html',
  styleUrl: './response-list.scss',
})
export class ResponseList {
  private readonly overlayHistory = inject(OverlayHistory);
  protected editResponse(event: MouseEvent, id: string): void {
    event.preventDefault();
    this.overlayHistory.afterClose(() => void this.router.navigate(['/preparations', this.preparationId(), 'responses', id, 'edit']));
    this.menu.set(null);
  }
  private readonly route = inject(ActivatedRoute);
  protected readonly data = inject(InterviewDataService);
  protected readonly audio = inject(AudioLibrary);
  protected readonly deletion = inject(DeletionService);
  protected readonly playbackSettings = inject(PlaybackSettings);
  protected readonly colors = CARD_COLORS;
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private request = 0;
  protected readonly preparationId = signal('');
  protected readonly preparation = signal<Preparation | null>(null);
  protected readonly organizing = signal(false);
  protected readonly draggingId = signal<string | null>(null);
  protected readonly order = signal<string[]>([]);
  protected readonly orderSaving = signal(false);
  protected readonly technologyIcon = technologyIcon;
  protected readonly responses = computed(() => {
    const cards = this.data.getResponses(this.preparationId());
    return this.organizing() ? this.order().map(id => cards.find(card => card.id === id)).filter((card): card is ResponseCard => !!card) : cards;
  });
  private readonly media = viewChild<ElementRef<HTMLAudioElement>>('media');
  private playbackRequest = 0;
  private sourceExpires = 0;
  private suppressPlaybackUntil = 0;
  protected readonly playing = signal(false);
  protected readonly connecting = signal(false);
  protected readonly elapsed = signal(0);
  protected readonly duration = signal(0);
  protected readonly playbackError = signal('');
  protected readonly generatingId = signal<string | null>(null);
  protected readonly viewing = signal<ResponseCard | null>(null);
  protected readonly deleting = signal<ResponseCard | null>(null);
  protected readonly menu = signal<ResponseCard | null>(null);
  protected readonly deleteError = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly noticeKind = signal<'success' | 'error'>('success');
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
    this.destroyRef.onDestroy(() => this.stopPlayback());
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const info = this.router.currentNavigation()?.extras.info;
      this.noticeKind.set(info === 'response-saved-audio-failed' ? 'error' : 'success');
      this.notice.set(info === 'response-saved' ? 'Resposta salva com sucesso!' :
        info === 'response-saved-audio-failed' ? 'Resposta salva. Não foi possível solicitar o áudio; tente novamente no card.' :
        info === 'demo-response-saved' ? 'Resposta de demonstração atualizada nesta sessão.' : '');
      this.preparationId.set(params.get('preparationId') ?? '');
      this.organizing.set(false);
      this.audio.open(this.preparationId());
      this.selectedId.set(null);
      this.stopPlayback();
      void this.load();
    });
  }

  protected startOrder(): void {
    this.stopPlayback(); this.order.set(this.responses().map(item => item.id)); this.organizing.set(true);
  }
  protected move(id: string, offset: number): void {
    const ids = [...this.order()]; const from = ids.indexOf(id); const to = from + offset;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]]; this.order.set(ids);
  }
  protected startDrag(event: PointerEvent): void { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }
  protected finishDrag(event: PointerEvent, id: string): void {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    const ids = [...this.order()]; const from = ids.indexOf(id); const to = ids.indexOf(target ?? '');
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]); this.order.set(ids);
  }
  protected async saveOrder(): Promise<void> {
    if (this.orderSaving()) return; this.orderSaving.set(true); this.playbackError.set('');
    try { await this.data.reorder(this.preparationId(), this.order()); this.organizing.set(false); }
    catch (error) { this.playbackError.set(interviewDataMessage(error)); }
    finally { this.orderSaving.set(false); }
  }

  protected async playCard(response: ResponseCard): Promise<void> {
    if (this.organizing() || Date.now() < this.suppressPlaybackUntil) return;
    if (this.data.isDemo(this.preparationId())) { this.viewing.set(response); return; }
    const path = this.audio.entries()[response.id]?.storage_path;
    if (!path) { this.viewing.set(response); return; }
    const media = this.media()?.nativeElement;
    if (!path || !media) return;
    media.playbackRate = this.playbackSettings.speed();
    if (this.selectedId() === response.id && !media.paused) { media.pause(); return; }
    const switching = this.selectedId() !== response.id;
    if (switching) {
      this.stopPlayback();
      this.selectedId.set(response.id);
    }
    const request = ++this.playbackRequest;
    this.playbackError.set('');
    this.connecting.set(true);
    try {
      if (switching || !media.src || Date.now() >= this.sourceExpires) {
        const position = switching ? 0 : media.currentTime;
        const url = await this.audio.url(path);
        if (request !== this.playbackRequest || this.destroyRef.destroyed) return;
        media.src = url;
        if (position) media.currentTime = position;
        this.sourceExpires = Date.now() + 540_000;
      }
      await media.play();
    } catch {
      if (request === this.playbackRequest) this.playbackError.set('Não foi possível reproduzir. Toque para tentar novamente.');
    } finally {
      if (request === this.playbackRequest) this.connecting.set(false);
    }
  }

  protected holdStart(id: string): void { this.draggingId.set(id); this.startOrder(); }
  protected hoverOrder(drop: { from: string; to: string }): void {
    const ids = [...this.order()]; const from = ids.indexOf(drop.from); const to = ids.indexOf(drop.to);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]); this.order.set(ids);
  }
  protected async dropOrder(drop: { from: string; to: string }): Promise<void> {
    this.draggingId.set(null);
    this.suppressPlaybackUntil = Date.now() + 500;
    const ids = [...this.order()]; const from = ids.indexOf(drop.from); const to = ids.indexOf(drop.to);
    if (from < 0 || to < 0) { this.organizing.set(false); return; }
    if (from !== to) { ids.splice(to, 0, ids.splice(from, 1)[0]); this.order.set(ids); }
    if (this.order().every((id, index) => id === this.data.getResponses(this.preparationId())[index]?.id)) { this.organizing.set(false); return; }
    await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }
  protected async keyboardMove(item: ResponseCard, offset: number): Promise<void> {
    this.menu.set(null); this.startOrder(); this.move(item.id, offset); await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }

  protected async generate(response: ResponseCard): Promise<void> {
    const state = this.audio.entries()[response.id]?.state;
    if (this.generatingId() || ['waiting', 'pending', 'processing'].includes(state ?? '')) return;
    this.generatingId.set(response.id);
    this.playbackError.set('');
    try { await this.audio.enqueue(response.id, !!this.audio.entries()[response.id]?.storage_path); }
    catch (error) { this.playbackError.set(error instanceof Error ? error.message : 'Falha ao solicitar áudio.'); }
    finally { if (!this.destroyRef.destroyed) this.generatingId.set(null); }
  }

  protected async deleteResponse(response: ResponseCard): Promise<void> {
    if (this.deletion.busy()) return;
    if (this.selectedId() === response.id) this.stopPlayback();
    this.playbackError.set('');
    this.deleteError.set('');
    try {
      await this.deletion.begin(this.preparationId(), response.id);
      await this.data.loadResponses(this.preparationId());
      await this.audio.refresh();
      this.deleting.set(null);
    } catch {
      this.deleteError.set('A exclusão não foi concluída. Tente novamente para retomá-la.');
    }
  }

  protected stopPlayback(): void {
    this.playbackRequest++;
    const media = this.media()?.nativeElement;
    if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
    this.selectedId.set(null); this.playing.set(false); this.connecting.set(false);
    this.elapsed.set(0); this.duration.set(0); this.sourceExpires = 0;
  }

  protected updatePlayback(): void {
    const media = this.media()?.nativeElement;
    if (!media) return;
    this.elapsed.set(media.currentTime || 0);
    this.duration.set(Number.isFinite(media.duration) ? media.duration : 0);
  }

  protected formatTime(value: number): string {
    const seconds = Math.floor(value);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    const id = this.preparationId();
    this.loading.set(true);
    this.error.set('');
    this.preparation.set(null);
    try {
      if (!this.data.isDemo(id)) {
        try { await this.deletion.resume(); }
        catch { this.playbackError.set('Não foi possível verificar exclusões pendentes.'); }
      }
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

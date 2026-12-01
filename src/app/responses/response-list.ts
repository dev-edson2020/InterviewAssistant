import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { ResponseCard } from '../core/models/response-card.model';
import { AudioLibrary } from '../core/services/audio-library.service';
import { AudioPlayback } from '../core/services/audio-playback.service';
import { cardColor } from '../core/models/card-colors';
import { DeletionService } from '../core/services/deletion.service';
import { CardIconComponent } from '../shared/card-icon/card-icon';
import { LongPressOrderDirective } from '../shared/long-press-order.directive';
import { DialogFocusDirective } from '../shared/dialog-focus.directive';
import { NoticeComponent } from '../shared/notice.component';
import { OverlayHistory } from '../shared/overlay-history.directive';

@Component({
  selector: 'app-response-list',
  imports: [RouterLink, LongPressOrderDirective, DialogFocusDirective, NoticeComponent, CardIconComponent],
  providers: [AudioLibrary],
  templateUrl: './response-list.html',
  styleUrl: './response-list.scss',
})
export class ResponseList {
  private readonly overlayHistory = inject(OverlayHistory);
  protected editResponse(event: MouseEvent, id: string): void {
    event.preventDefault();
    this.overlayHistory.afterClose(() => void this.router.navigate(['/preparations', this.preparationId(), 'responses', id, 'edit'], { replaceUrl: true }), true);
    this.menu.set(null);
  }
  private readonly route = inject(ActivatedRoute);
  protected readonly data = inject(InterviewDataService);
  protected readonly audio = inject(AudioLibrary);
  protected readonly deletion = inject(DeletionService);
  protected readonly cardColor = cardColor;
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private request = 0;
  protected readonly preparationId = signal('');
  protected readonly preparation = signal<Preparation | null>(null);
  protected readonly organizing = signal(false);
  protected readonly draggingId = signal<string | null>(null);
  protected readonly order = signal<string[]>([]);
  protected readonly orderSaving = signal(false);
  protected readonly responses = computed(() => {
    const cards = this.data.getResponses(this.preparationId());
    return this.organizing() ? this.order().map(id => cards.find(card => card.id === id)).filter((card): card is ResponseCard => !!card) : cards;
  });
  protected readonly playback = inject(AudioPlayback);
  private suppressPlaybackUntil = 0;
  protected readonly playing = this.playback.playing;
  protected readonly connecting = this.playback.connecting;
  protected readonly elapsed = this.playback.elapsed;
  protected readonly duration = this.playback.duration;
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
  protected readonly selectedId = this.playback.selectedId;
  protected readonly selectedResponse = computed<ResponseCard | null>(
    () => this.responses().find((response) => response.id === this.selectedId()) ?? null,
  );
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const info = this.router.currentNavigation()?.extras.info;
      this.noticeKind.set(info === 'response-saved-audio-failed' ? 'error' : 'success');
      this.notice.set(info === 'response-saved' ? 'Resposta salva com sucesso!' :
        info === 'response-saved-audio-failed' ? 'Resposta salva. Não foi possível solicitar o áudio; tente novamente no card.' :
        info === 'demo-response-saved' ? 'Resposta de demonstração atualizada nesta sessão.' : '');
      this.preparationId.set(params.get('preparationId') ?? '');
      this.organizing.set(false);
      this.audio.open(this.preparationId());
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
    await this.playback.play(response, path);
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
    if (this.order().every((id, index) => id === this.data.getResponses(this.preparationId())[index]?.id)) { this.organizing.set(false); return; }
    await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }
  protected async keyboardMove(item: ResponseCard, offset: number): Promise<void> {
    this.menu.set(null); this.startOrder(); this.move(item.id, offset); await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }

  protected audioStatus(id: string): { label: string; kind: string; action: boolean } {
    const entry = this.audio.entries()[id];
    if (this.generatingId() === id) return { label: 'Solicitando áudio…', kind: 'busy', action: false };
    if (this.audio.loading()) return { label: 'Consultando áudio…', kind: 'neutral', action: false };
    if (this.audio.error()) return { label: 'Áudio indisponível', kind: 'error', action: false };
    if (entry?.state === 'waiting') return { label: 'Aguardando agente', kind: 'busy', action: false };
    if (entry?.state === 'pending' || entry?.state === 'processing') return { label: 'Gerando áudio', kind: 'busy', action: false };
    if (entry?.state === 'failed') return { label: 'Tentar novamente', kind: 'error', action: true };
    if (!entry?.storage_path) return { label: 'Gerar áudio', kind: 'neutral', action: true };
    const freshness = this.audio.freshness()[id];
    if (freshness === 'changed') return { label: 'Áudio desatualizado', kind: 'warning', action: true };
    if (freshness === 'updated') return { label: 'Áudio atualizado', kind: 'success', action: false };
    return { label: 'Verificando áudio', kind: 'neutral', action: false };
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
    this.playback.stop();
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

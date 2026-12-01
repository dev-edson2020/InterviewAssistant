import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActivePreparation } from '../core/services/active-preparation.service';
import { AudioBatch } from '../core/services/audio-batch';
import { AudioLibrary } from '../core/services/audio-library.service';
import { AudioPlayback } from '../core/services/audio-playback.service';
import { DeletionService } from '../core/services/deletion.service';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { Preparation } from '../core/models/preparation.model';
import { ResponseCard } from '../core/models/response-card.model';
import { CardIconComponent } from '../shared/card-icon/card-icon';
import { DialogFocusDirective } from '../shared/dialog-focus.directive';
import { OverlayHistory } from '../shared/overlay-history.directive';

@Component({
  selector: 'app-home',
  imports: [RouterLink, CardIconComponent, DialogFocusDirective],
  providers: [AudioLibrary],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  protected readonly data = inject(InterviewDataService);
  protected readonly active = inject(ActivePreparation);
  protected readonly audio = inject(AudioLibrary);
  protected readonly playback = inject(AudioPlayback);
  protected readonly deletion = inject(DeletionService);
  private readonly destroy = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly overlayHistory = inject(OverlayHistory);
  protected readonly batch = new AudioBatch(this.audio, this.data, this.destroy);
  protected readonly current = signal<Preparation | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly operationError = signal('');
  protected readonly confirmBatch = signal(false);
  protected readonly menu = signal<ResponseCard | null>(null);
  protected readonly viewing = signal<ResponseCard | null>(null);
  protected readonly deleting = signal<ResponseCard | null>(null);
  protected readonly generatingId = signal<string | null>(null);
  protected readonly responses = computed(() => this.current() ? this.data.getResponses(this.current()!.id) : []);
  protected readonly freshness = computed(() => {
    if (!this.current() || this.data.isDemo(this.current()!.id)) return null;
    const states = this.audio.freshness();
    const values = this.responses().map(response => states[response.id] ?? 'unknown');
    if (values.includes('unknown')) return null;
    return {
      updated: values.filter(state => state === 'updated').length,
      changed: values.filter(state => state === 'changed').length,
      missing: values.filter(state => state === 'missing').length,
    };
  });

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    this.loading.set(true); this.error.set(''); this.current.set(null);
    try {
      await this.data.loadPreparations();
      if (this.destroy.destroyed) return;
      const preparations = this.data.preparations();
      const selected = preparations.find(item => item.id === this.active.id()) ??
        (!this.data.importedExamples() ? this.data.demoPreparations.find(item => item.id === this.active.id()) : undefined) ??
        preparations[0];
      if (!selected) { this.active.clear(); return; }
      this.active.select(selected.id);
      this.audio.open(selected.id);
      await this.data.loadResponses(selected.id);
      if (!this.destroy.destroyed) this.current.set(selected);
    } catch (error) {
      if (!this.destroy.destroyed) this.error.set(interviewDataMessage(error));
    } finally {
      if (!this.destroy.destroyed) this.loading.set(false);
    }
  }

  protected async play(response: ResponseCard): Promise<void> {
    const path = this.audio.entries()[response.id]?.storage_path;
    if (!path || this.data.isDemo(this.current()!.id)) { this.viewing.set(response); return; }
    await this.playback.play(response, path);
  }
  protected edit(response: ResponseCard): void {
    const id = this.current()!.id;
    this.overlayHistory.afterClose(() => void this.router.navigate(['/preparations', id, 'responses', response.id, 'edit'], { replaceUrl: true }), true);
    this.menu.set(null);
  }
  protected async generate(response: ResponseCard): Promise<void> {
    if (this.generatingId() || ['waiting', 'pending', 'processing'].includes(this.audio.entries()[response.id]?.state ?? '')) return;
    this.generatingId.set(response.id); this.operationError.set('');
    try { await this.audio.enqueue(response.id, !!this.audio.entries()[response.id]?.storage_path); }
    catch (error) { this.operationError.set(error instanceof Error ? error.message : 'Falha ao solicitar áudio.'); }
    finally { if (!this.destroy.destroyed) this.generatingId.set(null); }
  }
  protected regenerateAll(): void {
    this.confirmBatch.set(false);
    const current = this.current();
    if (current) void this.batch.generateAll(current.id, () => this.responses());
  }
  protected async deleteResponse(response: ResponseCard): Promise<void> {
    if (this.deletion.busy() || !this.current()) return;
    if (this.playback.selectedId() === response.id) this.playback.stop();
    this.operationError.set('');
    try {
      await this.deletion.begin(this.current()!.id, response.id);
      await this.data.loadResponses(this.current()!.id);
      await this.audio.refresh();
      this.deleting.set(null);
    } catch { this.operationError.set('A exclusão não foi concluída. Tente novamente para retomá-la.'); }
  }
}

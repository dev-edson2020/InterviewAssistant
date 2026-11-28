import { Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { ResponseCard } from '../../core/models/response-card.model';
import { AudioLibrary } from '../../core/services/audio-library.service';
import { PlaybackSettings } from '../../core/services/playback-settings.service';

const messages = {
  waiting: 'Pendente — Aguardando computador',
  pending: 'Pendente',
  processing: 'Processando',
  ready: 'Áudio disponível',
  failed: 'Falha na geração',
};

@Component({
  selector: 'app-audio-player',
  templateUrl: './audio-player.html',
  styleUrl: './audio-player.scss',
})
export class AudioPlayer {
  private readonly library = inject(AudioLibrary);
  private readonly settings = inject(PlaybackSettings);
  private readonly destroy = inject(DestroyRef);
  private readonly media = viewChild.required<ElementRef<HTMLAudioElement>>('media');
  private request = 0;
  private expires = 0;
  private recovered = false;
  private resumeAt = 0;
  readonly response = input<ResponseCard | null>(null);
  readonly demo = input(false);
  readonly generationDisabled = input(false);
  protected readonly entry = computed(() => this.library.entries()[this.response()?.id ?? '']);
  protected readonly path = computed(() => this.entry()?.storage_path ?? '');
  protected readonly generating = signal(false);
  protected readonly connecting = signal(false);
  protected readonly playing = signal(false);
  protected readonly repeat = signal(false);
  protected readonly elapsed = signal(0);
  protected readonly measured = signal(0);
  protected readonly error = signal('');
  protected readonly duration = computed(() => this.measured() || this.entry()?.duration_seconds || 0);
  protected readonly active = computed(() => ['waiting', 'pending', 'processing'].includes(this.entry()?.state ?? ''));
  protected readonly state = computed(() => {
    if (this.error()) return this.error();
    if (this.demo()) return 'Áudio disponível nas suas respostas';
    if (this.generating()) return 'Enviando solicitação…';
    if (this.connecting()) return 'Abrindo áudio…';
    const entry = this.entry();
    if (entry?.error_message === 'response_changed') return 'Resposta alterada. Gere novamente.';
    if (entry?.error_message === 'storage_limit') return 'Limite de armazenamento atingido.';
    return entry ? messages[entry.state] : this.response() ? 'Nenhum áudio gerado' : 'Escolha uma resposta';
  });

  constructor() {
    effect((onCleanup) => {
      this.response()?.id;
      const path = this.path();
      const audio = this.media()?.nativeElement;
      if (!audio) return;
      onCleanup(() => {
        this.request++;
        if (audio.hasAttribute('src')) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        this.expires = 0;
        this.resumeAt = 0;
      });
      this.connecting.set(false);
      this.generating.set(false);
      this.playing.set(false);
      this.elapsed.set(0);
      this.measured.set(0);
      this.error.set('');
      this.repeat.set(false);
      if (path) untracked(() => void this.prepare());
    });
  }

  protected async queue(): Promise<void> {
    const response = this.response();
    if (!response || this.demo() || this.generating() || this.active() || this.generationDisabled()) return;
    this.generating.set(true);
    this.error.set('');
    try {
      await this.library.enqueue(response.id, !!this.path());
    } catch (error) {
      if (this.response()?.id === response.id && !this.destroy.destroyed) {
        this.error.set(error instanceof Error ? error.message : 'Falha ao solicitar o áudio.');
      }
    } finally {
      if (this.response()?.id === response.id && !this.destroy.destroyed) this.generating.set(false);
    }
  }

  protected async toggle(): Promise<void> {
    const audio = this.media().nativeElement;
    audio.playbackRate = this.settings.speed();
    if (!audio.paused) {
      audio.pause();
      return;
    }
    this.recovered = false;
    await this.play();
  }

  private async prepare(): Promise<void> {
    const path = this.path();
    if (!path || this.connecting()) return;
    const request = ++this.request;
    this.connecting.set(true);
    try {
      const url = await this.library.url(path);
      if (request !== this.request || path !== this.path() || this.destroy.destroyed) return;
      this.resumeAt = this.elapsed();
      this.media().nativeElement.src = url;
      this.expires = Date.now() + 540_000;
    } catch {
      if (request === this.request && !this.destroy.destroyed) {
        this.error.set('Não foi possível abrir o áudio. Tente reproduzir novamente.');
      }
    } finally {
      if (request === this.request && !this.destroy.destroyed) this.connecting.set(false);
    }
  }

  private async play(forceRenewal = false): Promise<void> {
    const path = this.path();
    if (!path || this.connecting()) return;
    const audio = this.media().nativeElement;
    const previousRequest = this.request;
    this.error.set('');
    if (forceRenewal || !audio.hasAttribute('src') || Date.now() >= this.expires) {
      await this.prepare();
      if (previousRequest + 1 !== this.request || path !== this.path() ||
          this.destroy.destroyed || Date.now() >= this.expires) return;
    }
    const request = ++this.request;
    try {
      await audio.play();
    } catch {
      if (request === this.request && path === this.path() && !this.destroy.destroyed) {
        this.error.set('Não foi possível reproduzir. Toque em reproduzir para tentar novamente.');
      }
    }
  }

  protected mediaError(): void {
    if (!this.path() || !this.media().nativeElement.hasAttribute('src')) return;
    if (this.recovered) {
      this.error.set('Áudio indisponível. Tente reproduzir novamente.');
      return;
    }
    this.recovered = true;
    this.expires = 0;
    void this.play(true);
  }

  protected updateTime(): void {
    const audio = this.media().nativeElement;
    if (Number.isFinite(audio.duration)) this.measured.set(audio.duration);
    this.elapsed.set(audio.currentTime);
  }

  protected metadata(): void {
    const audio = this.media().nativeElement;
    if (this.resumeAt && this.resumeAt < audio.duration) audio.currentTime = this.resumeAt;
    this.resumeAt = 0;
    this.updateTime();
  }

  protected seek(event: Event): void {
    const audio = this.media().nativeElement;
    if (Number.isFinite(audio.duration)) {
      audio.currentTime = Number((event.target as HTMLInputElement).value);
      this.updateTime();
    }
  }

  protected formatTime(value: number): string {
    const seconds = Math.floor(value);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
}

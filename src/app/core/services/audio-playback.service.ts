import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ResponseCard } from '../models/response-card.model';
import { InterviewDataService } from './interview-data.service';
import { PlaybackSettings } from './playback-settings.service';

@Injectable({ providedIn: 'root' })
export class AudioPlayback {
  private readonly data = inject(InterviewDataService);
  private readonly settings = inject(PlaybackSettings);
  private readonly media = inject(DOCUMENT).createElement('audio');
  private request = 0;
  private path = '';
  private expires = 0;
  private owner: string | null = null;
  readonly response = signal<ResponseCard | null>(null);
  readonly selectedId = computed(() => this.response()?.id ?? null);
  readonly playing = signal(false);
  readonly connecting = signal(false);
  readonly elapsed = signal(0);
  readonly duration = signal(0);
  readonly repeat = signal(false);
  readonly error = signal('');

  constructor() {
    this.media.preload = 'none';
    this.media.addEventListener('play', () => this.playing.set(true));
    this.media.addEventListener('pause', () => this.playing.set(false));
    this.media.addEventListener('ended', () => this.playing.set(false));
    this.media.addEventListener('timeupdate', () => this.updateTime());
    this.media.addEventListener('loadedmetadata', () => this.updateTime());
    this.media.addEventListener('error', () => this.error.set('Falha ao carregar o áudio. Toque para tentar novamente.'));
    effect(() => {
      const owner = this.data.audioOwner?.() ?? null;
      if (this.owner && this.owner !== owner) this.stop();
      this.owner = owner;
    });
  }

  async play(response: ResponseCard, path: string): Promise<void> {
    if (this.selectedId() === response.id && this.path === path && !this.media.paused) {
      this.media.pause();
      return;
    }
    const switching = this.selectedId() !== response.id || this.path !== path;
    if (switching) {
      this.stop();
      this.response.set(response);
      this.path = path;
    }
    const request = ++this.request;
    this.error.set('');
    this.connecting.set(true);
    try {
      if (!this.media.getAttribute('src') || Date.now() >= this.expires) {
        const scope = this.data.audioSession();
        const position = switching ? 0 : this.media.currentTime;
        const { data, error } = await scope.client.storage.from('interview-audios').createSignedUrl(path, 600);
        if (request !== this.request || this.data.audioSession() !== scope) return;
        if (error || !data?.signedUrl) throw error ?? new Error('URL indisponível');
        this.media.src = data.signedUrl;
        if (position) this.media.currentTime = position;
        this.expires = Date.now() + 540_000;
      }
      if (request !== this.request) return;
      this.media.playbackRate = this.settings.speed();
      this.media.loop = this.repeat();
      await this.media.play();
    } catch {
      if (request === this.request) this.error.set('Não foi possível reproduzir. Toque para tentar novamente.');
    } finally {
      if (request === this.request) this.connecting.set(false);
    }
  }

  toggle(): Promise<void> {
    const response = this.response();
    return response && this.path ? this.play(response, this.path) : Promise.resolve();
  }
  toggleRepeat(): void { this.repeat.update(value => !value); this.media.loop = this.repeat(); }
  seek(value: number): void { if (this.duration()) { this.media.currentTime = value; this.updateTime(); } }
  stop(): void {
    this.request++;
    if (this.media.hasAttribute('src')) { this.media.pause(); this.media.removeAttribute('src'); this.media.load(); }
    this.path = ''; this.expires = 0; this.response.set(null); this.playing.set(false); this.connecting.set(false);
    this.elapsed.set(0); this.duration.set(0); this.repeat.set(false); this.error.set('');
  }
  private updateTime(): void {
    this.elapsed.set(this.media.currentTime || 0);
    this.duration.set(Number.isFinite(this.media.duration) ? this.media.duration : 0);
  }
}

import { Component, inject } from '@angular/core';
import { AudioPlayback } from '../core/services/audio-playback.service';

@Component({ selector: 'app-persistent-player', templateUrl: './persistent-player.html', styleUrl: './persistent-player.scss' })
export class PersistentPlayer {
  protected readonly playback = inject(AudioPlayback);
  protected seek(event: Event): void { this.playback.seek(Number((event.target as HTMLInputElement).value)); }
  protected time(value: number): string { const seconds = Math.floor(value); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
}

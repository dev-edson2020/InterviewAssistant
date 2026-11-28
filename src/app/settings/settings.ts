import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { NoticeComponent } from '../shared/notice.component';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, NoticeComponent],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  protected readonly playback = inject(PlaybackSettings);
  protected readonly selectedSpeed = signal(1);
  protected readonly selectedVoice = signal<'pf_dora' | 'pm_alex' | 'pm_santa'>('pf_dora');
  protected readonly saved = signal(false);
  constructor() { effect(() => { this.selectedSpeed.set(this.playback.speed()); this.selectedVoice.set(this.playback.voice()); }); }
  protected changeSpeed(event: Event): void {
    this.saved.set(false); this.selectedSpeed.set(Number((event.target as HTMLSelectElement).value));
  }
  protected changeVoice(event: Event): void { this.saved.set(false); this.selectedVoice.set((event.target as HTMLSelectElement).value as 'pf_dora' | 'pm_alex' | 'pm_santa'); }
  protected async save(): Promise<void> { this.saved.set(await this.playback.save(this.selectedVoice(), this.selectedSpeed())); }
}

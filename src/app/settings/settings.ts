import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { NoticeComponent } from '../shared/notice.component';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, NoticeComponent],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings implements OnDestroy {
  protected readonly playback = inject(PlaybackSettings);
  protected readonly selectedSpeed = signal(1);
  protected readonly selectedVoice = signal('pt-BR-AntonioNeural');
  protected readonly selectedGenerationSpeed = signal(0.9);
  protected readonly maleVoices = computed(() => this.playback.voices().filter(v => v.gender === 'Male'));
  protected readonly femaleVoices = computed(() => this.playback.voices().filter(v => v.gender === 'Female'));
  protected readonly otherVoices = computed(() => this.playback.voices().filter(v => !['Male', 'Female'].includes(v.gender)));
  protected readonly selectedVoiceAvailable = computed(() => this.playback.voices().some(v => v.id === this.selectedVoice()));
  protected readonly sampleError = signal('');
  private sample?: HTMLAudioElement;
  protected readonly saved = signal(false);
  constructor() { effect(() => { this.selectedSpeed.set(this.playback.speed()); this.selectedVoice.set(this.playback.voice()); this.selectedGenerationSpeed.set(this.playback.generationSpeed()); }); }
  protected changeSpeed(event: Event): void {
    this.saved.set(false); this.selectedSpeed.set(Number((event.target as HTMLSelectElement).value));
  }
  protected changeVoice(event: Event): void { this.saved.set(false); this.selectedVoice.set((event.target as HTMLSelectElement).value); }
  protected changeGenerationSpeed(event: Event): void { this.saved.set(false); this.selectedGenerationSpeed.set(Number((event.target as HTMLSelectElement).value)); }
  protected async preview(): Promise<void> {
    this.sample?.pause(); this.sampleError.set('');
    const voice = this.playback.voices().find(item => item.id === this.selectedVoice());
    if (!voice) return;
    this.sample = new Audio(`data:audio/mpeg;base64,${voice.sample}`);
    try { await this.sample.play(); } catch { this.sampleError.set('Não foi possível reproduzir a amostra.'); }
  }
  protected async save(): Promise<void> { this.saved.set(await this.playback.save(this.selectedVoice(), this.selectedSpeed(), this.selectedGenerationSpeed())); }
  ngOnDestroy(): void { this.sample?.pause(); }
}

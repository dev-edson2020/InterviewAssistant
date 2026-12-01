import { Component, computed, DestroyRef, effect, inject, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { NoticeComponent } from '../shared/notice.component';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AudioLibrary } from '../core/services/audio-library.service';
import { AudioBatch } from '../core/services/audio-batch';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, NoticeComponent],
  providers: [AudioLibrary],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings implements OnDestroy {
  protected readonly data = inject(InterviewDataService);
  protected readonly audio = inject(AudioLibrary);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly batch = new AudioBatch(this.audio, this.data, this.destroyRef);
  protected readonly preparationId = signal('');
  protected readonly audioError = signal('');
  protected readonly loadingAudio = signal(false);
  protected readonly preparations = computed(() => this.data.preparations().length ? this.data.preparations() : this.data.demoPreparations);
  protected readonly responses = computed(() => this.data.getResponses(this.preparationId()));
  protected readonly summary = computed(() => {
    if (!this.preparationId() || this.data.isDemo(this.preparationId())) return null;
    const states = this.audio.freshness();
    const values = this.responses().map(response => states[response.id] ?? 'unknown');
    if (values.includes('unknown') || this.audio.loading()) return null;
    return { updated: values.filter(state => state === 'updated').length,
      changed: values.filter(state => state === 'changed').length,
      missing: values.filter(state => state === 'missing').length };
  });
  private preparationRequest = 0;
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
  constructor() {
    effect(() => { this.selectedSpeed.set(this.playback.speed()); this.selectedVoice.set(this.playback.voice()); this.selectedGenerationSpeed.set(this.playback.generationSpeed()); });
    void this.data.loadPreparations().catch(() => this.audioError.set('Não foi possível carregar as preparações.'));
  }
  protected async selectPreparation(event: Event): Promise<void> {
    const id = (event.target as HTMLSelectElement).value;
    const request = ++this.preparationRequest;
    this.preparationId.set(id); this.audioError.set(''); this.batch.batchMessage.set('');
    this.audio.open(id);
    if (!id) return;
    this.loadingAudio.set(true);
    try { await this.data.loadResponses(id); }
    catch { if (request === this.preparationRequest) this.audioError.set('Não foi possível carregar as respostas.'); }
    finally { if (request === this.preparationRequest) this.loadingAudio.set(false); }
  }
  protected generateAll(): Promise<void> { return this.batch.generateAll(this.preparationId(), () => this.responses()); }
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

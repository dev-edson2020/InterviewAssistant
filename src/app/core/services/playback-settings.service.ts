import { effect, inject, Injectable, signal } from '@angular/core';
import { InterviewDataService } from './interview-data.service';

export interface EdgeVoice { id: string; gender: string; sample: string }

@Injectable({ providedIn: 'root' })
export class PlaybackSettings {
  private readonly data = inject(InterviewDataService);
  private legacyVoice = 'pf_dora';
  readonly speed = signal(1);
  readonly voice = signal('pt-BR-AntonioNeural');
  readonly generationSpeed = signal(0.9);
  readonly voices = signal<EdgeVoice[]>([]);
  readonly catalogError = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly loaded = signal(false);

  constructor() {
    effect(() => {
      const owner = this.data.audioOwner?.();
      this.speed.set(1);
      this.voice.set('pt-BR-AntonioNeural');
      this.generationSpeed.set(0.9);
      this.voices.set([]);
      this.legacyVoice = 'pf_dora';
      this.loaded.set(false);
      this.error.set('');
      if (owner) { void this.load(owner); void this.refreshVoices(); }
    });
  }

  private async load(owner: string): Promise<void> {
    const scope = this.data.audioSession();
    const { data, error } = await scope.client.from('interview_user_preferences')
      .select('voice,edge_voice,generation_speed,playback_speed').eq('user_id', owner)
      .setHeader('Authorization', `Bearer ${scope.accessToken}`).maybeSingle();
    if (this.data.audioOwner() !== owner || this.data.audioSession() !== scope) return;
    if (error) { this.error.set('Não foi possível carregar as preferências.'); return; }
    if (data) {
      this.legacyVoice = data.voice;
      if (/^pt-BR-[A-Za-z0-9]+Neural$/.test(data.edge_voice)) this.voice.set(data.edge_voice);
      this.generationSpeed.set(Number(data.generation_speed));
      this.setSpeed(Number(data.playback_speed));
    }
    this.loaded.set(true);
  }

  async refreshVoices(): Promise<void> {
    const scope = this.data.audioSession();
    try {
      const { data, error } = await scope.client.from('interview_edge_voice_catalog')
        .select('voices').eq('user_id', scope.userId)
        .setHeader('Authorization', `Bearer ${scope.accessToken}`).maybeSingle();
      if (this.data.audioSession() !== scope) return;
      if (error) throw error;
      const voices: EdgeVoice[] = Array.isArray(data?.voices) ? data.voices.filter((v: EdgeVoice) =>
        typeof v.id === 'string' && /^pt-BR-[A-Za-z0-9]+Neural$/.test(v.id) &&
        typeof v.sample === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(v.sample)) : [];
      this.voices.set(voices);
      this.catalogError.set(voices.length ? '' : 'Inicie o agente para carregar as vozes disponíveis.');
    } catch { if (this.data.audioSession() === scope) this.catalogError.set('Não foi possível carregar as vozes. Verifique o agente e tente novamente.'); }
  }

  async save(voice: string, speed: number, generationSpeed: number): Promise<boolean> {
    if (!this.loaded() || this.saving() || !this.voices().some(item => item.id === voice) || !Number.isFinite(speed) || speed < 0.5 || speed > 2 ||
        !Number.isFinite(generationSpeed) || generationSpeed < 0.65 || generationSpeed > 1) return false;
    const scope = this.data.audioSession();
    this.saving.set(true); this.error.set('');
    try {
      const { error } = await scope.client.from('interview_user_preferences')
        .upsert({ user_id: scope.userId, voice: this.legacyVoice, edge_voice: voice, generation_speed: generationSpeed, playback_speed: speed })
        .setHeader('Authorization', `Bearer ${scope.accessToken}`);
      if (this.data.audioSession() !== scope) return false;
      if (error) throw error;
      this.voice.set(voice); this.generationSpeed.set(generationSpeed); this.setSpeed(speed);
      return true;
    } catch {
      this.error.set('Não foi possível salvar as preferências. Tente novamente.');
      return false;
    } finally { this.saving.set(false); }
  }

  setSpeed(value: number): void {
    if (Number.isFinite(value) && value >= 0.5 && value <= 2) this.speed.set(value);
  }
}

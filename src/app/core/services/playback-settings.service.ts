import { effect, inject, Injectable, signal } from '@angular/core';
import { InterviewDataService } from './interview-data.service';

@Injectable({ providedIn: 'root' })
export class PlaybackSettings {
  private readonly data = inject(InterviewDataService);
  readonly speed = signal(1);
  readonly voice = signal<'pf_dora' | 'pm_alex' | 'pm_santa'>('pf_dora');
  readonly error = signal('');
  readonly saving = signal(false);

  constructor() {
    effect(() => {
      const owner = this.data.audioOwner?.();
      this.speed.set(1);
      this.voice.set('pf_dora');
      this.error.set('');
      if (owner) void this.load(owner);
    });
  }

  private async load(owner: string): Promise<void> {
    const scope = this.data.audioSession();
    const { data, error } = await scope.client.from('interview_user_preferences')
      .select('voice,playback_speed').eq('user_id', owner)
      .setHeader('Authorization', `Bearer ${scope.accessToken}`).maybeSingle();
    if (this.data.audioOwner() !== owner || this.data.audioSession() !== scope) return;
    if (error) { this.error.set('Não foi possível carregar as preferências.'); return; }
    if (data) {
      if (['pf_dora', 'pm_alex', 'pm_santa'].includes(data.voice)) this.voice.set(data.voice);
      this.setSpeed(Number(data.playback_speed));
    }
  }

  async save(voice: 'pf_dora' | 'pm_alex' | 'pm_santa', speed: number): Promise<boolean> {
    if (this.saving() || !Number.isFinite(speed) || speed < 0.5 || speed > 2) return false;
    const scope = this.data.audioSession();
    this.saving.set(true); this.error.set('');
    try {
      const { error } = await scope.client.from('interview_user_preferences')
        .upsert({ user_id: scope.userId, voice, playback_speed: speed })
        .setHeader('Authorization', `Bearer ${scope.accessToken}`);
      if (this.data.audioSession() !== scope) return false;
      if (error) throw error;
      this.voice.set(voice); this.setSpeed(speed);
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

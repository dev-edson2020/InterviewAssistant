import { PlaybackSettings } from './playback-settings.service';
import { TestBed } from '@angular/core/testing';
import { InterviewDataService } from './interview-data.service';
import { signal } from '@angular/core';

describe('PlaybackSettings', () => {
  it('mantém a velocidade válida e rejeita valores fora do intervalo', () => {
    TestBed.configureTestingModule({ providers: [{ provide: InterviewDataService, useValue: { audioOwner: signal(null) } }] });
    const settings = TestBed.inject(PlaybackSettings);
    settings.setSpeed(1.25);
    expect(settings.speed()).toBe(1.25);
    settings.setSpeed(9);
    expect(settings.speed()).toBe(1.25);
  });

  it('salva voz e velocidades independentes na sessão autenticada', async () => {
    const setHeader = vi.fn().mockResolvedValue({ error: null });
    const upsert = vi.fn().mockReturnValue({ setHeader });
    const scope = { userId: 'owner', accessToken: 'token', client: { from: vi.fn().mockReturnValue({ upsert }) } };
    TestBed.configureTestingModule({ providers: [{ provide: InterviewDataService, useValue: { audioOwner: signal(null), audioSession: () => scope } }] });
    const settings = TestBed.inject(PlaybackSettings);
    settings.loaded.set(true);
    settings.voices.set([{ id: 'pt-BR-FranciscaNeural', gender: 'Female', sample: 'YWJj' }]);
    expect(await settings.save('pt-BR-FranciscaNeural', 1.25, 0.75)).toBe(true);
    expect(upsert).toHaveBeenCalledWith({ user_id: 'owner', voice: 'pf_dora', edge_voice: 'pt-BR-FranciscaNeural', generation_speed: 0.75, playback_speed: 1.25 });
    expect(settings.voice()).toBe('pt-BR-FranciscaNeural');
    expect(settings.speed()).toBe(1.25);
    expect(settings.generationSpeed()).toBe(0.75);
    expect(await settings.save('pt-BR-InexistenteNeural', 1, 0.9)).toBe(false);
  });
});

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AudioLibrary } from '../core/services/audio-library.service';
import { ResponseList } from './response-list';

describe('reprodução nos cards', () => {
  it('reproduz, pausa e troca de resposta usando um único elemento de mídia', async () => {
    const responses = [
      { id: 'one', title: 'Primeira', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
      { id: 'two', title: 'Segunda', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
    ];
    const entries = signal({ one: { storage_path: 'one.mp3', state: 'ready', duration_seconds: 10 }, two: { storage_path: 'two.mp3', state: 'ready', duration_seconds: 12 } });
    const url = vi.fn(async (path: string) => `https://example.test/${path}`);
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => responses,
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, url, open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const root = harness.routeNativeElement!;
    const cards = root.querySelectorAll<HTMLButtonElement>('.response-card__body');
    expect(cards[0].querySelector('.response-card__title')?.textContent?.trim()).toBe('Primeira');
    expect(cards[1].querySelector('.response-card__title')?.textContent?.trim()).toBe('Segunda');
    expect(root.querySelectorAll('audio')).toHaveLength(1);
    cards[0].click();
    await harness.fixture.whenStable();
    expect(url).toHaveBeenCalledWith('one.mp3');
    expect(play).toHaveBeenCalledTimes(1);
    Object.defineProperty(root.querySelector('audio')!, 'paused', { configurable: true, value: false });
    cards[0].click();
    expect(pause).toHaveBeenCalled();
    cards[1].click();
    await harness.fixture.whenStable();
    expect(url).toHaveBeenCalledWith('two.mp3');
    expect(play).toHaveBeenCalledTimes(2);
    expect(cards[0].querySelector('.response-card__title')?.textContent?.trim()).toBe('Primeira');
    vi.restoreAllMocks();
  }, 15000);

  it('não oferece geração repetida enquanto aguarda o agente', async () => {
    const entries = signal({ one: { storage_path: null, state: 'waiting', duration_seconds: null } });
    const responses = [{ id: 'one', title: 'Teste final', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false }];
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => responses,
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.querySelector('.response-card__title')?.textContent?.trim()).toBe('Teste final');
    expect(root.querySelector('.response-card__status')?.textContent?.trim()).toBe('Sem áudio');
    expect(root.querySelector('.response-card__actions button')).toBeNull();
  });
});

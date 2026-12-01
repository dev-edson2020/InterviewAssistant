import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AudioLibrary } from '../core/services/audio-library.service';
import { ResponseList } from './response-list';
import { ResponseEditor } from '../response-editor/response-editor';
import { AudioPlayback } from '../core/services/audio-playback.service';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { Router } from '@angular/router';

@Component({ template: '<p>Outra tela</p>' })
class OtherScreen {}

describe('reprodução nos cards', () => {
  it('retorna à lista de preparações quando a preparação está indisponível', async () => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }, { path: 'preparations', component: OtherScreen }]),
      { provide: InterviewDataService, useValue: { isDemo: () => true, getResponses: () => [], loadPreparation: async () => { throw new Error('Indisponível'); } } },
    ] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { open: () => {} } }] } });
    const harness = await RouterTestingHarness.create('/preparations/ausente/responses');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Preparação indisponível');
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/preparations');
    expect(harness.routeNativeElement?.textContent).toContain('Outra tela');
  });

  it('atualiza a duração do card quando a biblioteca recebe o áudio concluído', async () => {
    const response = { id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false };
    const entries = signal({ one: { storage_path: 'one.mp3', state: 'ready', duration_seconds: 0.72 } });
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }, { path: 'preparations', component: OtherScreen }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, freshness: signal({}), open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.response-card__time')?.textContent?.trim()).toBe('0:00');
    entries.set({ one: { storage_path: 'new.mp3', state: 'ready', duration_seconds: 45.96 } });
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.response-card__time')?.textContent?.trim()).toBe('0:45');
    const back = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a[aria-label="Voltar às preparações"]')!;
    back.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/preparations');
    expect(harness.routeNativeElement?.textContent).toContain('Outra tela');
  });

  it('reproduz, pausa e troca de resposta usando um único elemento de mídia', async () => {
    const responses = [
      { id: 'one', title: 'Primeira', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
      { id: 'two', title: 'Segunda', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
    ];
    const entries = signal({ one: { storage_path: 'one.mp3', state: 'ready', duration_seconds: 10 }, two: { storage_path: 'two.mp3', state: 'ready', duration_seconds: 12 } });
    const url = vi.fn(async (path: string) => `https://example.test/${path}`);
    const signed = vi.fn(async (path: string) => ({ data: { signedUrl: await url(path) }, error: null }));
    const scope = { client: { storage: { from: () => ({ createSignedUrl: signed }) } } };
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }, { path: 'other', component: OtherScreen }]), { provide: PlaybackSettings, useValue: { speed: signal(1) } }, {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => responses, audioOwner: signal('owner'), audioSession: () => scope,
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, freshness: signal({}), url, open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const root = harness.routeNativeElement!;
    const cards = root.querySelectorAll<HTMLElement>('.response-card__body');
    expect(cards[0].querySelector('.response-card__title')?.textContent?.trim()).toBe('Primeira');
    expect(cards[1].querySelector('.response-card__title')?.textContent?.trim()).toBe('Segunda');
    const media = (TestBed.inject(AudioPlayback) as unknown as { media: HTMLAudioElement }).media;
    cards[0].querySelector<HTMLButtonElement>('.response-card__play')!.click();
    await harness.fixture.whenStable();
    expect(url).toHaveBeenCalledWith('one.mp3');
    expect(play).toHaveBeenCalledTimes(1);
    Object.defineProperty(media, 'paused', { configurable: true, value: false });
    cards[0].querySelector<HTMLButtonElement>('.response-card__play')!.click();
    expect(pause).toHaveBeenCalled();
    cards[1].querySelector<HTMLButtonElement>('.response-card__play')!.click();
    await harness.fixture.whenStable();
    expect(url).toHaveBeenCalledWith('two.mp3');
    expect(play).toHaveBeenCalledTimes(2);
    expect(cards[0].querySelector('.response-card__title')?.textContent?.trim()).toBe('Primeira');
    pause.mockClear();
    await TestBed.inject(Router).navigateByUrl('/other');
    expect(TestBed.inject(AudioPlayback).selectedId()).toBe('two');
    expect(pause).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  }, 15000);

  it('mantém a tela de respostas focada nos cards, sem painel de gerenciamento em lote', async () => {
    const response = { id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false };
    const entries = signal({});
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'preparations/:preparationId/responses', component: ResponseList },
    ]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: {
      entries, freshness: signal({}), open: () => {}, error: signal(''), loading: signal(false),
    } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.querySelector('.audio-batch')).toBeNull();
    expect(root.querySelector('.active-preparation')).toBeNull();
    expect(root.querySelector('.response-card')).not.toBeNull();
    expect(root.querySelector('#responses-heading')?.textContent).toContain('Suas respostas');
  });

  it('permite regenerar individualmente um áudio existente pelo menu', async () => {
    const response = { id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: true };
    const entries = signal({ one: { response_id: 'one', storage_path: 'one.mp3', state: 'ready', duration_seconds: 10 } });
    const enqueue = vi.fn(async () => {});
    const audio = { entries, freshness: signal({}), enqueue, open: () => {}, error: signal(''), loading: signal(false) };
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.card-menu-trigger')!.click();
    harness.detectChanges();
    const action = [...harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('.bottom-sheet button')]
      .find(button => button.textContent?.includes('Regenerar áudio'))!;
    action.click();
    await harness.fixture.whenStable();
    expect(enqueue).toHaveBeenCalledWith('one', true);
  });

  it('exibe estados reais e permite regenerar diretamente no card', async () => {
    const response = { id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: true };
    const entries = signal({ one: { storage_path: 'one.mp3', state: 'ready', duration_seconds: 10 } });
    const freshness = signal({ one: 'changed' });
    const enqueue = vi.fn(async () => {});
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, freshness, enqueue, open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    const state = () => root.querySelector('.response-card__audio-state')?.textContent?.trim();
    expect(state()).toContain('Áudio desatualizado');
    root.querySelector<HTMLButtonElement>('.response-card__audio-state--action')!.click();
    await harness.fixture.whenStable();
    expect(enqueue).toHaveBeenCalledWith('one', true);
    entries.set({ one: { storage_path: 'one.mp3', state: 'processing', duration_seconds: 10 } }); harness.detectChanges();
    expect(state()).toBe('Gerando áudio');
    expect(root.querySelector('.response-card__audio-state--action')).toBeNull();
    entries.set({ one: { storage_path: 'one.mp3', state: 'failed', duration_seconds: 10 } }); harness.detectChanges();
    expect(state()).toContain('Tentar novamente');
    entries.set({ one: { storage_path: 'new.mp3', state: 'ready', duration_seconds: 10 } }); freshness.set({ one: 'updated' }); harness.detectChanges();
    expect(root.querySelector('.response-card__audio-state')).toBeNull();
    expect(root.querySelector('.response-card__play')).not.toBeNull();
  });

  it('não oferece geração repetida enquanto aguarda o agente', async () => {
    const entries = signal({ one: { storage_path: null, state: 'waiting', duration_seconds: null } });
    const responses = [{ id: 'one', title: 'Teste final', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false }];
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => responses,
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, freshness: signal({}), open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.querySelector('.response-card__title')?.textContent?.trim()).toBe('Teste final');
    expect(root.querySelector('.response-card__audio-state')?.textContent?.trim()).toBe('Aguardando agente');
    expect(root.querySelector('.response-card__audio-state--action')).toBeNull();
    expect(root.querySelector('.response-card__actions button')).toBeNull();
  });
  it.each([true, false])('abre o editor pelo menu com ?udio dispon?vel: %s', async (hasAudio) => {
    const response = { id: 'r', title: 'Resposta existente', answer: 'Texto existente', category: 'Geral', icon: 'team', color: '#123456', audioAvailable: hasAudio };
    const entries = signal(hasAudio ? { r: { storage_path: 'r.mp3', state: 'ready', duration_seconds: 10 } } : {});
    const data = { isDemo: () => false, getResponses: () => [response],
      loadPreparation: async () => ({ id: 'p', title: 'Prepara??o' }), loadResponses: async () => {},
      loadResponse: vi.fn().mockResolvedValue({ response, updatedAt: 'v1' }) };
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'preparations/:preparationId/responses', component: ResponseList },
      { path: 'preparations/:preparationId/responses/:responseId/edit', component: ResponseEditor },
    ]), { provide: InterviewDataService, useValue: data }] });
    const audio = { entries, freshness: signal({}), open: () => {}, error: signal(''), loading: signal(false) };
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    TestBed.overrideComponent(ResponseEditor, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    (harness.routeNativeElement!.querySelector('.card-menu-trigger') as HTMLButtonElement).click();
    harness.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate');
    (harness.routeNativeElement!.querySelector('.bottom-sheet a') as HTMLAnchorElement).click();
    harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/preparations', 'p', 'responses', 'r', 'edit'], { replaceUrl: true });
    await navigate.mock.results[0].value; await harness.fixture.whenStable(); harness.detectChanges();
    expect(router.url).toBe('/preparations/p/responses/r/edit');
    expect(data.loadResponse).toHaveBeenCalledWith('p', 'r');
    const editor = harness.routeNativeElement!;
    expect(editor.querySelector<HTMLInputElement>('input[name=title]')?.value).toBe(response.title);
    expect(editor.querySelector<HTMLTextAreaElement>('textarea[name=answer]')?.value).toBe(response.answer);
    (editor.querySelector('.appearance__toggle') as HTMLButtonElement).click(); harness.detectChanges();
    expect(editor.querySelector('[aria-label="Equipe"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(editor.querySelector('.appearance__selection')).toBeNull();
    expect(editor.querySelector('.appearance__toggle-summary')?.textContent).not.toContain('#123456');
    expect(editor.querySelector('[data-tab="colors"]')).toBeNull();
    expect(editor.querySelector('[aria-label="Equipe"]')?.getAttribute('aria-pressed')).toBe('true');
  }, 15000);

});

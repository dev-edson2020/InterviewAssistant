import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AudioLibrary } from '../core/services/audio-library.service';
import { ResponseList } from './response-list';
import { ResponseEditor } from '../response-editor/response-editor';
import { Router } from '@angular/router';

describe('reprodução nos cards', () => {
  it('atualiza a duração do card quando a biblioteca recebe o áudio concluído', async () => {
    const response = { id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false };
    const entries = signal({ one: { storage_path: 'one.mp3', state: 'ready', duration_seconds: 0.72 } });
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'preparations/:preparationId/responses', component: ResponseList }]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: { entries, open: () => {}, error: signal(''), loading: signal(false) } }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.response-card__time')?.textContent?.trim()).toBe('0:00');
    entries.set({ one: { storage_path: 'new.mp3', state: 'ready', duration_seconds: 45.96 } });
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.response-card__time')?.textContent?.trim()).toBe('0:45');
  });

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

  it('gera em lote somente os cards sem áudio pronto e atualiza o progresso', async () => {
    const responses = [
      { id: 'ready', title: 'Já pronto', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
      { id: 'missing', title: 'Sem áudio', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: false },
    ];
    const entries = signal({ ready: { response_id: 'ready', storage_path: 'ready.mp3', state: 'ready', duration_seconds: 12 } });
    const enqueue = vi.fn(async (id: string) => {
      entries.update((current) => ({ ...current, [id]: { response_id: id, storage_path: id + '.mp3', state: 'ready', duration_seconds: 10 } }));
    });
    const audio = { entries, open: () => {}, error: signal(''), loading: signal(false), refresh: vi.fn(async () => {}),
      enqueue, url: vi.fn() };
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'preparations/:preparationId/responses', component: ResponseList },
    ]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => responses,
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const button = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.audio-batch__button')!;
    expect(button.textContent).toContain('Gerar todos os áudios');
    button.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith('missing', false);
    expect(harness.routeNativeElement!.querySelector('.audio-batch__message')?.textContent).toContain('Todos os áudios');
  });

  it('permite regenerar um áudio pronto usando substituição explícita', async () => {
    const response = { id: 'r', title: 'RabbitMQ', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: true };
    const entries = signal({ r: { response_id: 'r', storage_path: 'old.mp3', state: 'ready', duration_seconds: 10 } });
    const enqueue = vi.fn(async () => {});
    const audio = { entries, open: () => {}, error: signal(''), loading: signal(false), enqueue, refresh: vi.fn(async () => {}) };
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: 'preparations/:preparationId/responses', component: ResponseList },
    ]), {
      provide: InterviewDataService, useValue: { isDemo: () => false, getResponses: () => [response],
        loadPreparation: async () => ({ id: 'p', title: 'Preparação' }), loadResponses: async () => {} },
    }] });
    TestBed.overrideComponent(ResponseList, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    const harness = await RouterTestingHarness.create('/preparations/p/responses');
    await harness.fixture.whenStable(); harness.detectChanges();
    (harness.routeNativeElement!.querySelector('.card-menu-trigger') as HTMLButtonElement).click();
    harness.detectChanges();
    const regenerate = [...harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('.bottom-sheet button')]
      .find((button) => button.textContent?.includes('Regenerar áudio'));
    expect(regenerate).toBeTruthy();
    regenerate!.click();
    await harness.fixture.whenStable();
    expect(enqueue).toHaveBeenCalledWith('r', true);
  });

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
    const audio = { entries, open: () => {}, error: signal(''), loading: signal(false) };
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
    expect(editor.querySelector('.appearance__selection')?.textContent).toContain('#123456');
  }, 15000);

});

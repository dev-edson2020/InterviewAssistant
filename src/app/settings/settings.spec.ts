import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AudioLibrary } from '../core/services/audio-library.service';
import { PlaybackSettings } from '../core/services/playback-settings.service';
import { Settings } from './settings';

@Component({ template: '<p>Lista de preparações</p>' })
class PreparationsScreen {}

describe('gerenciamento de áudios nas configurações', () => {
  it('exibe os estados da preparação e usa a geração em lote', async () => {
    const responses = [{ id: 'one', title: 'Resposta', answer: 'Texto', category: 'Geral', icon: 'code', audioAvailable: true }];
    const entries = signal({ one: { response_id: 'one', state: 'ready', storage_path: 'one.mp3' } });
    const enqueue = vi.fn(async () => {});
    const audio = { entries, freshness: signal({ one: 'changed' }), error: signal(''), loading: signal(false), open: vi.fn(), refresh: vi.fn(async () => {}), enqueue };
    const data = { preparations: signal([{ id: 'p', title: 'Preparação' }]), demoPreparations: [], getResponses: () => responses,
      loadPreparations: vi.fn(async () => {}), loadResponses: vi.fn(async () => {}), isDemo: () => false };
    const playback = { speed: signal(1), voice: signal('voice'), generationSpeed: signal(0.9), voices: signal([]),
      loaded: signal(true), saving: signal(false), error: signal(''), catalogError: signal('') };
    TestBed.configureTestingModule({ imports: [Settings], providers: [provideRouter([
      { path: 'configuracoes', component: Settings },
      { path: 'preparations', component: PreparationsScreen },
    ]),
      { provide: InterviewDataService, useValue: data }, { provide: PlaybackSettings, useValue: playback }] });
    TestBed.overrideComponent(Settings, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
    const harness = await RouterTestingHarness.create('/configuracoes');
    const fixture = harness.fixture;
    await fixture.whenStable(); fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = 'p'; select.dispatchEvent(new Event('change'));
    await fixture.whenStable(); fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(section.textContent).toContain('Total: 1');
    expect(section.textContent).toContain('Alterados: 1');
    section.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(enqueue).toHaveBeenCalledWith('one', true);
    (fixture.nativeElement.querySelector('.settings__back') as HTMLAnchorElement).click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/preparations');
    expect(harness.routeNativeElement?.textContent).toContain('Lista de preparações');
  });
});

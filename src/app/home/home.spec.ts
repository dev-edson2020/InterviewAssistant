import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivePreparation } from '../core/services/active-preparation.service';
import { AudioBatch } from '../core/services/audio-batch';
import { AudioLibrary } from '../core/services/audio-library.service';
import { AudioPlayback } from '../core/services/audio-playback.service';
import { DeletionService } from '../core/services/deletion.service';
import { InterviewDataService } from '../core/services/interview-data.service';
import { Home } from './home';

const preparation = { id: 'p', title: 'Minha preparação', summary: '', icon: 'code', topics: [] };
const answers = [
  { id: 'a', title: 'Primeira', answer: 'Conteúdo A', category: 'Geral', icon: 'code', audioAvailable: true },
  { id: 'b', title: 'Segunda', answer: 'Conteúdo B', category: 'Geral', icon: 'code', audioAvailable: false },
];

async function setup(options: { empty?: boolean; unknown?: boolean } = {}) {
  const entries = signal({ a: { response_id: 'a', state: 'ready', storage_path: 'a.mp3' } });
  const freshness = signal<Record<string, 'updated' | 'changed' | 'missing' | 'unknown'>>(options.unknown ? {} : { a: 'updated', b: 'missing' });
  const audio = { entries, freshness, open: vi.fn(), error: signal(''), loading: signal(false), refresh: vi.fn(), enqueue: vi.fn() };
  const data = {
    preparations: signal(options.empty ? [] : [preparation]), demoPreparations: [], importedExamples: signal(true),
    loadPreparations: vi.fn(async () => {}), loadResponses: vi.fn(async () => {}),
    getResponses: () => answers, isDemo: () => false,
  };
  const playback = { selectedId: signal<string | null>(null), playing: signal(false), error: signal(''), play: vi.fn(), stop: vi.fn() };
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: InterviewDataService, useValue: data },
    { provide: AudioPlayback, useValue: playback }, { provide: DeletionService, useValue: { busy: signal(false) } }] });
  TestBed.overrideComponent(Home, { set: { providers: [{ provide: AudioLibrary, useValue: audio }] } });
  const fixture = TestBed.createComponent(Home);
  fixture.detectChanges();
  await vi.waitFor(() => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1'), fixture.nativeElement.textContent).not.toBeNull();
  });
  return { fixture, root: fixture.nativeElement as HTMLElement, audio, data, playback, freshness };
}

describe('painel inicial', () => {
  it('mostra preparação real e indicadores, sem classificar estado desconhecido como atualizado', async () => {
    const { fixture, root, freshness } = await setup({ unknown: true });
    expect(root.querySelector('h1')?.textContent).toContain('Minha preparação');
    expect(root.querySelector('.home-audio__metrics')?.textContent).toContain('—');
    expect(root.querySelector('.home-audio__metrics')?.textContent).toContain('2');
    expect([...root.querySelectorAll('.home-response h3')].map(node => node.textContent?.trim())).toEqual(['Primeira', 'Segunda']);
    freshness.set({ a: 'changed', b: 'missing' }); fixture.detectChanges();
    const metrics = root.querySelectorAll('.home-audio__metrics strong');
    expect(metrics[0].textContent).toContain('0');
    expect(metrics[1].textContent).toContain('1');
    expect(root.querySelector('.home-audio__message')?.textContent).toContain('1 sem áudio');
    expect(TestBed.inject(ActivePreparation).id()).toBe('p');
  });

  it('mostra estado vazio sem escolher preparação fictícia automaticamente', async () => {
    const { root, audio } = await setup({ empty: true });
    expect(root.textContent).toContain('Nenhuma preparação selecionada');
    expect(audio.open).not.toHaveBeenCalled();
    expect(TestBed.inject(ActivePreparation).id()).toBeNull();
  });

  it('reutiliza reprodução, exige confirmação para lote e preserva as opções do menu', async () => {
    const generateAll = vi.spyOn(AudioBatch.prototype, 'generateAll').mockResolvedValue();
    const { root, fixture, playback } = await setup();
    root.querySelector<HTMLButtonElement>('.home-response__play')!.click();
    expect(playback.play).toHaveBeenCalledWith(answers[0], 'a.mp3');
    root.querySelector<HTMLButtonElement>('.home-audio__button')!.click(); fixture.detectChanges();
    expect(generateAll).not.toHaveBeenCalled();
    const confirm = [...root.querySelectorAll<HTMLButtonElement>('.modal button')].find(button => button.textContent?.includes('Regenerar'))!;
    confirm.click(); fixture.detectChanges();
    expect(generateAll).toHaveBeenCalledOnce();
    root.querySelector<HTMLButtonElement>('.home-response__menu')!.click(); fixture.detectChanges();
    expect(root.querySelector('.bottom-sheet')?.textContent).toContain('Editar resposta');
    expect(root.querySelector('.bottom-sheet')?.textContent).toContain('Visualizar resposta');
    expect(root.querySelector('.bottom-sheet')?.textContent).toContain('Regenerar áudio');
    expect(root.querySelector('.bottom-sheet')?.textContent).toContain('Excluir resposta');
    generateAll.mockRestore();
  });
});

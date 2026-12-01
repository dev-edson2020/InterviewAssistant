import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { InterviewDataError, InterviewDataService } from '../core/services/interview-data.service';
import { ResponseEditor } from './response-editor';
import { AudioLibrary } from '../core/services/audio-library.service';

@Component({ template: '<p>Lista de preparações</p>' })
class PreparationsScreen {}

describe('ResponseEditor', () => {
  const preparation = { id: 'angular', title: 'Angular', summary: '', icon: 'angular', topics: [] };
  const loadPreparation = vi.fn();
  const loadResponse = vi.fn();
  const saveResponse = vi.fn();

  beforeEach(() => {
    loadPreparation.mockReset().mockResolvedValue(preparation);
    loadResponse.mockReset();
    saveResponse.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'preparations', component: PreparationsScreen },
          { path: 'preparations/:preparationId/responses/new', component: ResponseEditor },
          { path: 'preparations/:preparationId/responses/:responseId/edit', component: ResponseEditor },
        ]),
        {
          provide: InterviewDataService,
          useValue: { isDemo: () => false, loadPreparation, loadResponse, saveResponse },
        },
      ],
    });
  });

  it('preserves the title and answer when saving fails', async () => {
    saveResponse.mockRejectedValue(new InterviewDataError('Falha de conexão no teste.'));
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/new');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const root = harness.routeNativeElement!;
    const title = root.querySelector<HTMLInputElement>('input[name=title]')!;
    const answer = root.querySelector<HTMLTextAreaElement>('textarea[name=answer]')!;
    title.value = 'Título digitado';
    title.dispatchEvent(new Event('input'));
    answer.value = 'Texto digitado';
    answer.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(saveResponse).toHaveBeenCalledTimes(1);
    expect(title.value).toBe('Título digitado');
    expect(answer.value).toBe('Texto digitado');
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Falha de conexão no teste.');
  });

  it('mostra os campos obrigatórios e preserva o conteúdo digitado', async () => {
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/new');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    const title = root.querySelector<HTMLInputElement>('input[name=title]')!;
    const answer = root.querySelector<HTMLTextAreaElement>('textarea[name=answer]')!;
    answer.value = 'Conteúdo preservado'; answer.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(root.textContent).toContain('Informe o título do assunto.');
    expect(answer.value).toBe('Conteúdo preservado');
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(saveResponse).not.toHaveBeenCalled();
    title.value = 'Assunto'; title.dispatchEvent(new Event('input'));
    answer.value = '   '; answer.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(root.textContent).toContain('Escreva o conteúdo da resposta.');
    expect(root.textContent).not.toContain('Informe o título do assunto.');
    expect(saveResponse).not.toHaveBeenCalled();
  });

  it('does not turn an unavailable edit into a create form', async () => {
    loadResponse.mockRejectedValue(new InterviewDataError('Registro indisponível ou sem autorização.'));
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/missing/edit');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Editor indisponível');
    expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
    expect(saveResponse).not.toHaveBeenCalled();
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/preparations');
    expect(harness.routeNativeElement?.textContent).toContain('Lista de preparações');
  });

  it('sugere um ícone e salva a escolha manual', async () => {
    saveResponse.mockResolvedValue(undefined);
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/new');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const root = harness.routeNativeElement!;
    const title = root.querySelector<HTMLInputElement>('input[name=title]')!;
    title.value = 'Banco de dados';
    title.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (root.querySelector('.appearance__toggle') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(root.querySelector('[aria-label="Banco de dados"]')?.getAttribute('aria-pressed')).toBe('true');
    (root.querySelector('[aria-label="Equipe"]') as HTMLButtonElement).click();
    const answer = root.querySelector<HTMLTextAreaElement>('textarea[name=answer]')!;
    answer.value = 'Resposta preparada';
    answer.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(saveResponse).toHaveBeenCalledWith('angular', expect.objectContaining({ icon: 'team' }), null);
  });

  it('solicita áudio para resposta nova depois de salvar', async () => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    TestBed.overrideComponent(ResponseEditor, { set: { providers: [{ provide: AudioLibrary, useValue: { open: () => {}, enqueue } }] } });
    saveResponse.mockResolvedValue('new-id');
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/new');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    const title = root.querySelector<HTMLInputElement>('input[name=title]')!;
    const answer = root.querySelector<HTMLTextAreaElement>('textarea[name=answer]')!;
    title.value = 'Assunto'; title.dispatchEvent(new Event('input'));
    answer.value = 'Conteúdo'; answer.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(enqueue).toHaveBeenCalledWith('new-id', false);
  });

  it('preserva áudio ao alterar somente o título', async () => {
    const enqueue = vi.fn();
    TestBed.overrideComponent(ResponseEditor, { set: { providers: [{ provide: AudioLibrary, useValue: { open: () => {}, enqueue } }] } });
    loadResponse.mockResolvedValue({ response: { id: 'r', title: 'Antigo', answer: 'Conteúdo', category: 'Trajetória', icon: 'code', audioAvailable: true }, updatedAt: 'v1' });
    saveResponse.mockResolvedValue('r');
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/r/edit');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.querySelector('input[name=category]')).toBeNull();
    const title = root.querySelector<HTMLInputElement>('input[name=title]')!;
    title.value = 'Novo'; title.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(saveResponse).toHaveBeenCalledWith('angular', expect.objectContaining({ category: 'Trajetória' }), expect.anything());
    expect(enqueue).not.toHaveBeenCalled();
  });
  it.each([false, true])('solicita novo ?udio somente quando o texto muda: %s', async (changeAnswer) => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    TestBed.overrideComponent(ResponseEditor, { set: { providers: [{ provide: AudioLibrary, useValue: { open: () => {}, enqueue } }] } });
    loadResponse.mockResolvedValue({ response: { id: 'r', title: 'Antigo', answer: 'Conte?do', category: 'Geral', icon: 'code', color: '#2979FF', audioAvailable: true }, updatedAt: 'v1' });
    saveResponse.mockResolvedValue('r');
    const harness = await RouterTestingHarness.create('/preparations/angular/responses/r/edit');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.routeNativeElement!;
    (root.querySelector('.appearance__toggle') as HTMLButtonElement).click(); harness.detectChanges();
    expect(root.querySelector('[data-tab="colors"]')).toBeNull();
    expect(root.querySelector('.appearance__colors')).toBeNull();
    expect(root.querySelector('.appearance__toggle-summary')?.textContent).not.toContain('#');
    (root.querySelector('[aria-label="Equipe"]') as HTMLButtonElement).click();
    const answer = root.querySelector<HTMLTextAreaElement>('textarea[name=answer]')!;
    if (changeAnswer) { answer.value = 'Texto alterado'; answer.dispatchEvent(new Event('input')); }
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    expect(saveResponse).toHaveBeenCalledWith('angular', expect.objectContaining({ icon: 'team', color: '#2979FF', answer: changeAnswer ? 'Texto alterado' : 'Conte?do' }), expect.anything());
    if (changeAnswer) expect(enqueue).toHaveBeenCalledWith('r', true);
    else expect(enqueue).not.toHaveBeenCalled();
  });

});

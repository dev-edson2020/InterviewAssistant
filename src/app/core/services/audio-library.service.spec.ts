import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AudioLibrary, audioFreshness } from './audio-library.service';
import { InterviewDataService } from './interview-data.service';

describe('AudioLibrary', () => {
  it('classifica o áudio pela versão exata do texto e preserva estado desconhecido', async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('Texto original'));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    expect(await audioFreshness('Texto original', 'audio.mp3', `\\x${hash}`)).toBe('updated');
    expect(await audioFreshness('Texto alterado', 'audio.mp3', `\\x${hash}`)).toBe('changed');
    expect(await audioFreshness('Texto', null)).toBe('missing');
    expect(await audioFreshness('Texto', 'audio.mp3')).toBe('unknown');
  });

  it('compara o hash do arquivo disponível e atualiza o estado quando o texto muda', async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('Texto original'));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const responses = signal([{ id: 'one', answer: 'Texto original' }]);
    const owner = signal('owner');
    const page = { data: [{ storage_path: 'old.mp3', source_hash: `\\x${hash}` }], error: null };
    const query: any = { eq: () => query, setHeader: () => query, order: () => query, range: async () => page };
    const scope = { userId: 'owner', accessToken: 'token', client: {
      rpc: () => ({ setHeader: async () => ({ data: [{ response_id: 'one', state: 'pending', storage_path: 'old.mp3' }], error: null }) }),
      from: () => ({ select: () => query }),
    } };
    TestBed.configureTestingModule({ providers: [AudioLibrary, { provide: InterviewDataService,
      useValue: { audioOwner: owner, audioSession: () => scope, getResponses: () => responses() } }] });
    const library = TestBed.inject(AudioLibrary);
    library.open('11111111-1111-4111-8111-111111111111');
    TestBed.tick();
    await library.refresh();
    TestBed.tick();
    await vi.waitFor(() => expect(library.freshness()['one']).toBe('updated'));
    responses.set([{ id: 'one', answer: 'Texto alterado' }]);
    TestBed.tick();
    await vi.waitFor(() => expect(library.freshness()['one']).toBe('changed'));
  });
  it('compartilha solicitações simultâneas para a mesma resposta', async () => {
    let finish!: (value: unknown) => void;
    const pending = new Promise((resolve) => { finish = resolve; });
    const rpc = vi.fn(() => ({ setHeader: () => ({ retry: () => pending }) }));
    const scope = { userId: 'owner', accessToken: 'token', client: { rpc } };
    TestBed.configureTestingModule({ providers: [AudioLibrary, {
      provide: InterviewDataService, useValue: { audioOwner: signal('owner'), audioSession: () => scope },
    }] });
    const library = TestBed.inject(AudioLibrary);
    const first = library.enqueue('response', false);
    const second = library.enqueue('response', false);
    expect(rpc).toHaveBeenCalledTimes(1);
    finish({ data: 'job', error: null, status: 200 });
    await Promise.all([first, second]);
  });
});

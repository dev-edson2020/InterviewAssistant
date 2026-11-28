import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AudioLibrary } from './audio-library.service';
import { InterviewDataService } from './interview-data.service';

describe('AudioLibrary', () => {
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

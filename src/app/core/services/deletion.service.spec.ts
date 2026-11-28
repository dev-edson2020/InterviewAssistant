import { TestBed } from '@angular/core/testing';
import { InterviewDataService } from './interview-data.service';
import { DeletionService } from './deletion.service';

describe('DeletionService', () => {
  const remove = vi.fn();
  const rpc = vi.fn();
  const scope = { userId: 'owner', accessToken: 'token', client: {
    rpc, storage: { from: () => ({ remove }) },
  } };
  const response = (data: unknown, error: unknown = null) => {
    const result = Promise.resolve({ data, error });
    return { setHeader: () => Object.assign(result, { retry: () => result }) };
  };
  beforeEach(() => {
    rpc.mockReset(); remove.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: InterviewDataService, useValue: { audioSession: () => scope } }] });
  });

  it('remove cada lote pelo Storage antes de confirmar a exclusão', async () => {
    rpc.mockImplementation((name: string) => name === 'interview_deletion_begin' ? response(null)
      : name === 'interview_deletion_paths' ? response(rpc.mock.calls.filter((call) => call[0] === name).length === 1 ? [{ path: 'owner/prep/response/job/claim/audio.mp3' }] : [])
      : response(true));
    remove.mockResolvedValue({ data: [{ name: 'audio.mp3' }], error: null });
    await TestBed.inject(DeletionService).begin('prep', 'response');
    expect(remove).toHaveBeenCalledWith(['owner/prep/response/job/claim/audio.mp3']);
    expect(rpc.mock.calls.map((call) => call[0])).toEqual(['interview_deletion_begin', 'interview_deletion_paths', 'interview_deletion_paths', 'interview_deletion_finish']);
  });

  it('mantém a exclusão pendente quando o Storage falha', async () => {
    rpc.mockImplementation((name: string) => name === 'interview_deletion_begin' ? response(null) : response([{ path: 'owner/prep/response/job/claim/audio.mp3' }]));
    remove.mockResolvedValue({ data: null, error: new Error('indisponível') });
    await expect(TestBed.inject(DeletionService).begin('prep', 'response')).rejects.toThrow();
    expect(rpc.mock.calls.map((call) => call[0])).not.toContain('interview_deletion_finish');
  });

  it('retoma uma exclusão pendente e confirma após limpar os arquivos', async () => {
    const client = scope.client as typeof scope.client & { from: ReturnType<typeof vi.fn> };
    client.from = vi.fn(() => ({ select: () => ({ eq: () => ({ setHeader: () => ({
      maybeSingle: async () => ({ data: { user_id: 'owner' }, error: null }),
    }) }) }) }));
    rpc.mockImplementation((name: string) => name === 'interview_deletion_paths' ? response([]) : response(true));
    await expect(TestBed.inject(DeletionService).resume()).resolves.toBe(true);
    expect(rpc.mock.calls.map((call) => call[0])).toEqual(['interview_deletion_paths', 'interview_deletion_finish']);
  });

  it('interrompe uma limpeza que não converge e mantém a exclusão retomável', async () => {
    rpc.mockImplementation((name: string) => name === 'interview_deletion_begin' ? response(null)
      : name === 'interview_deletion_paths' ? response([]) : response(false));
    const service = TestBed.inject(DeletionService);
    await expect(service.begin('prep', 'response')).rejects.toThrow(/Tente novamente/);
    expect(service.busy()).toBe(false);
    expect(rpc.mock.calls.filter(([name]) => name === 'interview_deletion_finish')).toHaveLength(100);
  });
});

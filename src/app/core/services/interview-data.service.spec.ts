import { TestBed } from '@angular/core/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { InterviewDataService } from './interview-data.service';

const preparationId = '00000000-0000-4000-8000-000000000001';
const responseId = '00000000-0000-4000-8000-000000000002';
const initialVersion = '2026-11-27T15:00:00.000000+00:00';
const newVersion = '2026-11-27T15:01:00.000000+00:00';
const draft = { title: 'Experiência', answer: '  Texto da resposta  ', category: '', icon: 'sparkles' as const };

describe('InterviewDataService with a simulated Supabase transport', () => {
  let service: InterviewDataService;
  let client: SupabaseClient;
  const transport = vi.fn<typeof fetch>();
  const preparation = { id: preparationId, title: 'Pessoal', summary: 'Preparação pessoal', icon: 'combined', topics: [] };
  const response = {
    id: responseId, title: 'Experiência', content: 'Texto da resposta', category: 'Geral',
    icon: 'sparkles', updated_at: initialVersion,
  };

  function json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  }

  function request(index: number) {
    const [input, init] = transport.mock.calls[index];
    return {
      url: new URL(String(input)),
      method: init?.method ?? 'GET',
      bearer: new Headers(init?.headers).get('Authorization'),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    };
  }

  beforeEach(() => {
    transport.mockReset();
    localStorage.clear();
    vi.stubGlobal('crypto', {
      subtle: {
        digest: async (_algorithm: string, input: Uint8Array) => new Uint8Array(input).buffer,
      },
    });
    TestBed.configureTestingModule({});
    service = TestBed.inject(InterviewDataService);
    client = createClient('https://example.test', 'sb_publishable_test', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: transport },
      accessToken: async () => 'other-token-in-shared-client',
    });
    service.activateSession(client, 'account-a', 'token-a');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('creates a preparation without user_id and loads it again after a reset and re-login', async () => {
    transport.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json(preparation, 201));
    await expect(service.createPreparation('  Pessoal  ')).resolves.toEqual(preparation);
    expect(request(1)).toMatchObject({ method: 'POST', body: { title: 'Pessoal' }, bearer: 'Bearer token-a' });
    expect(service.preparations()).toEqual([preparation]);

    service.resetSessionData();
    expect(service.preparations()).toEqual([]);
    service.activateSession(client, 'account-a', 'token-a-new');
    transport.mockResolvedValueOnce(json([{ ...preparation, responses: [{ count: 2 }] }]));
    await service.loadPreparations();
    expect(service.preparations()).toEqual([preparation]);
    expect(service.responseCount(preparationId)).toBe(2);
    expect(request(2).bearer).toBe('Bearer token-a-new');
  });

  it('loads, creates and edits responses, maintaining counts and mapping content', async () => {
    transport.mockResolvedValueOnce(json([preparation]))
      .mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json(response, 201))
      .mockResolvedValueOnce(json([response]))
      .mockResolvedValueOnce(json([{ ...response, content: 'Texto editado', updated_at: newVersion }]));
    await service.loadPreparation(preparationId);
    await service.loadResponses(preparationId);
    expect(service.responseCount(preparationId)).toBe(0);
    await service.saveResponse(preparationId, draft);
    expect(request(3)).toMatchObject({
      method: 'POST',
      body: {
        preparation_id: preparationId, title: draft.title,
        content: 'Texto da resposta', category: 'Geral', icon: 'sparkles',
      },
    });
    expect(service.responseCount(preparationId)).toBe(1);
    const loaded = await service.loadResponse(preparationId, responseId);
    expect(loaded.response).toMatchObject({ answer: 'Texto da resposta', audioAvailable: false });
    await service.saveResponse(preparationId, { ...draft, answer: 'Texto editado' }, loaded);
    expect(request(5)).toMatchObject({ method: 'PATCH' });
    expect(request(5).url.searchParams.get('updated_at')).toBe('eq.' + initialVersion);
    expect(service.getResponse(preparationId, responseId)?.answer).toBe('Texto editado');
    expect(service.responseCount(preparationId)).toBe(1);
  });

  it('reconciles an unconfirmed insert after reinitialization without repeating the POST', async () => {
    transport.mockResolvedValueOnce(json([])).mockRejectedValueOnce(new Error('response lost'));
    await expect(service.createPreparation('Pessoal')).rejects.toThrow(/envio anterior/);

    service.resetSessionData();
    service.activateSession(client, 'account-a', 'token-a-new');
    transport.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json([preparation]));
    await expect(service.createPreparation('Pessoal')).rejects.toThrow(/envio anterior/);
    await expect(service.createPreparation('Pessoal')).resolves.toEqual(preparation);
    expect(transport.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    expect([...Object.keys(localStorage)]).toEqual([]);
  });

  it('does not reuse private reads after switching users, or send a request without a session', async () => {
    let finish!: (value: Response) => void;
    transport.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const pending = service.loadPreparations();
    await vi.waitFor(() => expect(transport).toHaveBeenCalledOnce());
    expect(request(0).bearer).toBe('Bearer token-a');

    service.activateSession(client, 'account-b', 'token-b');
    finish(json([{ ...preparation, responses: [{ count: 8 }] }]));
    await expect(pending).rejects.toThrow(/sessão terminou/);
    expect(service.preparations()).toEqual([]);
    expect(service.responseCount(preparationId)).toBe(0);
    service.resetSessionData();
    await expect(service.loadPreparations()).rejects.toThrow(/sessão terminou/);
    expect(transport).toHaveBeenCalledOnce();
  });

  it('handles missing or forbidden records and a stale edit without creating a response', async () => {
    transport.mockResolvedValueOnce(json([], 200))
      .mockResolvedValueOnce(json({ message: 'denied' }, 403))
      .mockResolvedValueOnce(json([]));
    await expect(service.loadPreparation(preparationId)).rejects.toThrow(/sem autorização/);
    await expect(service.loadResponse(preparationId, responseId)).rejects.toThrow(/sem autorização/);
    await expect(service.saveResponse(preparationId, draft, {
      response: { ...draft, id: responseId, audioAvailable: false }, updatedAt: initialVersion,
    })).rejects.toThrow(/resposta mudou/);
    expect(transport.mock.calls.map((_, i) => request(i).method)).toEqual(['GET', 'GET', 'PATCH']);
  });

  it('keeps demonstration cards and their edits local to the session', async () => {
    const collection = await service.loadPreparation('angular');
    const original = service.getResponses(collection.id)[0];
    await service.saveResponse(collection.id, { ...original, title: 'Exemplo editado' },
      { response: original, updatedAt: null });
    expect(service.getResponse(collection.id, original.id)?.title).toBe('Exemplo editado');
    expect(transport).not.toHaveBeenCalled();
    service.resetSessionData();
    expect(service.getResponse(collection.id, original.id)?.title).toBe(original.title);
    expect(service.demoPreparations.length).toBeGreaterThan(0);
  });

  it('imports the current examples once and authenticates the request', async () => {
    transport.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await service.importExamples();
    await service.importExamples();
    expect(transport).toHaveBeenCalledTimes(1);
    expect(request(0).bearer).toBe('Bearer token-a');
    expect(request(0).url.pathname).toContain('/rpc/interview_import_examples');
    expect(request(0).body.p_examples).toHaveLength(5);
    expect(service.importedExamples()).toBe(true);
    service.resetSessionData();
    expect(service.importedExamples()).toBe(false);
  });

  it('keeps temporary examples on installations without the import migration', async () => {
    transport.mockResolvedValueOnce(json({ code: 'PGRST202', message: 'function not found' }, 404));
    await service.importExamples();
    expect(service.importedExamples()).toBe(false);
  });

  it('sends the order in a single authenticated RPC and reloads saved cards', async () => {
    transport.mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(json([{ ...preparation, sort_order: 0, color: '#123456', responses: [] }]));
    await service.reorder(null, [preparationId]);
    expect(request(0)).toMatchObject({ method: 'POST', bearer: 'Bearer token-a', body: { p_preparation: null, p_ids: [preparationId] } });
    expect(request(0).url.pathname).toContain('/rpc/interview_reorder_cards');
    expect(service.preparations()[0]).toMatchObject({ sort_order: 0, color: '#123456' });
  });

  it('updates preparation customization through the authenticated scope', async () => {
    transport.mockResolvedValueOnce(json({ ...preparation, title: 'Angular', icon: 'angular', color: '#123456' }));
    await service.updatePreparation(preparationId, ' Angular ', '#123456', 'angular');
    expect(request(0)).toMatchObject({ method: 'PATCH', bearer: 'Bearer token-a', body: { title: 'Angular', icon: 'angular', color: '#123456' } });
  });
});

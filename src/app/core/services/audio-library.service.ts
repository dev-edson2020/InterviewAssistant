import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { InterviewDataService } from './interview-data.service';

export interface AudioEntry {
  response_id: string;
  state: 'pending' | 'waiting' | 'processing' | 'ready' | 'failed';
  storage_path: string | null;
  duration_seconds: number | null;
  error_message: string | null;
}

const responseErrors: Record<string, string> = {
  audio_response_unavailable: 'Resposta indisponível.',
  audio_text_length: 'O áudio aceita respostas de até 3.500 caracteres.',
  audio_queue_full: 'A fila está cheia. Aguarde as solicitações pendentes.',
  audio_storage_limit: 'O limite reservado para áudio foi atingido.',
};

@Injectable()
export class AudioLibrary {
  private readonly data = inject(InterviewDataService);
  private readonly destroy = inject(DestroyRef);
  private readonly preparation = signal('');
  private readonly owner = this.data.audioOwner ?? (() => null);
  private readonly library = signal<{ preparation: string; owner: string; items: AudioEntry[] } | null>(null);
  private readonly pending = new Map<string, string>();
  private readonly requests = new Map<string, Promise<void>>();
  private inFlight: { preparation: string; owner: string; promise: Promise<void> } | null = null;
  readonly error = signal('');
  readonly loading = computed(() => {
    const current = this.library();
    return !!this.preparation() && !!this.owner() && (!current || current.preparation !== this.preparation() || current.owner !== this.owner()) && !this.error();
  });
  readonly entries = computed(() => {
    const library = this.library();
    if (!library || library.owner !== this.owner() || library.preparation !== this.preparation()) return {};
    return Object.fromEntries(library.items.map((entry) => [entry.response_id, entry])) as Record<string, AudioEntry>;
  });

  constructor() {
    effect((onCleanup) => {
      const preparation = this.preparation();
      const owner = this.owner();
      this.pending.clear();
      this.error.set('');
      if (!preparation || !owner) return;
      void this.refresh();
      const interval = setInterval(() => void this.refresh(), 10_000);
      onCleanup(() => clearInterval(interval));
    });
  }

  open(preparation: string): void {
    this.preparation.set(/^[a-f\d-]{36}$/i.test(preparation) ? preparation : '');
  }

  async refresh(): Promise<void> {
    const preparation = this.preparation();
    const owner = this.owner();
    if (!preparation || !owner || this.destroy.destroyed) return;
    if (this.inFlight?.preparation === preparation && this.inFlight.owner === owner) return this.inFlight.promise;
    const scope = this.data.audioSession();
    const load = async () => {
      const current = () => !this.destroy.destroyed && preparation === this.preparation() &&
        this.owner() === owner && this.data.audioSession() === scope;
      try {
        const result = await scope.client.rpc('interview_audio_library', { p_preparation: preparation })
          .setHeader('Authorization', `Bearer ${scope.accessToken}`);
        if (!current()) return;
        if (result.error) throw result.error;
        this.library.set({ preparation, owner, items: result.data as AudioEntry[] });
        this.error.set('');
      } catch {
        if (current()) this.error.set('Não foi possível consultar os áudios. Tentaremos novamente.');
      }
    };
    const promise = load();
    this.inFlight = { preparation, owner, promise };
    await promise;
    if (this.inFlight?.promise === promise) this.inFlight = null;
  }

  async enqueue(responseId: string, replace: boolean): Promise<void> {
    const ongoing = this.requests.get(responseId);
    if (ongoing) return ongoing;
    const request = this.send(responseId, replace);
    this.requests.set(responseId, request);
    try { await request; }
    finally { if (this.requests.get(responseId) === request) this.requests.delete(responseId); }
  }

  private async send(responseId: string, replace: boolean): Promise<void> {
    const scope = this.data.audioSession();
    const id = this.pending.get(responseId) ?? crypto.randomUUID();
    this.pending.set(responseId, id);
    const { error, status } = await scope.client.rpc('interview_audio_enqueue', {
      p_response: responseId, p_job: id, p_replace: replace,
    }).setHeader('Authorization', `Bearer ${scope.accessToken}`).retry(false);
    if (this.data.audioSession() !== scope) return;
    if (!error || (status >= 400 && status < 500 && status !== 408 && status !== 429)) {
      this.pending.delete(responseId);
    }
    if (error) throw new Error(responseErrors[error.message] ??
      'Não foi possível confirmar o pedido. Tente novamente.');
    // Confirmation is the enqueue RPC; a slow library refresh must not hold
    // the save or generation action open indefinitely.
    const preparation = this.preparation();
    const owner = this.owner();
    if (preparation && owner === scope.userId) {
      this.library.update((current) => {
        const items = current?.preparation === preparation && current.owner === owner ? current.items : [];
        const previous = items.find((item) => item.response_id === responseId);
        const pending: AudioEntry = { response_id: responseId, state: 'pending', storage_path: previous?.storage_path ?? null,
          duration_seconds: previous?.duration_seconds ?? null, error_message: null };
        return { preparation, owner, items: [...items.filter((item) => item.response_id !== responseId), pending] };
      });
    }
    const previousRefresh = this.inFlight?.promise;
    if (previousRefresh) void previousRefresh.finally(() => void this.refresh());
    else void this.refresh();
  }

  async url(path: string): Promise<string> {
    const scope = this.data.audioSession();
    const { data, error } = await scope.client.storage.from('interview-audios').createSignedUrl(path, 600);
    if (error || this.data.audioSession() !== scope) throw new Error('Áudio indisponível.');
    return data.signedUrl;
  }
}

import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PREPARATIONS, DEMO_RESPONSES } from '../data/demo-data';
import { Preparation, PreparationIcon } from '../models/preparation.model';
import { ResponseCard } from '../models/response-card.model';

type PreparationRow = Preparation & { responses?: { count: number }[] };
type ResponseDraft = Pick<ResponseCard, 'title' | 'category' | 'answer' | 'icon'> & Pick<ResponseCard, 'color'>;
type ResponseRow = Omit<ResponseDraft, 'answer'> & {
  id: string;
  content: string;
  updated_at: string;
  sort_order?: number | null;
};
type Result<T> = { data: T | null; error: unknown; status: number };
type Scope = { client: SupabaseClient; userId: string; accessToken: string };
type EditableResponse = { response: ResponseCard; updatedAt: string | null };

const preparationColumns = 'id,title,summary,icon,topics,color,sort_order';
const responseColumns = 'id,title,content,category,icon,updated_at,color,sort_order';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const pageSize = 100;

const messages = {
  session: 'Sua sessão terminou. Entre novamente para continuar.',
  connection: 'Não foi possível conectar ao Supabase. Confira sua conexão e tente novamente.',
  missing: 'Registro indisponível ou sem autorização.',
  uncertain: 'O envio anterior ainda não foi confirmado. Tente verificar novamente. O aplicativo não reenviará a gravação.',
  conflict: 'A resposta mudou ou ficou indisponível. Confira a versão atual antes de editar novamente.',
  saving: 'Esta gravação já está em andamento.',
  refused: 'O Supabase recusou a operação. Confira os dados e tente novamente.',
};

export class InterviewDataError extends Error {}

function dataError(status: number): InterviewDataError {
  if (status === 401) return new InterviewDataError(messages.session);
  if (status === 403 || status === 404) return new InterviewDataError(messages.missing);
  if (!status || status >= 500 || status === 408) return new InterviewDataError(messages.connection);
  return new InterviewDataError(messages.refused);
}

export function interviewDataMessage(error: unknown): string {
  return error instanceof InterviewDataError ? error.message : messages.connection;
}

@Injectable({ providedIn: 'root' })
export class InterviewDataService {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly preparationsState = signal<Preparation[]>([]);
  private readonly responsesState = signal<Record<string, ResponseCard[]>>(this.demoResponses());
  private readonly counts = signal<Record<string, number>>({});
  private readonly audioOwnerState = signal<string | null>(null);
  private readonly importedExamplesState = signal(false);
  private scope?: Scope;

  readonly preparations = this.preparationsState.asReadonly();
  readonly demoPreparations = DEMO_PREPARATIONS;
  readonly audioOwner = this.audioOwnerState.asReadonly();
  readonly importedExamples = this.importedExamplesState.asReadonly();

  audioSession(): Readonly<Scope> {
    return this.requireScope();
  }

  activateSession(client: SupabaseClient, userId: string, accessToken: string): void {
    if (this.scope?.userId === userId && this.scope.client === client) {
      this.scope.accessToken = accessToken;
      return;
    }
    if (this.scope) this.resetSessionData();
    this.scope = { client, userId, accessToken };
    this.audioOwnerState.set(userId);
  }

  resetSessionData(): void {
    this.scope = undefined;
    this.audioOwnerState.set(null);
    this.importedExamplesState.set(false);
    this.preparationsState.set([]);
    this.counts.set({});
    this.responsesState.set(this.demoResponses());
  }

  isDemo(preparationId: string): boolean {
    return this.demoPreparations.some(({ id }) => id === preparationId);
  }

  getResponses(preparationId: string): ResponseCard[] {
    return this.responsesState()[preparationId] ?? [];
  }

  getResponse(preparationId: string, responseId: string): ResponseCard | undefined {
    return this.getResponses(preparationId).find((response) => response.id === responseId);
  }

  responseCount(preparationId: string): number {
    return this.counts()[preparationId] ?? this.getResponses(preparationId).length;
  }

  async importExamples(): Promise<void> {
    if (this.importedExamplesState()) return;
    const scope = this.requireScope();
    const examples = this.demoPreparations.map(({ id, ...preparation }) => ({
      ...preparation, responses: this.getResponses(id).map(({ id: _id, audioAvailable: _audio, ...response }) => response),
    }));
    const result = await scope.client.rpc('interview_import_examples', { p_examples: examples })
      .setHeader('Authorization', this.authorization(scope));
    this.ensureScope(scope);
    // Older installations continue using the temporary examples until the migration is applied.
    if (result.error && result.status === 404 && result.error.code === 'PGRST202') return;
    if (result.error) throw dataError(result.status);
    this.importedExamplesState.set(true);
  }

  async loadPreparations(): Promise<void> {
    const scope = this.requireScope();
    const rows = await this.pages<PreparationRow>(scope, (from, to) =>
      scope.client.from('preparations').select(`${preparationColumns},responses(count)`)
        .setHeader('Authorization', this.authorization(scope))
        .order('sort_order', { ascending: true, nullsFirst: false }).order('created_at').order('id').range(from, to),
    );

    this.ensureScope(scope);
    this.preparationsState.set(rows.map((row) => this.toPreparation(row)));
    this.counts.set(Object.fromEntries(rows.map((row) => [row.id, row.responses?.[0]?.count ?? 0])));
  }

  async loadPreparation(id: string): Promise<Preparation> {
    const demo = this.demoPreparations.find((preparation) => preparation.id === id);
    if (demo) return demo;
    this.requireUuid(id);
    const scope = this.requireScope();

    const result = await scope.client.from('preparations').select(preparationColumns)
      .setHeader('Authorization', this.authorization(scope))
      .eq('id', id).maybeSingle<PreparationRow>();
    this.ensureScope(scope);
    return this.toPreparation(this.requireRow(result));
  }

  async loadResponses(preparationId: string): Promise<void> {
    if (this.isDemo(preparationId)) return;
    this.requireUuid(preparationId);
    const scope = this.requireScope();
    const rows = await this.pages<ResponseRow>(scope, (from, to) =>
      scope.client.from('responses').select(responseColumns).eq('preparation_id', preparationId)
        .setHeader('Authorization', this.authorization(scope))
        .order('sort_order', { ascending: true, nullsFirst: false }).order('created_at').order('id').range(from, to),
    );
    this.ensureScope(scope);
    this.responsesState.update((current) => ({ ...current, [preparationId]: rows.map(this.toResponse) }));
    this.counts.update((counts) => ({ ...counts, [preparationId]: rows.length }));
  }

  async loadResponse(preparationId: string, id: string): Promise<EditableResponse> {
    if (this.isDemo(preparationId)) {
      const response = this.getResponse(preparationId, id);
      if (!response) throw new InterviewDataError(messages.missing);
      return { response, updatedAt: null };
    }
    this.requireUuid(preparationId);
    this.requireUuid(id);
    const scope = this.requireScope();
    const result = await scope.client.from('responses').select(responseColumns)
      .setHeader('Authorization', this.authorization(scope))
      .eq('preparation_id', preparationId).eq('id', id).maybeSingle<ResponseRow>();
    this.ensureScope(scope);
    const row = this.requireRow(result);
    return { response: this.toResponse(row), updatedAt: row.updated_at };
  }

  async createPreparation(title: string, color?: string, icon?: PreparationIcon): Promise<Preparation> {
    const scope = this.requireScope();
    const payload = { title: title.trim(), ...(color ? { color } : {}), ...(icon ? { icon } : {}) };
    const { row } = await this.insertOnce(
      scope, ['preparations', payload],
      () => this.pages<PreparationRow>(scope, (from, to) =>
        scope.client.from('preparations').select(preparationColumns).eq('title', payload.title)
          .setHeader('Authorization', this.authorization(scope))
          .order('created_at').order('id').range(from, to),
      ),
      () => scope.client.from('preparations').insert(payload).retry(false)
        .setHeader('Authorization', this.authorization(scope))
        .select(preparationColumns).single<PreparationRow>(),
    );
    const preparation = this.toPreparation(row);
    this.preparationsState.update((current) => current.some(({ id }) => id === row.id)
      ? current : [...current, preparation]);
    return preparation;
  }

  async updatePreparation(id: string, title: string, color: string, icon: PreparationIcon): Promise<void> {
    this.requireUuid(id);
    const scope = this.requireScope();
    const result = await scope.client.from('preparations').update({ title: title.trim(), color, icon }).retry(false)
      .setHeader('Authorization', this.authorization(scope)).eq('id', id).select(preparationColumns).maybeSingle<PreparationRow>();
    this.ensureScope(scope);
    const item = this.toPreparation(this.requireRow(result));
    this.preparationsState.update((items) => items.map((current) => current.id === id ? item : current));
  }

  async reorder(preparationId: string | null, ids: string[]): Promise<void> {
    if (preparationId) this.requireUuid(preparationId);
    ids.forEach((id) => this.requireUuid(id));
    const scope = this.requireScope();
    const result = await scope.client.rpc('interview_reorder_cards', { p_preparation: preparationId, p_ids: ids })
      .setHeader('Authorization', this.authorization(scope));
    this.ensureScope(scope);
    if (result.error) throw dataError(result.status);
    if (preparationId) await this.loadResponses(preparationId);
    else await this.loadPreparations();
  }

  async saveResponse(
    preparationId: string, draft: ResponseDraft, existing: EditableResponse | null = null,
  ): Promise<string> {
    const payload = {
      title: draft.title.trim(),
      category: draft.category.trim() || 'Geral',
      content: draft.answer.trim(),
      icon: draft.icon,
      ...(draft.color !== undefined ? { color: draft.color } : {}),
    };

    if (this.isDemo(preparationId)) {
      const id = existing?.response.id ?? `response-${Date.now()}`;
      this.cacheResponse(preparationId, {
        id,
        title: payload.title,
        category: payload.category,
        answer: payload.content,
        icon: payload.icon,
        audioAvailable: existing?.response.audioAvailable ?? false,
        ...(payload.color !== undefined ? { color: payload.color } : {}),
      });
      return id;
    }

    this.requireUuid(preparationId);
    const scope = this.requireScope();
    if (existing) {
      if (!existing.updatedAt) throw new InterviewDataError(messages.conflict);
      const result = await scope.client.from('responses').update(payload).retry(false)
        .setHeader('Authorization', this.authorization(scope))
        .eq('preparation_id', preparationId).eq('id', existing.response.id)
        .eq('updated_at', existing.updatedAt).select(responseColumns).maybeSingle<ResponseRow>();
      this.ensureScope(scope);
      this.cacheResponse(preparationId, this.toResponse(this.requireRow(result, messages.conflict)));
      return existing.response.id;
    }

    const { row, recovered } = await this.insertOnce(
      scope, ['responses', preparationId, payload],
      async () => {
        const matches = await this.pages<ResponseRow>(scope, (from, to) =>
          scope.client.from('responses').select(responseColumns)
            .setHeader('Authorization', this.authorization(scope))
            .eq('preparation_id', preparationId).eq('title', payload.title)
            .eq('category', payload.category).eq('icon', payload.icon)
            .order('created_at').order('id').range(from, to),
        );
        return matches.filter((match) => match.content === payload.content);
      },
      () => scope.client.from('responses').insert({ ...payload, preparation_id: preparationId })
        .setHeader('Authorization', this.authorization(scope))
        .retry(false).select(responseColumns).single<ResponseRow>(),
    );

    const alreadyLoaded = !!this.getResponse(preparationId, row.id);
    this.cacheResponse(preparationId, this.toResponse(row));
    if (!alreadyLoaded && !recovered) {
      const count = this.counts()[preparationId];
      if (count !== undefined) {
        this.counts.update((counts) => ({ ...counts, [preparationId]: count + 1 }));
      }
    }
    return row.id;
  }

  private async insertOnce<T extends { id: string }>(
    scope: Scope,
    fingerprint: unknown,
    findMatches: () => Promise<T[]>,
    insert: () => PromiseLike<Result<T>>,
  ): Promise<{ row: T; recovered: boolean }> {
    if (!globalThis.crypto?.subtle) {
      throw new InterviewDataError('Para salvar com segurança, abra o aplicativo em uma conexão HTTPS.');
    }
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(fingerprint)));
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const key = `interview-assistant:pending:${scope.userId}:${hash}`;
    const storage = this.browser?.localStorage;
    if (!storage) throw new InterviewDataError('O armazenamento local é necessário para proteger contra envios duplicados.');

    const attempt = async (): Promise<{ row: T; recovered: boolean }> => {
      this.ensureScope(scope);
      const previous = storage.getItem(key);
      const matches = await findMatches();
      this.ensureScope(scope);
      if (previous !== null) {
        const baseline = new Set<string>(JSON.parse(previous));
        const newMatches = matches.filter(({ id }) => !baseline.has(id));
        if (newMatches.length !== 1) throw new InterviewDataError(messages.uncertain);
        storage.removeItem(key);
        return { row: newMatches[0], recovered: true };
      }

      if (storage.getItem(key) !== null) throw new InterviewDataError(messages.saving);
      // The database assigns the UUID. Record a baseline before sending the only POST.
      storage.setItem(key, JSON.stringify(matches.map(({ id }) => id)));
      let result: Result<T>;
      try {
        result = await insert();
      } catch {
        throw new InterviewDataError(messages.uncertain);
      }
      if (result.error || !result.data) {
        if (result.status >= 400 && result.status < 500 && result.status !== 408) {
          storage.removeItem(key);
          throw dataError(result.status);
        }
        throw new InterviewDataError(messages.uncertain);
      }

      this.ensureScope(scope);
      storage.removeItem(key);
      return { row: result.data, recovered: false };
    };

    const locks = this.browser?.navigator.locks;
    return locks ? locks.request(key, { ifAvailable: true }, (lock) => {
      if (!lock) throw new InterviewDataError(messages.saving);
      return attempt();
    }) : attempt();
  }

  private async pages<T>(
    scope: Scope,
    query: (from: number, to: number) => PromiseLike<Result<T[]>>,
  ): Promise<T[]> {
    const rows: T[] = [];
    for (let start = 0; ; start += pageSize) {
      this.ensureScope(scope);
      const result = await query(start, start + pageSize - 1);
      this.ensureScope(scope);
      const page = this.requireRow(result);
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }

  private requireRow<T>(result: Result<T>, missing = messages.missing): T {
    if (result.error) throw dataError(result.status);
    if (result.data === null) throw new InterviewDataError(missing);
    return result.data;
  }

  private requireUuid(id: string): void {
    if (!uuid.test(id)) throw new InterviewDataError(messages.missing);
  }

  private requireScope(): Scope {
    if (!this.scope) throw new InterviewDataError(messages.session);
    return this.scope;
  }

  private ensureScope(scope: Scope): void {
    if (this.scope !== scope) throw new InterviewDataError(messages.session);
  }

  private authorization(scope: Scope): string {
    // The shared client may switch accounts while an older request is in flight.
    return `Bearer ${scope.accessToken}`;
  }

  private toPreparation({ id, title, summary, icon, topics, color, sort_order }: PreparationRow): Preparation {
    return { id, title, summary, icon, topics, ...(color !== undefined ? { color } : {}), ...(sort_order !== undefined ? { sort_order } : {}) };
  }

  private toResponse({ id, title, content, category, icon, color, sort_order }: ResponseRow): ResponseCard {
    return { id, title, category, answer: content, icon, audioAvailable: false, ...(color !== undefined ? { color } : {}), ...(sort_order !== undefined ? { sort_order } : {}) };
  }

  private cacheResponse(preparationId: string, response: ResponseCard): void {
    const current = this.getResponses(preparationId);
    const exists = current.some((item) => item.id === response.id);
    const next = exists
      ? current.map((item) => item.id === response.id ? response : item)
      : [...current, response];
    this.responsesState.update((responses) => ({ ...responses, [preparationId]: next }));
  }

  private demoResponses(): Record<string, ResponseCard[]> {
    return Object.fromEntries(DEMO_PREPARATIONS.map((preparation) => [
      preparation.id,
      DEMO_RESPONSES.filter((response) => preparation.topics.includes(this.topicFor(response.id))),
    ]));
  }

  private topicFor(responseId: string): string {
    switch (responseId) {
      case 'java':
      case 'spring-boot':
        return 'java';
      case 'dotnet':
        return 'dotnet';
      case 'angular':
        return 'angular';
      case 'rest-apis':
        return 'api';
      case 'postgresql':
        return 'database';
      case 'docker':
        return 'docker';
      default:
        return 'general';
    }
  }
}

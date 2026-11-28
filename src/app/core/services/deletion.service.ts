import { inject, Injectable, signal } from '@angular/core';
import { InterviewDataService } from './interview-data.service';

@Injectable({ providedIn: 'root' })
export class DeletionService {
  private readonly data = inject(InterviewDataService);
  readonly busy = signal(false);

  async begin(preparationId: string, responseId: string | null): Promise<void> {
    if (this.busy()) throw new Error('Uma exclusão já está em andamento.');
    const scope = this.data.audioSession();
    this.busy.set(true);
    try {
      const { error } = await scope.client.rpc('interview_deletion_begin', {
        p_preparation: preparationId, p_response: responseId,
      }).setHeader('Authorization', `Bearer ${scope.accessToken}`).retry(false);
      if (error) throw error;
      await this.cleanup(scope);
    } finally { this.busy.set(false); }
  }

  async resume(): Promise<boolean> {
    if (this.busy()) return false;
    const scope = this.data.audioSession();
    this.busy.set(true);
    try {
      const result = await scope.client.from('interview_deletions').select('user_id')
        .eq('user_id', scope.userId).setHeader('Authorization', `Bearer ${scope.accessToken}`).maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) return false;
      await this.cleanup(scope);
      return true;
    } finally { this.busy.set(false); }
  }

  private async cleanup(scope: ReturnType<InterviewDataService['audioSession']>): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (this.data.audioSession() !== scope) throw new Error('Sessão alterada durante a exclusão.');
      const result = await scope.client.rpc('interview_deletion_paths')
        .setHeader('Authorization', `Bearer ${scope.accessToken}`);
      if (result.error) throw result.error;
      const paths = (result.data as { path: string }[]).map((item) => item.path);
      if (!paths.length) {
        const finish = await scope.client.rpc('interview_deletion_finish')
          .setHeader('Authorization', `Bearer ${scope.accessToken}`).retry(false);
        if (finish.error) throw finish.error;
        if (finish.data === true) return;
        continue;
      }
      const removed = await scope.client.storage.from('interview-audios').remove(paths);
      if (removed.error || !removed.data || removed.data.length !== paths.length) throw new Error('Não foi possível remover todos os arquivos.');
    }
    throw new Error('A limpeza ainda não terminou. Tente novamente para retomá-la.');
  }
}

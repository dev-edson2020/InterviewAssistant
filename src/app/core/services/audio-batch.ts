import { DestroyRef, signal } from '@angular/core';
import { ResponseCard } from '../models/response-card.model';
import { AudioLibrary } from './audio-library.service';
import { InterviewDataService } from './interview-data.service';

export class AudioBatch {
  readonly generatingAll = signal(false);
  readonly batchMessage = signal('');
  private currentPreparation = '';
  private getResponses: () => ResponseCard[] = () => [];
  private preparationId = () => this.currentPreparation;
  private responses = () => this.getResponses();
  private batchDone = () => this.responses().filter(response => {
    const entry = this.audio.entries()[response.id];
    return entry?.state === 'ready' && !!entry.storage_path;
  }).length;
  private batchActive = () => this.responses().filter(response =>
    ['waiting', 'pending', 'processing'].includes(this.audio.entries()[response.id]?.state ?? '')).length;
  private batchFailed = () => this.responses().filter(response =>
    this.audio.entries()[response.id]?.state === 'failed').length;
  private batchComplete = () => this.responses().length > 0 &&
    this.batchDone() === this.responses().length && this.batchActive() === 0;
  constructor(private audio: AudioLibrary, private data: InterviewDataService, private destroyRef: DestroyRef) {}
  async generateAll(preparationId: string, getResponses: () => ResponseCard[]): Promise<void> {
    if (this.generatingAll()) return;
    this.currentPreparation = preparationId;
    this.getResponses = getResponses;
    if (this.generatingAll() || this.data.isDemo(this.preparationId()) || this.responses().length === 0) return;
    if (this.audio.error()) {
      this.batchMessage.set('Não foi possível consultar os áudios. Tente novamente em instantes.');
      return;
    }
    this.generatingAll.set(true);
    this.batchMessage.set('Conferindo os áudios desta preparação…');
    let requestErrors = 0;
    let queueFullSeconds = 0;
    try {
      await this.audio.refresh();
      for (const response of this.responses()) {
        if (this.destroyRef.destroyed) return;
        let entry = this.audio.entries()[response.id];
        const replaceReadyAudio = entry?.state === 'ready' && !!entry.storage_path;
        if (['waiting', 'pending', 'processing'].includes(entry?.state ?? '')) continue;

        while (!this.destroyRef.destroyed) {
          if (this.batchActive() >= 10) {
            this.batchMessage.set('Aguardando espaço na fila de áudio…');
            if (!await this.waitForBatch('slot')) return;
            entry = this.audio.entries()[response.id];
            if (entry?.state === 'ready' && entry.storage_path && !replaceReadyAudio) break;
            if (['waiting', 'pending', 'processing'].includes(entry?.state ?? '')) break;
            continue;
          }
          try {
            await this.audio.enqueue(response.id, replaceReadyAudio || !!entry?.storage_path);
            queueFullSeconds = 0;
            this.batchMessage.set('Pedidos enviados. ' + this.batchDone() + ' de ' + this.responses().length + ' áudios prontos.');
            break;
          } catch (error) {
            const message = error instanceof Error ? error.message : '';
            if (message.includes('fila está cheia')) {
              queueFullSeconds += 5;
              if (queueFullSeconds >= 40) {
                this.batchMessage.set('A fila de áudio continua ocupada por outra preparação. Aguarde e toque em “Retomar geração”.');
                return;
              }
              this.batchMessage.set('Aguardando espaço na fila de áudio…');
              if (!await this.waitForBatch('slot')) return;
              entry = this.audio.entries()[response.id];
              if (entry?.state === 'ready' && entry.storage_path) break;
              if (['waiting', 'pending', 'processing'].includes(entry?.state ?? '')) break;
              continue;
            }
            requestErrors++;
            this.batchMessage.set(message || 'Não foi possível solicitar um dos áudios.');
            break;
          }
        }
      }

      this.batchMessage.set('Aguardando a conclusão dos áudios enviados…');
      if (!await this.waitForBatch('finish')) return;
      await this.audio.refresh();
      if (this.batchComplete()) {
        this.batchMessage.set('Todos os áudios desta preparação estão prontos.');
      } else {
        const failed = this.batchFailed() + requestErrors;
        this.batchMessage.set(failed
          ? this.batchDone() + ' de ' + this.responses().length + ' áudios prontos. ' + failed + ' precisam ser conferidos; você pode retomar a geração.'
          : this.batchDone() + ' de ' + this.responses().length + ' áudios prontos. Você pode retomar a geração.');
      }
    } catch {
      this.batchMessage.set('A geração foi interrompida. Os pedidos já enviados continuam na fila; você pode retomar depois.');
    } finally {
      if (!this.destroyRef.destroyed) this.generatingAll.set(false);
    }
  }

  private async waitForBatch(target: 'slot' | 'finish'): Promise<boolean> {
    if (target === 'finish' && this.batchActive() === 0) return true;
    let waitingSeconds = 0;
    while (!this.destroyRef.destroyed) {
      await new Promise<void>((resolve) => setTimeout(resolve, 5_000));
      if (this.destroyRef.destroyed) return false;
      await this.audio.refresh();
      const active = this.responses()
        .map((response) => this.audio.entries()[response.id]?.state ?? '')
        .filter((state) => ['waiting', 'pending', 'processing'].includes(state));
      if (active.length > 0 && active.every((state) => state === 'waiting')) waitingSeconds += 5;
      else waitingSeconds = 0;

      if (target === 'slot' && active.length < 10) return true;
      if (target === 'finish' && active.length === 0) return true;
      if (waitingSeconds >= 40) {
        this.batchMessage.set('O agente de áudio parece estar desligado. Inicie os serviços no computador e toque em “Retomar geração”.');
        return false;
      }
    }
    return false;
  }

}

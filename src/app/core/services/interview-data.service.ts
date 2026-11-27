import { Injectable, signal } from '@angular/core';
import { DEMO_PREPARATIONS, DEMO_RESPONSES } from '../data/demo-data';
import { Preparation } from '../models/preparation.model';
import { ResponseCard } from '../models/response-card.model';

@Injectable({ providedIn: 'root' })
export class InterviewDataService {
  private readonly preparationsState = signal<Preparation[]>(DEMO_PREPARATIONS);
  private readonly responsesState = signal<Record<string, ResponseCard[]>>(
    Object.fromEntries(
      DEMO_PREPARATIONS.map((preparation) => [
        preparation.id,
        DEMO_RESPONSES.filter((response) =>
          preparation.topics.includes(this.topicFor(response.id)),
        ),
      ]),
    ),
  );

  readonly preparations = this.preparationsState.asReadonly();

  getPreparation(id: string): Preparation | undefined {
    return this.preparationsState().find((preparation) => preparation.id === id);
  }

  getResponses(preparationId: string): ResponseCard[] {
    return this.responsesState()[preparationId] ?? [];
  }

  getResponse(preparationId: string, responseId: string): ResponseCard | undefined {
    return this.getResponses(preparationId).find((response) => response.id === responseId);
  }

  responseCount(preparationId: string): number {
    return this.getResponses(preparationId).length;
  }

  audioCount(preparationId: string): number {
    return this.getResponses(preparationId).filter((response) => response.audioAvailable).length;
  }

  createPreparation(title: string): Preparation {
    const normalizedId = title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const id = `${normalizedId || 'preparacao'}-${Date.now()}`;
    const preparation: Preparation = {
      id,
      title: title.trim(),
      summary: 'Preparação pessoal',
      icon: 'combined',
      topics: [],
    };

    this.preparationsState.update((preparations) => [...preparations, preparation]);
    this.responsesState.update((responses) => ({ ...responses, [id]: [] }));

    return preparation;
  }

  saveResponse(preparationId: string, response: ResponseCard): void {
    this.responsesState.update((responses) => {
      const currentResponses = responses[preparationId] ?? [];
      const responseExists = currentResponses.some((item) => item.id === response.id);
      const updatedResponses = responseExists
        ? currentResponses.map((item) => (item.id === response.id ? response : item))
        : [...currentResponses, response];

      return { ...responses, [preparationId]: updatedResponses };
    });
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

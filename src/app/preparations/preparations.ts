import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';

@Component({
  selector: 'app-preparations',
  imports: [FormsModule, RouterLink],
  templateUrl: './preparations.html',
  styleUrl: './preparations.scss',
})
export class Preparations implements OnInit {
  protected readonly data = inject(InterviewDataService);
  protected readonly cards = computed(() => [...this.data.demoPreparations, ...this.data.preparations()]);
  protected readonly createOpen = signal(false);
  protected readonly newTitle = signal('');
  protected readonly notice = signal('');
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly saving = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      await this.data.loadPreparations();
    } catch (error) {
      this.loadError.set(interviewDataMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreate(): void {
    this.saveError.set('');
    this.createOpen.set(true);
  }

  protected closeCreate(): void {
    if (!this.saving()) this.createOpen.set(false);
  }

  protected async createPreparation(): Promise<void> {
    const title = this.newTitle().trim();
    if (!title || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.notice.set('');
    try {
      await this.data.createPreparation(title);
      this.newTitle.set('');
      this.createOpen.set(false);
      this.notice.set('Preparação salva.');
    } catch (error) {
      this.saveError.set(interviewDataMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

}

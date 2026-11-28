import { CardAppearance } from '../shared/card-appearance/card-appearance';
import { Component, computed, ElementRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InterviewDataService, interviewDataMessage } from '../core/services/interview-data.service';
import { CARD_COLORS, cardColor } from '../core/models/card-colors';
import { DeletionService } from '../core/services/deletion.service';
import { Preparation, PreparationIcon } from '../core/models/preparation.model';
import { cardIcon } from '../core/models/card-icons';
import { CardIconComponent } from '../shared/card-icon/card-icon';
import { LongPressOrderDirective } from '../shared/long-press-order.directive';
import { DialogFocusDirective } from '../shared/dialog-focus.directive';
import { NoticeComponent } from '../shared/notice.component';

@Component({
  selector: 'app-preparations',
  imports: [FormsModule, RouterLink, LongPressOrderDirective, DialogFocusDirective, NoticeComponent, CardAppearance, CardIconComponent],
  templateUrl: './preparations.html',
  styleUrl: './preparations.scss',
})
export class Preparations implements OnInit {
  protected readonly data = inject(InterviewDataService);
  protected readonly deletion = inject(DeletionService);
  private readonly element = inject(ElementRef<HTMLElement>);
  protected readonly organizing = signal(false);
  protected readonly draggingId = signal<string | null>(null);
  protected readonly order = signal<string[]>([]);
  protected readonly cards = computed(() => [...(this.data.importedExamples() ? [] : this.data.demoPreparations), ...(this.organizing()
    ? this.order().map(id => this.data.preparations().find(item => item.id === id)).filter((item): item is Preparation => !!item)
    : this.data.preparations())]);
  protected readonly editing = signal<Preparation | null>(null);
  protected readonly newIcon = signal<PreparationIcon>('projects');
  private iconChosen = false;
  private suppressNavigationUntil = 0;
  protected readonly createOpen = signal(false);
  protected readonly newTitle = signal('');
  protected readonly colors = CARD_COLORS;
  protected readonly cardColor = cardColor;
  protected readonly newColor = signal<string>(CARD_COLORS[0]);
  protected readonly notice = signal('');
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly deleting = signal<Preparation | null>(null);
  protected readonly menu = signal<Preparation | null>(null);
  protected readonly deleteError = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      try { await this.deletion.resume(); }
      catch { this.loadError.set('Não foi possível verificar exclusões pendentes.'); }
      await this.data.importExamples();
      await this.data.loadPreparations();
    } catch (error) {
      this.loadError.set(interviewDataMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async deletePreparation(id: string, title: string): Promise<void> {
    if (this.deletion.busy()) return;
    this.loadError.set('');
    this.deleteError.set('');
    try {
      await this.deletion.begin(id, null);
      await this.data.loadPreparations();
      this.deleting.set(null);
    } catch {
      this.deleteError.set('A exclusão não foi concluída. Tente novamente para retomá-la.');
    }
  }

  protected openCreate(): void {
    this.saveError.set('');
    this.submitted.set(false);
    this.newTitle.set(''); this.editing.set(null); this.newIcon.set('projects'); this.iconChosen = false;
    this.newColor.set(CARD_COLORS[this.data.preparations().length % CARD_COLORS.length]);
    this.createOpen.set(true);
  }

  protected openEdit(item: Preparation): void {
    this.saveError.set(''); this.submitted.set(false); this.editing.set(item); this.newTitle.set(item.title);
    this.newColor.set(cardColor(item.id, item.color)); this.newIcon.set(item.icon); this.iconChosen = true;
    this.createOpen.set(true);
  }

  protected updateTitle(value: string): void {
    this.newTitle.set(value);
    if (!this.iconChosen) {
      const text = value.toLowerCase();
      this.newIcon.set(text.includes('angular') ? 'angular' : text.includes('spring') ? 'spring-boot' :
        text.includes('docker') ? 'docker' : text.includes('postgres') ? 'postgresql' :
        text.includes('react') ? 'react' : text.includes('.net') ? 'dotnet' : 'projects');
    }
  }
  protected chooseAppearanceIcon(value: string): void { const option = cardIcon(value); if (option) this.chooseIcon(option.id); }
  protected chooseIcon(icon: PreparationIcon): void { this.iconChosen = true; this.newIcon.set(icon); }
  protected startOrder(): void { this.order.set(this.data.preparations().map(item => item.id)); this.organizing.set(true); }
  protected holdStart(id: string): void { this.draggingId.set(id); this.startOrder(); }
  protected preventDragClick(event: MouseEvent): void { if (this.organizing() || Date.now() < this.suppressNavigationUntil) event.preventDefault(); }
  protected hoverOrder(drop: { from: string; to: string }): void {
    const ids = [...this.order()]; const from = ids.indexOf(drop.from); const to = ids.indexOf(drop.to);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]); this.order.set(ids);
  }
  protected async dropOrder(drop: { from: string; to: string }): Promise<void> {
    this.draggingId.set(null);
    this.suppressNavigationUntil = Date.now() + 500;
    const ids = [...this.order()]; const from = ids.indexOf(drop.from); const to = ids.indexOf(drop.to);
    if (from < 0 || to < 0) { this.organizing.set(false); return; }
    if (this.order().every((id, index) => id === this.data.preparations()[index]?.id)) { this.organizing.set(false); return; }
    await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }
  protected async keyboardMove(item: Preparation, offset: number): Promise<void> {
    this.menu.set(null); this.startOrder(); this.move(item.id, offset); await this.saveOrder();
    if (this.organizing()) this.organizing.set(false);
  }
  protected move(id: string, offset: number): void {
    const ids = [...this.order()]; const from = ids.indexOf(id); const to = from + offset;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]]; this.order.set(ids);
  }
  protected startDrag(event: PointerEvent): void { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }
  protected finishDrag(event: PointerEvent, id: string): void {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-order-id]')?.dataset['orderId'];
    const ids = [...this.order()]; const from = ids.indexOf(id); const to = ids.indexOf(target ?? '');
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]); this.order.set(ids);
  }
  protected async saveOrder(): Promise<void> {
    if (this.saving()) return; this.saving.set(true); this.loadError.set('');
    try { await this.data.reorder(null, this.order()); this.organizing.set(false); }
    catch (error) { this.loadError.set(interviewDataMessage(error)); }
    finally { this.saving.set(false); }
  }

  protected closeCreate(): void {
    if (!this.saving()) this.createOpen.set(false);
  }

  protected async createPreparation(): Promise<void> {
    const title = this.newTitle().trim();
    if (this.saving()) return;
    this.submitted.set(true);
    if (!title) { const input = (this.element.nativeElement as HTMLElement).querySelector<HTMLElement>('[name="preparationTitle"]'); input?.focus(); input?.scrollIntoView?.({ block: 'center' }); return; }
    this.saving.set(true);
    this.saveError.set('');
    this.notice.set('');
    try {
      if (this.editing()) await this.data.updatePreparation(this.editing()!.id, title, this.newColor(), this.newIcon());
      else await this.data.createPreparation(title, this.newColor(), this.newIcon());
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

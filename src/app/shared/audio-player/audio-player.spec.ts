import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AudioEntry, AudioLibrary } from '../../core/services/audio-library.service';
import { AudioPlayer } from './audio-player';

describe('AudioPlayer', () => {
  const response = { id: 'response', title: 'Angular', answer: 'Minha resposta', category: '', icon: 'angular' };
  const entries = signal<Record<string, AudioEntry>>({});
  const enqueue = vi.fn();
  const url = vi.fn();

  beforeEach(() => {
    entries.set({});
    enqueue.mockReset().mockResolvedValue(undefined);
    url.mockReset().mockResolvedValue('https://example.test/audio.mp3');
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [{ provide: AudioLibrary, useValue: { entries, enqueue, url } }],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  function player() {
    const fixture = TestBed.createComponent(AudioPlayer);
    fixture.componentRef.setInput('response', response);
    fixture.detectChanges();
    return fixture;
  }

  it('does not enqueue or sign anything until the user acts', async () => {
    const fixture = player();
    expect(enqueue).not.toHaveBeenCalled();
    expect(url).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('.audio-player__queue').click();
    await fixture.whenStable();
    expect(enqueue).toHaveBeenCalledOnce();
    expect(enqueue).toHaveBeenCalledWith(response.id, false);
  });

  it('keeps playback enabled while a replacement waits for the computer', async () => {
    entries.set({ response: {
      response_id: response.id, state: 'waiting', storage_path: 'old/audio.mp3',
      duration_seconds: 38, error_message: null,
    } });
    const fixture = player();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aguardando computador');
    expect(fixture.nativeElement.textContent).toContain('00:38');
    expect(fixture.nativeElement.querySelector('.audio-player__play').disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('.audio-player__queue')).toBeNull();
    expect(url).toHaveBeenCalledWith('old/audio.mp3');
    fixture.destroy();
  });

  it('hides generation on demonstration responses', () => {
    const fixture = player();
    fixture.componentRef.setInput('demo', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.audio-player__queue')).toBeNull();
  });
});

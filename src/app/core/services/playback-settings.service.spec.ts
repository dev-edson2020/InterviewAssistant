import { PlaybackSettings } from './playback-settings.service';
import { TestBed } from '@angular/core/testing';
import { InterviewDataService } from './interview-data.service';
import { signal } from '@angular/core';

describe('PlaybackSettings', () => {
  it('mantém a velocidade válida e rejeita valores fora do intervalo', () => {
    TestBed.configureTestingModule({ providers: [{ provide: InterviewDataService, useValue: { audioOwner: signal(null) } }] });
    const settings = TestBed.inject(PlaybackSettings);
    settings.setSpeed(1.25);
    expect(settings.speed()).toBe(1.25);
    settings.setSpeed(9);
    expect(settings.speed()).toBe(1.25);
  });
});

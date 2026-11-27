import { Component, Input } from '@angular/core';
import { ResponseCard } from '../../core/models/response-card.model';

@Component({
  selector: 'app-audio-player',
  templateUrl: './audio-player.html',
  styleUrl: './audio-player.scss',
})
export class AudioPlayer {
  @Input() response: ResponseCard | null = null;
}

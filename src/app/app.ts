import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppHeader } from './shared/app-header/app-header';
import { AppNavigation } from './shared/app-navigation';
import { PersistentPlayer } from './shared/persistent-player';

@Component({
  imports: [AppHeader, AppNavigation, PersistentPlayer, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}

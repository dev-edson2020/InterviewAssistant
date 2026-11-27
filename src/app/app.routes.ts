import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./preparations/preparations').then((module) => module.Preparations),
  },
  {
    path: 'preparations/:preparationId/responses/new',
    loadComponent: () =>
      import('./response-editor/response-editor').then((module) => module.ResponseEditor),
  },
  {
    path: 'preparations/:preparationId/responses/:responseId/edit',
    loadComponent: () =>
      import('./response-editor/response-editor').then((module) => module.ResponseEditor),
  },
  {
    path: 'preparations/:preparationId/responses',
    loadComponent: () =>
      import('./responses/response-list').then((module) => module.ResponseList),
  },
  { path: '**', redirectTo: '' },
];

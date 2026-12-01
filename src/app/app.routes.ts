import { Routes } from '@angular/router';
import { requireAuth, requireRecovery } from './core/auth/auth.guard';

const loadAuthPage = () => import('./auth/auth-page').then((module) => module.AuthPage);

export const routes: Routes = [
  { path: 'login', loadComponent: loadAuthPage, data: { authMode: 'login' } },
  { path: 'cadastro', loadComponent: loadAuthPage, data: { authMode: 'signup' } },
  { path: 'recuperar-senha', loadComponent: loadAuthPage, data: { authMode: 'request' } },
  {
    path: 'redefinir-senha',
    canActivate: [requireRecovery],
    loadComponent: loadAuthPage,
    data: { authMode: 'reset' },
  },
  {
    path: 'auth/callback',
    loadComponent: () => import('./auth/auth-callback').then((module) => module.AuthCallback),
  },
  {
    path: 'configuracoes',
    canActivate: [requireAuth],
    loadComponent: () => import('./settings/settings').then((module) => module.Settings),
  },
  {
    path: '',
    pathMatch: 'full',
    canActivate: [requireAuth],
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'preparations',
    pathMatch: 'full',
    redirectTo: 'preparations/lista/responses',
  },
  {
    // Reserved literal: "lista" is not a valid database UUID or demo ID. Its shape
    // is recognized by the existing session handling without changing AuthService.
    path: 'preparations/lista/responses',
    pathMatch: 'full',
    canActivate: [requireAuth],
    loadComponent: () =>
      import('./preparations/preparations').then((module) => module.Preparations),
  },
  {
    path: 'preparations/:preparationId/responses/new',
    canActivate: [requireAuth],
    loadComponent: () =>
      import('./response-editor/response-editor').then((module) => module.ResponseEditor),
  },
  {
    path: 'preparations/:preparationId/responses/:responseId/edit',
    canActivate: [requireAuth],
    loadComponent: () =>
      import('./response-editor/response-editor').then((module) => module.ResponseEditor),
  },
  {
    path: 'preparations/:preparationId/responses',
    canActivate: [requireAuth],
    loadComponent: () =>
      import('./responses/response-list').then((module) => module.ResponseList),
  },
  { path: '**', redirectTo: '' },
];

import { routes } from './app.routes';

describe('application routes', () => {
  it('opens Preparações when the user enters the root URL', () => {
    const root = routes.find(route => route.path === '');

    expect(root).toBeDefined();
    expect(root?.pathMatch).toBe('full');
    expect(root?.redirectTo).toBe('preparations');
    expect(root?.loadComponent).toBeUndefined();
  });

  it('keeps the response list nested under the selected preparation', () => {
    const responseRoute = routes.find(route => route.path === 'preparations/:preparationId/responses');

    expect(responseRoute).toBeDefined();
    expect(responseRoute?.canActivate).toBeDefined();
    expect(responseRoute?.loadComponent).toBeDefined();
  });

  it('keeps Ajustes as a separate authenticated screen', () => {
    const settingsRoute = routes.find(route => route.path === 'configuracoes');

    expect(settingsRoute).toBeDefined();
    expect(settingsRoute?.canActivate).toBeDefined();
    expect(settingsRoute?.loadComponent).toBeDefined();
  });
});

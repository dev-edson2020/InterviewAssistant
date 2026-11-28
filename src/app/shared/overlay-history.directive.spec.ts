import { TestBed } from '@angular/core/testing';
import { OverlayHistory } from './overlay-history.directive';

describe('histórico de painéis', () => {
  it('fecha o painel ao voltar e preserva a navegação seguinte', async () => {
    const history = TestBed.inject(OverlayHistory);
    const panel = document.createElement('div');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const push = vi.spyOn(window.history, 'pushState');
    let closed = false;
    panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') { closed = true; history.close(panel); } });
    history.open(panel);
    expect(push).toHaveBeenCalledOnce();
    window.dispatchEvent(new PopStateEvent('popstate'));
    await Promise.resolve();
    expect(closed).toBe(true);
    expect(back).not.toHaveBeenCalled();
    push.mockRestore(); back.mockRestore();
  });

  it('retira o estado do painel antes de abrir outra tela', async () => {
    const history = TestBed.inject(OverlayHistory);
    const panel = document.createElement('div');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const navigate = vi.fn();
    history.open(panel);
    history.afterClose(navigate);
    history.close(panel);
    await Promise.resolve();
    expect(back).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(navigate).toHaveBeenCalledOnce();
    back.mockRestore();
  });
  it('usa a entrada tempor?ria para navegar sem voltar antes', async () => {
    const history = TestBed.inject(OverlayHistory);
    const panel = document.createElement('div');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const navigate = vi.fn();
    history.open(panel);
    history.afterClose(navigate, true);
    history.close(panel);
    await Promise.resolve();
    expect(back).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledOnce();
    back.mockRestore();
  });

});

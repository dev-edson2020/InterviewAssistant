import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ActivePreparation } from '../core/services/active-preparation.service';
import { InterviewDataService } from '../core/services/interview-data.service';
import { AppNavigation } from './app-navigation';

@Component({ template: '' })
class RouteStub {}

describe('AppNavigation', () => {
  const status = signal('signed-in');
  const owner = signal<string | null>('user-1');

  beforeEach(() => {
    status.set('signed-in');
    owner.set('user-1');
    TestBed.configureTestingModule({
      imports: [AppNavigation],
      providers: [
        { provide: AuthService, useValue: { status } },
        { provide: InterviewDataService, useValue: { audioOwner: owner } },
        provideRouter([
          { path: '', component: RouteStub },
          { path: 'preparations/lista/responses', pathMatch: 'full', redirectTo: 'preparations' },
          { path: 'preparations', component: RouteStub },
          { path: 'preparations/:preparationId/responses', component: RouteStub },
          { path: 'configuracoes', component: RouteStub },
        ]),
      ],
    });
  });

  it('distinguishes Início and Preparações and returns to the last opened responses', async () => {
    const fixture = TestBed.createComponent(AppNavigation);
    const router = TestBed.inject(Router);
    const active = TestBed.inject(ActivePreparation);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/"]').getAttribute('aria-current')).toBe('page');
    expect(fixture.nativeElement.querySelector('a[href="/preparations"]').getAttribute('aria-current')).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-navigation__unavailable')).not.toBeNull();

    await router.navigateByUrl('/preparations/alpha/responses');
    fixture.detectChanges();
    expect(active.id()).toBe('alpha');
    expect(fixture.nativeElement.querySelector('a[href="/preparations/alpha/responses"]').getAttribute('aria-current')).toBe('page');

    await router.navigateByUrl('/preparations/lista/responses');
    fixture.detectChanges();
    expect(router.url).toBe('/preparations');
    expect(fixture.nativeElement.querySelector('a[href="/preparations"]').getAttribute('aria-current')).toBe('page');
    expect(active.id()).toBe('alpha');
    expect(fixture.nativeElement.querySelector('a[href="/preparations/alpha/responses"]')).not.toBeNull();

    await router.navigateByUrl('/preparations/beta/responses');
    fixture.detectChanges();
    expect(active.id()).toBe('beta');
    await router.navigateByUrl('/preparations');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/preparations/beta/responses"]')).not.toBeNull();
  });

  it('clears the active preparation when the user signs out', async () => {
    const fixture = TestBed.createComponent(AppNavigation);
    const active = TestBed.inject(ActivePreparation);
    await TestBed.inject(Router).navigateByUrl('/preparations/alpha/responses');
    fixture.detectChanges();
    expect(active.id()).toBe('alpha');
    status.set('signed-out');
    fixture.detectChanges();
    expect(active.id()).toBeNull();
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });

  it('clears the selected preparation if the authenticated account changes', async () => {
    const fixture = TestBed.createComponent(AppNavigation);
    const active = TestBed.inject(ActivePreparation);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/preparations/alpha/responses');
    fixture.detectChanges();
    expect(active.id()).toBe('alpha');
    owner.set('user-2');
    fixture.detectChanges();
    expect(active.id()).toBeNull();
  });
});

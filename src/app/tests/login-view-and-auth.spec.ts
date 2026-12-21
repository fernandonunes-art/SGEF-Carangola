import '@angular/compiler';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Injector, runInInjectionContext } from '@angular/core';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';
import { ThemeService } from '../services/theme';
import { LoginViewComponent } from '../components/login-view/login-view.component';
import { EphemeralServerContext, startEphemeralTestServer } from './test-server-helper';

describe('LoginViewComponent e AuthService — Autenticação e Perfis Institucionais', () => {
  let serverCtx: EphemeralServerContext;
  let injector: Injector;
  let authService: AuthService;
  let vacationService: VacationService;
  let component: LoginViewComponent;

  beforeAll(async () => {
    serverCtx = await startEphemeralTestServer();
  });

  afterAll(async () => {
    await serverCtx.close();
  });

  beforeEach(() => {
    injector = Injector.create({
      providers: [
        { provide: VacationService, useClass: VacationService },
        { provide: AuthService, useClass: AuthService },
        { provide: ThemeService, useClass: ThemeService },
      ],
    });

    authService = injector.get(AuthService);
    vacationService = injector.get(VacationService);

    component = runInInjectionContext(injector, () => new LoginViewComponent());
    authService.logout();
  });

  it('deve inicializar desautenticado e com senha mascarada sem credenciais pré-preenchidas', () => {
    expect(authService.isAuthenticated()).toBe(false);
    expect(authService.currentUser()).toBeNull();
    expect(component.showPassword()).toBe(false);
    expect(component.loginForm.controls.email.value).toBe('');
    expect(component.loginForm.controls.password.value).toBe('');
  });

  it('deve alternar a visibilidade da senha via togglePasswordVisibility', () => {
    expect(component.showPassword()).toBe(false);
    component.togglePasswordVisibility();
    expect(component.showPassword()).toBe(true);
    component.togglePasswordVisibility();
    expect(component.showPassword()).toBe(false);
  });

  it('deve identificar corretamente e-mails institucionais (@educacao.mg.gov.br)', () => {
    component.loginForm.controls.email.setValue('servidor@educacao.mg.gov.br');
    expect(component.isInstitutionalEmail()).toBe(true);

    component.loginForm.controls.email.setValue('usuario@gmail.com');
    expect(component.isInstitutionalEmail()).toBe(false);
  });

  it('deve rejeitar login com senha incorreta no servidor', async () => {
    await expect(
      authService.loginWithCredentials('sre.carangola.dipe@educacao.mg.gov.br', 'WrongPass#99')
    ).rejects.toThrow();
    expect(authService.isAuthenticated()).toBe(false);
  });

  it('deve autenticar com credenciais de Direção Escolar (ESCOLA_DIRECAO)', async () => {
    const session = await authService.loginWithCredentials(
      'escola.97012@educacao.mg.gov.br',
      serverCtx.testPassword,
      'esc-97012'
    );

    expect(authService.isAuthenticated()).toBe(true);
    expect(session.role).toBe('ESCOLA_DIRECAO');
    expect(session.token).toBeTruthy();
    expect(authService.isEscolaDirecao()).toBe(true);
    expect(authService.isDipeAdmin()).toBe(false);
    expect(vacationService.selectedSchoolId()).toBe('esc-97012');
  });

  it('deve autenticar com credenciais DIPE Regional (DIPE_ADMIN)', async () => {
    const session = await authService.loginWithCredentials(
      'sre.carangola.dipe@educacao.mg.gov.br',
      serverCtx.testPassword
    );

    expect(authService.isAuthenticated()).toBe(true);
    expect(session.role).toBe('DIPE_ADMIN');
    expect(session.token).toBeTruthy();
    expect(authService.isDipeAdmin()).toBe(true);
  });

  it('deve autenticar com credenciais de Administrador Geral TI (ADMIN_TI)', async () => {
    const session = await authService.loginWithCredentials(
      'admin.ti@educacao.mg.gov.br',
      serverCtx.testPassword
    );

    expect(authService.isAuthenticated()).toBe(true);
    expect(session.role).toBe('ADMIN_TI');
    expect(authService.isAdminTi()).toBe(true);
    expect(authService.isDipeAdmin()).toBe(true);
  });

  it('deve orientar redefinição de senha via DIPE sem gerar protocolos fictícios', async () => {
    component.openForgotPasswordModal();
    expect(component.isForgotModalOpen()).toBe(true);

    component.forgotForm.controls.recoveryEmail.setValue('maria.dornelas@educacao.mg.gov.br');
    await component.onSubmitForgotPassword();

    expect(component.recoverySuccessMessage()).toContain('sre.carangola.dipe@educacao.mg.gov.br');
    expect(component.recoverySuccessMessage()).not.toContain('Protocolo #');

    component.closeForgotPasswordModal();
    expect(component.isForgotModalOpen()).toBe(false);
  });
});

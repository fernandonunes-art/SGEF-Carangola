import '@angular/compiler';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Injector } from '@angular/core';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';
import { EphemeralServerContext, startEphemeralTestServer } from './test-server-helper';

describe('SGEF — Segurança de Contexto e Isolamento Estrito por Escola', () => {
  let serverCtx: EphemeralServerContext;
  let injector: Injector;
  let authService: AuthService;
  let vacationService: VacationService;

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
      ],
    });

    authService = injector.get(AuthService);
    vacationService = injector.get(VacationService);

    authService.logout();
  });

  it('deve bloquear tentativa de alternância de escola quando o usuário for ESCOLA_DIRECAO', async () => {
    await authService.loginWithCredentials(
      'escola.97012@educacao.mg.gov.br',
      serverCtx.testPassword,
      'esc-97012'
    );

    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.currentUser()?.role).toBe('ESCOLA_DIRECAO');
    expect(authService.currentUser()?.schoolId).toBe('esc-97012');
    expect(vacationService.selectedSchoolId()).toBe('esc-97012');

    vacationService.setSchool('esc-96920');

    expect(vacationService.selectedSchoolId()).toBe('esc-97012');
  });

  it('deve permitir livre alternância de escola quando o usuário for DIPE_ADMIN ou ADMIN_TI', async () => {
    await authService.loginWithCredentials(
      'sre.carangola.dipe@educacao.mg.gov.br',
      serverCtx.testPassword
    );

    expect(authService.isAuthenticated()).toBe(true);
    expect(authService.isDipeAdmin()).toBe(true);

    vacationService.setSchool('esc-96920');
    expect(vacationService.selectedSchoolId()).toBe('esc-96920');

    vacationService.setSchool('esc-96750');
    expect(vacationService.selectedSchoolId()).toBe('esc-96750');
  });
});

import '@angular/compiler';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Injector } from '@angular/core';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';
import { LegalVacationValidator } from '../utils/legal-vacation-validator';
import { TOTAL_WORKING_DAYS } from '../models/vacation.model';
import { EphemeralServerContext, startEphemeralTestServer } from './test-server-helper';

describe('SGEF — Regra Estrita de 25 Dias Úteis, Auditoria, Trava 30 Dias e Escopo', () => {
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

  it('deve fixar TOTAL_WORKING_DAYS em 25 e rejeitar escalas com 24 ou 30 dias úteis', () => {
    expect(TOTAL_WORKING_DAYS).toBe(25);

    const server = {
      masp: '1.234.567-8',
      contractType: 'Efetivo',
      admissionDate: '2020-02-01',
    };

    const tooShort = LegalVacationValidator.validateCompleteSchedule(
      server,
      [{ order: 1, startDate: '2027-01-04', workingDays: 24 }],
      2027
    );
    expect(tooShort.isValid).toBe(false);
    expect(tooShort.errorCode).toBe('EXCEEDS_ANNUAL_LIMIT');

    const thirtyDays = LegalVacationValidator.validateCompleteSchedule(
      server,
      [
        { order: 1, startDate: '2027-01-04', workingDays: 15 },
        { order: 2, startDate: '2027-07-05', workingDays: 15 },
      ],
      2027
    );
    expect(thirtyDays.isValid).toBe(false);
    expect(thirtyDays.errorCode).toBe('EXCEEDS_ANNUAL_LIMIT');
  });

  it('deve aceitar fracionamentos estritos 15+10 e 12+13 e bloquear 2º período sobreposto ao 1º', () => {
    const server = {
      masp: '1.234.567-8',
      contractType: 'Efetivo',
      admissionDate: '2020-02-01',
    };

    const valid15_10 = LegalVacationValidator.validateCompleteSchedule(
      server,
      [
        { order: 1, startDate: '2027-01-04', endDate: '2027-01-22', workingDays: 15 },
        { order: 2, startDate: '2027-07-05', endDate: '2027-07-16', workingDays: 10 },
      ],
      2027
    );
    expect(valid15_10.isValid).toBe(true);

    const valid12_13 = LegalVacationValidator.validateCompleteSchedule(
      server,
      [
        { order: 1, startDate: '2027-02-01', endDate: '2027-02-16', workingDays: 12 },
        { order: 2, startDate: '2027-08-02', endDate: '2027-08-18', workingDays: 13 },
      ],
      2027
    );
    expect(valid12_13.isValid).toBe(true);

    const invalidChronology = LegalVacationValidator.validateCompleteSchedule(
      server,
      [
        { order: 1, startDate: '2027-01-04', endDate: '2027-01-22', workingDays: 15 },
        { order: 2, startDate: '2027-01-20', endDate: '2027-02-02', workingDays: 10 },
      ],
      2027
    );
    expect(invalidChronology.isValid).toBe(false);
    expect(invalidChronology.errorCode).toBe('INVALID_DATE_SEQUENCE');
  });

  it('deve validar a carência de 11 meses para contratado sob Lei nº 23.750/2020', () => {
    const tempStaff = {
      masp: '9.000.111-2',
      contractType: 'Designado / Convocado',
      admissionDate: '2026-08-01',
    };

    const blocked = LegalVacationValidator.validateGracePeriod(tempStaff, '2027-03-01');
    expect(blocked.isValid).toBe(false);
    expect(blocked.errorCode).toBe('GRACE_PERIOD_SHORT');
    expect(blocked.servedMonths).toBe(7);

    const allowed = LegalVacationValidator.validateGracePeriod(tempStaff, '2027-07-01');
    expect(allowed.isValid).toBe(true);
    expect(allowed.servedMonths).toBeGreaterThanOrEqual(11);
  });

  it('deve registrar trilha de auditoria (changeLog) na criação, edição e homologação', async () => {
    await authService.loginWithCredentials('sre.carangola.dipe@educacao.mg.gov.br', serverCtx.testPassword);

    const staff = vacationService.addStaff({
      masp: '1.555.444-3',
      name: 'MARIA CLARA TESTE AUDITORIA',
      adm: '01',
      email: 'maria.teste@educacao.mg.gov.br',
      role: 'ATB',
      cargoFormal: 'ATBD1/A',
      roleCategory: 'Administrativo',
      department: 'Secretaria Escolar',
      schoolId: 'esc-97012',
      admissionDate: '2022-03-01',
      contractType: 'Efetivo',
    });

    const created = vacationService.saveSchedule({
      staffId: staff.id,
      schoolId: 'esc-97012',
      acquisitionPeriod: '2026/2027',
      exerciseYear: 2027,
      fractionType: 'integral_25',
      status: 'Aguardando Homologação',
      periods: [
        {
          order: 1,
          days: 25,
          startDate: '2027-05-03',
          endDate: '2027-06-07',
          returnDate: '2027-06-08',
          status: 'Programado',
        },
      ],
    });

    expect(created.changeLog?.length).toBe(1);
    expect(created.changeLog?.[0].action).toBe('CRIACAO');

    const updated = vacationService.saveSchedule({
      id: created.id,
      staffId: staff.id,
      schoolId: 'esc-97012',
      acquisitionPeriod: '2026/2027',
      exerciseYear: 2027,
      fractionType: 'fracionado_15_10',
      status: 'Aguardando Homologação',
      observation: 'Fracionamento ajustado a pedido da unidade.',
      periods: [
        {
          order: 1,
          days: 15,
          startDate: '2027-05-03',
          endDate: '2027-05-21',
          returnDate: '2027-05-24',
          status: 'Programado',
        },
        {
          order: 2,
          days: 10,
          startDate: '2027-09-01',
          endDate: '2027-09-15',
          returnDate: '2027-09-16',
          status: 'Programado',
        },
      ],
    });

    expect(updated.changeLog?.length).toBe(2);
    expect(updated.changeLog?.[1].action).toBe('ALTERACAO_SOLICITADA');
    expect(updated.previousPeriodsSnapshot?.length).toBe(1);

    vacationService.homologateSchedule(updated.id);
    const afterHomolog = vacationService.schedules().find((s) => s.id === updated.id);
    expect(afterHomolog?.status).toBe('Homologado');
    expect(afterHomolog?.changeLog?.length).toBe(3);
    expect(afterHomolog?.changeLog?.[2].action).toBe('HOMOLOGADA_DIPE');
  });

  it('deve bloquear remarcação < 30 dias sem exceção médica (Item 6.3) e liberar com laudo', async () => {
    await authService.loginWithCredentials('sre.carangola.dipe@educacao.mg.gov.br', serverCtx.testPassword);
    const target = vacationService.currentSchoolSchedules()[0];
    expect(target).toBeDefined();
    const targetStaff = vacationService.staffMembers().find((s) => s.id === target.staffId)!;
    expect(targetStaff).toBeDefined();

    await fetch(`${serverCtx.baseUrl}/api/servidores`, {
      method: 'POST',
      headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(targetStaff),
    });
    const seedSchRes = await fetch(`${serverCtx.baseUrl}/api/escalas`, {
      method: 'POST',
      headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ schedule: target, periods: target.periods }),
    });
    expect(seedSchRes.status).toBe(201);

    const nearFuture = new Date();
    nearFuture.setDate(nearFuture.getDate() + 10);
    const nearIso = `${nearFuture.getFullYear()}-${String(nearFuture.getMonth() + 1).padStart(2, '0')}-${String(nearFuture.getDate()).padStart(2, '0')}`;

    const blocked = await vacationService.rescheduleVacation(target.id, {
      periodNumber: 1,
      newStartDate: nearIso,
      reason: 'Troca administrativa ordinária',
    });

    expect(blocked.success).toBe(false);
    expect(blocked.message).toContain('item 6.3 do Memorando-Circular nº 20/2023');

    const exempted = await vacationService.rescheduleVacation(target.id, {
      periodNumber: 1,
      newStartDate: nearIso,
      reason: 'Licença Médica Emergencial pós-cirúrgica',
      isEmergencyMedicalLeave: true,
      medicalReportNumber: 'SCPMSO-2027-8810',
    });

    expect(exempted.success).toBe(true);
    const updated = vacationService.schedules().find((s) => s.id === target.id);
    const lastLog = updated?.changeLog?.[updated.changeLog.length - 1];
    expect(lastLog?.action).toBe('EXCECAO_LICENCA');
    expect(lastLog?.justification).toContain('SCPMSO-2027-8810');
  });

  it('deve manter isolamento de escola para ESCOLA_DIRECAO e liberar visão consolidada para DIPE_ADMIN', async () => {
    await authService.loginWithCredentials('escola.97012@educacao.mg.gov.br', serverCtx.testPassword, 'esc-97012');
    expect(authService.isEscolaDirecao()).toBe(true);
    expect(authService.isDipeAdmin()).toBe(false);

    vacationService.setSchool('esc-96920');
    expect(vacationService.selectedSchoolId()).toBe('esc-97012');

    await authService.loginWithCredentials('sre.carangola.dipe@educacao.mg.gov.br', serverCtx.testPassword);
    expect(authService.isDipeAdmin()).toBe(true);
    expect(authService.isEscolaDirecao()).toBe(false);
    vacationService.setSchool('esc-96920');
    expect(vacationService.selectedSchoolId()).toBe('esc-96920');
  });
});

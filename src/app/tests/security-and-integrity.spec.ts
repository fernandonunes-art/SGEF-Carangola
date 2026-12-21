import '@angular/compiler';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Injector } from '@angular/core';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';
import { GoogleCalendar } from '../services/google-calendar';
import { calculateVacationPeriod, getMoveableBrazilianHolidays } from '../utils/vacation-calculator';
import { parseDateBrOrIso } from '../utils/date-utils';
import { LegalVacationValidator } from '../utils/legal-vacation-validator';
import { generateSecureToken } from '../../server/services/notification-service.js';
import { dbStore } from '../../server/db/store.js';
import {
  SCHEDULE_SERVIDOR_A,
  SERVIDOR_A_HAPPY_PATH,
  seedLegalFrontierData,
} from '../../server/db/seeds/legal-frontier-seed.js';
import { EphemeralServerContext, startEphemeralTestServer } from './test-server-helper';

describe('SGEF — Segurança, Controle de Acesso, Feriados Móveis e Integridade', () => {
  let serverCtx: EphemeralServerContext;

  beforeAll(async () => {
    serverCtx = await startEphemeralTestServer();
  });

  afterAll(async () => {
    await serverCtx.close();
  });

  beforeEach(() => {
    seedLegalFrontierData(dbStore);
  });

  describe('Blindagem de API, Autenticação, Setup Único e Isolamento Escolar', () => {
    it('deve exigir token Bearer em rotas protegidas (401 sem autenticação)', async () => {
      const routes = [
        '/api/escolas',
        '/api/dipe/dashboard/overview',
        '/api/admin/taxadores',
        '/api/servidores',
      ];

      for (const route of routes) {
        const res = await fetch(`${serverCtx.baseUrl}${route}`);
        expect(res.status).toBe(401);
        const body = (await res.json()) as { success?: boolean };
        expect(body.success).toBe(false);
      }
    });

    it('deve bloquear troca cruzada de escola, promoção a Homologado por escola e reset-seed sem perfil Admin TI (403)', async () => {
      const loginRes = await fetch(`${serverCtx.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'escola.97012@educacao.mg.gov.br',
          password: serverCtx.testPassword,
          schoolId: 'esc-97012',
        }),
      });
      expect(loginRes.status).toBe(200);
      const loginBody = (await loginRes.json()) as { token?: string };
      const schoolToken = loginBody.token!;
      expect(schoolToken).toBeTruthy();

      const crossSchoolStaff = await fetch(`${serverCtx.baseUrl}/api/servidores?schoolId=esc-96920`, {
        headers: { Authorization: `Bearer ${schoolToken}` },
      });
      expect(crossSchoolStaff.status).toBe(403);

      const dipeDash = await fetch(`${serverCtx.baseUrl}/api/dipe/dashboard/overview`, {
        headers: { Authorization: `Bearer ${schoolToken}` },
      });
      expect(dipeDash.status).toBe(403);

      const resetAttempt = await fetch(`${serverCtx.baseUrl}/api/staging/reset-seed`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${schoolToken}` },
      });
      expect(resetAttempt.status).toBe(403);

      const staffRes = await fetch(`${serverCtx.baseUrl}/api/servidores?schoolId=esc-97012`, {
        headers: { Authorization: `Bearer ${schoolToken}` },
      });
      const staffData = (await staffRes.json()) as { data: { id: string }[] };
      const targetStaffId = staffData.data[0]?.id;
      expect(targetStaffId).toBeTruthy();

      const createRes = await fetch(`${serverCtx.baseUrl}/api/escalas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolToken}`,
        },
        body: JSON.stringify({
          schedule: {
            id: `sch-sec-${Date.now()}`,
            staffId: targetStaffId,
            schoolId: 'esc-97012',
            exerciseYear: 2027,
            fractionType: 'integral_25',
            status: 'Homologado',
          },
          periods: [
            {
              order: 1,
              days: 25,
              startDate: '2027-07-05',
              endDate: '2027-08-06',
              returnDate: '2027-08-09',
            },
          ],
        }),
      });
      expect(createRes.status).toBe(201);
      const createdBody = (await createRes.json()) as { data: { schedule: { status: string } } };
      expect(createdBody.data.schedule.status).toBe('Aguardando Homologação');
    });

    it('deve bloquear nova tentativa de setup inicial após ambiente configurado (403)', async () => {
      const setupAttempt = await fetch(`${serverCtx.baseUrl}/api/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: 'NovaSenhaSetup99!',
          adminEmail: 'invasor@educacao.mg.gov.br',
        }),
      });
      expect(setupAttempt.status).toBe(403);
      const body = (await setupAttempt.json()) as { success?: boolean };
      expect(body.success).toBe(false);
    });

    it('deve exigir token criptografado de uso único em /api/vacations/validate e escapar XSS em resposta HTML', async () => {
      // Bypass sem token deve falhar com 400
      const noTokenRes = await fetch(`${serverCtx.baseUrl}/api/vacations/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scheduleId: SCHEDULE_SERVIDOR_A.id,
          decision: 'REJEITADO',
          justificativa: 'Tentativa sem token',
        }),
      });
      expect(noTokenRes.status).toBe(400);

      // Token adulterado deve falhar com 401
      const tamperedRes = await fetch(`${serverCtx.baseUrl}/api/vacations/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: '00112233445566778899aabb:00112233445566778899aabbccddeeff:abcdef',
          decision: 'APROVADO',
        }),
      });
      expect(tamperedRes.status).toBe(401);

      // Payload contendo tentativa de HTML/XSS no MASP deve ser escapado no GET HTML
      const xssToken = generateSecureToken({
        scheduleId: SCHEDULE_SERVIDOR_A.id,
        masp: SERVIDOR_A_HAPPY_PATH.masp,
        expiresAt: Date.now() + 3600_000,
      });

      const htmlRes = await fetch(
        `${serverCtx.baseUrl}/api/vacations/validate?token=${encodeURIComponent(xssToken)}`
      );
      expect(htmlRes.status).toBe(200);
      const htmlText = await htmlRes.text();
      expect(htmlText).toContain(SERVIDOR_A_HAPPY_PATH.masp);
      expect(htmlText).not.toContain('innerHTML');

      // Token com payload malicioso escapado diretamente na página HTML
      const craftedToken = generateSecureToken({
        scheduleId: SCHEDULE_SERVIDOR_A.id,
        masp: '<img src=x onerror=alert(1)>',
        expiresAt: Date.now() + 3600_000,
      });
      const craftedHtmlRes = await fetch(
        `${serverCtx.baseUrl}/api/vacations/validate?token=${encodeURIComponent(craftedToken)}`
      );
      expect(craftedHtmlRes.status).toBe(200);
      const craftedHtml = await craftedHtmlRes.text();
      expect(craftedHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(craftedHtml).not.toContain('<img src=x onerror=alert(1)>');

      // Uso legítimo único do token no POST -> 200; replay do mesmo token -> 409
      const firstUse = await fetch(`${serverCtx.baseUrl}/api/vacations/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: xssToken,
          decision: 'APROVADO',
        }),
      });
      expect(firstUse.status).toBe(200);

      const replayUse = await fetch(`${serverCtx.baseUrl}/api/vacations/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: xssToken,
          decision: 'APROVADO',
        }),
      });
      expect(replayUse.status).toBe(409);
    });
  });

  describe('Feriados Móveis, Validação Estrita de Datas e Integridade de Regras', () => {
    it('deve incluir Corpus Christi e demais feriados móveis de 2027 no cálculo de dias úteis', () => {
      const moveable2027 = getMoveableBrazilianHolidays(2027);
      // Páscoa 2027 = 28/03/2027 -> Sexta Santa = 26/03/2027 -> Corpus Christi = 27/05/2027
      expect(moveable2027).toContain('2027-03-26');
      expect(moveable2027).toContain('2027-05-27');

      const result = calculateVacationPeriod('2027-05-03', 25);
      // 03/05 a 06/06 teria 25 seg-sex, porém 27/05 (Corpus Christi) não é útil -> termina em 07/06 e retorna em 08/06
      expect(result.endDate).toBe('2027-06-07');
      expect(result.returnDate).toBe('2027-06-08');
    });

    it('deve rejeitar datas calendário inexistentes (31/02/2026 e 2027-02-30) e períodos além do término do contrato', () => {
      expect(isNaN(parseDateBrOrIso('31/02/2026').getTime())).toBe(true);
      expect(isNaN(parseDateBrOrIso('2027-02-30').getTime())).toBe(true);

      const invalidDateRes = LegalVacationValidator.validateCompleteSchedule(
        {
          masp: '1.222.333-4',
          contractType: 'Efetivo',
          admissionDate: '2020-01-01',
        },
        [{ order: 1, startDate: '2027-02-30', workingDays: 25 }],
        2027
      );
      expect(invalidDateRes.isValid).toBe(false);
      expect(invalidDateRes.errorCode).toBe('INVALID_DATE_SEQUENCE');

      const exceededContractRes = LegalVacationValidator.validateCompleteSchedule(
        {
          masp: '1.999.888-7',
          contractType: 'Designado/Convocado Temporário',
          admissionDate: '2026-01-01',
          contractEndDate: '2027-11-30',
        },
        [{ order: 1, startDate: '2027-11-10', endDate: '2027-12-15', workingDays: 25 }],
        2027
      );
      expect(exceededContractRes.isValid).toBe(false);
      expect(exceededContractRes.errorCode).toBe('INVALID_DATE_SEQUENCE');
    });

    it('deve manter idempotência em interrupção EX_OFFICIO_CALL (sem texto de maternidade) e em acúmulo entre exercícios', async () => {
      const injector = Injector.create({
        providers: [
          { provide: VacationService, useClass: VacationService },
          { provide: AuthService, useClass: AuthService },
        ],
      });
      const authService = injector.get(AuthService);
      const vacationService = injector.get(VacationService);
      await authService.loginWithCredentials('sre.carangola.dipe@educacao.mg.gov.br', serverCtx.testPassword);

      const target = vacationService.currentSchoolSchedules()[0];
      expect(target).toBeDefined();

      const firstInterrupt = vacationService.applyLegalInterruption(target.id, {
        interruptionDate: target.periods[0].startDate,
        reason: 'EX_OFFICIO_CALL',
        justification: 'Necessidade imperiosa do serviço escolar.',
      });
      expect(firstInterrupt.success).toBe(true);
      expect(firstInterrupt.message.toLowerCase()).not.toContain('maternidade');
      expect(firstInterrupt.residualSchedule?.observation?.toLowerCase()).not.toContain('maternidade');

      const duplicateInterrupt = vacationService.applyLegalInterruption(target.id, {
        interruptionDate: target.periods[0].startDate,
        reason: 'EX_OFFICIO_CALL',
      });
      expect(duplicateInterrupt.success).toBe(false);

      const firstCarryover = vacationService.applyYearCarryover(target.id, {
        targetYear: target.exerciseYear + 1,
        reason: 'HEALTH_LEAVE',
        licenseEndDate: `${target.exerciseYear}-12-20`,
      });
      expect(firstCarryover.success).toBe(true);

      const duplicateCarryover = vacationService.applyYearCarryover(target.id, {
        targetYear: target.exerciseYear + 1,
        reason: 'HEALTH_LEAVE',
        licenseEndDate: `${target.exerciseYear}-12-20`,
      });
      expect(duplicateCarryover.success).toBe(false);
    });

    it('deve omitir MASP na URL Web do Google Calendar e aplicar dobra de 75 bytes conforme RFC 5545 no .ics', () => {
      const calendar = new GoogleCalendar();
      const staff = {
        id: 'stf-cal-1',
        masp: '1.034.567-8',
        name: 'MARIA DAS GRAÇAS FONSECA SILVA COM NOME MUITO EXTENSO PARA TESTE DE DOBRA RFC 5545 NO ARQUIVO ICS',
        adm: '01',
        email: 'maria.fonseca@educacao.mg.gov.br',
        role: 'Assistente Técnico de Educação Básica',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo' as const,
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2015-02-02',
        contractType: 'Efetivo' as const,
        exerciseYear: 2027,
      };
      const school = {
        id: 'esc-97012',
        code: '97012',
        name: 'EE Emília Esteves Marques',
        municipality: 'Carangola',
        sre: 'SRE Carangola',
        director: 'Vânia Maria Faria',
        email: 'escola.97012@educacao.mg.gov.br',
      };
      const period = {
        id: 'prd-cal-1',
        order: 1 as const,
        days: 25,
        startDate: '2027-01-04',
        endDate: '2027-02-05',
        returnDate: '2027-02-08',
        status: 'Programado' as const,
      };

      const url = calendar.getCalendarEventUrl(staff, period, school, 'Aguardando Homologação');
      expect(url).not.toContain(staff.masp);
      expect(url).toContain('Aguardando+Homologa');

      const schedule = {
        id: 'sch-cal-1',
        staffId: staff.id,
        schoolId: school.id,
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'integral_25' as const,
        totalDays: 25,
        periods: [period],
        status: 'Homologado' as const,
        createdAt: '2026-10-15T09:00:00Z',
      };

      const ics = calendar.generateIcs([schedule], new Map([[staff.id, staff]]), school);
      const unfoldedLines = ics.split('\r\n');
      const encoder = new TextEncoder();
      for (const line of unfoldedLines) {
        expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
      }
      expect(ics).toContain('\r\n ');
    });
  });
});

import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { dbStore } from '../../server/db/store';
import { seedLegalFrontierData } from '../../server/db/seeds/legal-frontier-seed';
import { VacationService } from '../services/vacation';

describe('SGEF — Módulo de Interrupção, Reprogramação e Acúmulo Excepcional de Férias', () => {
  beforeEach(() => {
    seedLegalFrontierData(dbStore);
  });

  describe('1. Interrupção Excepcional por Licença-Maternidade (Parto Prematuro)', () => {
    it('deve suspender o gozo imediatamente na data do parto, iniciar licença de 180 dias e reprogramar saldo residual', () => {
      // Cria agendamento homologado de férias para servidora no mês de julho/2027 (15 dias úteis)
      const staffList = dbStore.getStaffBySchool('esc-97012');
      const staff = staffList[0];
      const scheduleId = `sch-maternidade-${Date.now()}`;

      // 15 dias úteis a partir de 05/07/2027 (segunda-feira) -> Término em 23/07/2027, Retorno 26/07/2027
      dbStore.addSchedule({
        id: scheduleId,
        staffId: staff.id,
        schoolId: 'esc-97012',
        adm: 1,
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'integral_25',
        totalDays: 15,
        status: 'Homologado',
        observation: 'Férias homologadas 1ª fração',
      }, [
        {
          id: `prd-maternidade-${Date.now()}`,
          scheduleId,
          periodNumber: 1,
          startDate: '2027-07-05',
          endDate: '2027-07-23',
          returnDate: '2027-07-26',
          days: 15,
          isSyncedGoogleCalendar: false,
          status: 'Em Gozo',
        }
      ]);

      // Parto prematuro ocorre no dia 14/07/2027 (quarta-feira, 8º dia corrido)
      // Dias úteis consumidos antes de 14/07 (05/07 a 13/07):
      // Sem feriados nacionais: 05, 06, 07, 08, 09 (5 dias úteis) + 12, 13 (2 dias úteis) = 7 dias úteis
      // Saldo remanescente a reprogramar: 15 - 7 = 8 dias úteis
      const res = dbStore.interruptVacation(scheduleId, {
        interruptionDate: '2027-07-14',
        reason: 'PREMATURE_BIRTH',
        maternityDays: 180,
      });

      expect(res.success).toBe(true);
      expect(res.consumedDays).toBe(7);
      expect(res.remainingDays).toBe(8);
      expect(res.schedule?.status).toBe('Interrompido por Licença');
      expect(res.period?.status).toBe('Interrompido');
      expect(res.period?.interruptionDate).toBe('2027-07-14');
      expect(res.period?.interruptedDaysConsumed).toBe(7);
      expect(res.period?.interruptedDaysRemaining).toBe(8);

      // Valida projeção da licença maternidade de 180 dias:
      // Início: 14/07/2027 -> Término: 14/07/2027 + 179 dias = 09/01/2028 (domingo)
      expect(res.maternityStartDate).toBe('2027-07-14');
      expect(res.maternityEndDate).toBeDefined();

      // Saldo residual criado
      expect(res.residualSchedule).toBeDefined();
      expect(res.residualSchedule?.totalDays).toBe(8);
      expect(res.residualSchedule?.status).toBe('Homologado');
      expect(res.residualSchedule?.observation).toContain('PARTO PREMATURO');
      expect(res.residualSchedule?.observation).toContain('8 dias úteis');

      // Verifica se o período residual foi adicionado no banco
      const residualPeriods = dbStore.getPeriodsByScheduleId(res.residualSchedule!.id);
      expect(residualPeriods.length).toBe(1);
      expect(residualPeriods[0].days).toBe(8);
    });
  });

  describe('2. Vedação Expressa de Interrupção por Licença Saúde em Curso', () => {
    it('deve indeferir interrupção por adoecimento durante as férias conforme OS SEPLAG/SCAP nº 10/2014', () => {
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      const target = schedules[0];
      target.status = 'Em Gozo';

      const periods = dbStore.getPeriodsByScheduleId(target.id);
      const activePeriod = periods[0];

      // Servidor adoece no 3º dia de férias e pede interrupção por LTS
      const res = dbStore.interruptVacation(target.id, {
        interruptionDate: activePeriod.startDate,
        reason: 'HEALTH_LEAVE',
      });

      expect(res.success).toBe(false);
      expect(res.blockedByLaw).toBe(true);
      expect(res.legalArticle).toContain('Orientação de Serviço SEPLAG/SCAP nº 10/2014');
      expect(res.message).toContain('VEDAÇÃO LEGAL EXPRESSA');
      expect(res.message).toContain('NÃO suspende nem interrompe a fruição');
      expect(res.message).toContain(activePeriod.returnDate);

      // Status do agendamento NÃO deve ser alterado para interrompido
      expect(target.status).not.toBe('Interrompido por Licença');
      expect(target.observation).toContain('[AVISO LEGAL LTS]');
    });
  });

  describe('3. Acúmulo Excepcional por Licença Contínua que Transpõe o Ano Civil (Virada de Ano)', () => {
    it('deve liberar transporte de saldo remanescente para o ano seguinte quando licença ultrapassa 31/12', () => {
      const staffList = dbStore.getStaffBySchool('esc-97012');
      const staff = staffList[0];
      const schedule2026Id = `sch-2026-licenca-${Date.now()}`;

      // Escala de 2026 com 15 dias úteis não gozados devido a licença de saúde prolongada
      dbStore.addSchedule({
        id: schedule2026Id,
        staffId: staff.id,
        schoolId: 'esc-97012',
        adm: 1,
        acquisitionPeriod: '2025/2026',
        exerciseYear: 2026,
        fractionType: 'integral_25',
        totalDays: 15,
        status: 'Homologado',
        observation: 'Escala 2026 suspensa por afastamento médico contínuo',
      }, [
        {
          id: `prd-2026-${Date.now()}`,
          scheduleId: schedule2026Id,
          periodNumber: 1,
          startDate: '2026-12-01',
          endDate: '2026-12-21',
          returnDate: '2026-12-22',
          days: 15,
          isSyncedGoogleCalendar: false,
          status: 'Programado',
        }
      ]);

      // Licença médica iniciada em nov/2026 que se estende até 15/02/2027 (transpõe 31/12)
      const res = dbStore.carryoverVacationAcrossYears(schedule2026Id, {
        targetYear: 2027,
        reason: 'HEALTH_LEAVE',
        licenseEndDate: '2027-02-15',
        preferredStartDate: '2027-02-16',
      });

      expect(res.success).toBe(true);
      expect(res.carriedWorkingDays).toBe(15);
      expect(res.carryoverSchedule).toBeDefined();
      expect(res.carryoverSchedule?.isExceptionalCarryover).toBe(true);
      expect(res.carryoverSchedule?.originalYear).toBe(2026);
      expect(res.carryoverSchedule?.exerciseYear).toBe(2027);
      expect(res.carryoverSchedule?.previousYearBalanceWorkingDays).toBe(15);
      expect(res.carryoverSchedule?.observation).toContain('ACÚMULO EXCEPCIONAL - ART. 154 LEI 869/1952');
      expect(res.carryoverSchedule?.observation).toContain('REGRA DE NÃO-INTERFERÊNCIA');
    });

    it('deve rejeitar acúmulo se o ano destino não for estritamente posterior ao ano de origem', () => {
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      const target = schedules[0];

      const res = dbStore.carryoverVacationAcrossYears(target.id, {
        targetYear: 2027, // Mesmo ano da escala
        reason: 'HEALTH_LEAVE',
        licenseEndDate: '2027-11-30',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('estritamente posterior');
    });
  });

  describe('4. Regra de Não-Interferência de Saldo (SEE/MG)', () => {
    it('o saldo acumulado do ano anterior NÃO deve abater nem colidir com os 25 dias úteis do ano corrente', () => {
      const staffList = dbStore.getStaffBySchool('esc-97012');
      const staff = staffList[0];

      // 1. Simula acúmulo de 10 dias úteis de 2026 para 2027
      const carryoverScheduleId = `sch-carryover-${Date.now()}`;
      dbStore.addSchedule({
        id: carryoverScheduleId,
        staffId: staff.id,
        schoolId: 'esc-97012',
        adm: 1,
        acquisitionPeriod: '2025/2026',
        exerciseYear: 2027,
        fractionType: 'integral_25',
        totalDays: 10,
        status: 'Homologado',
        isExceptionalCarryover: true,
        carryoverReason: 'HEALTH_LEAVE',
        originalYear: 2026,
        previousYearBalanceWorkingDays: 10,
        observation: 'Acúmulo excepcional isolado',
      });

      // 2. Consulta auditoria de dias disponíveis em 2027
      const audit = dbStore.getStaffAvailableWorkingDays(staff.id, 2027);

      // O servidor tem direito regulamentar a 25 dias em 2027
      expect(audit.regularEntitlement).toBe(25);
      // Os 10 dias de acúmulo ficam em bucket isolado
      expect(audit.exceptionalCarryoverDays).toBe(10);
      // A soma total disponível inclui a cota regular de 25 dias intacta
      expect(audit.totalAvailableToSchedule).toBe(audit.regularRemainingDays + 10);
      expect(audit.carryoverSchedules.length).toBe(1);
    });
  });

  describe('5. Validação Reativa no Frontend com Angular 21 Signals (VacationService)', () => {
    it('deve atualizar reativamente os signals exceptionalCarryovers e interruptedSchedules', () => {
      const service = new VacationService();

      const staff = service.currentSchoolStaff()[0];
      expect(staff).toBeDefined();

      // Cria uma escala ativa na memória do serviço
      const activeSch = service.saveSchedule({
        staffId: staff.id,
        schoolId: 'esc-97012',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'fracionado_15_10',
        status: 'Homologado',
        periods: [
          {
            order: 1,
            days: 15,
            startDate: '2027-08-02',
            endDate: '2027-08-20',
            returnDate: '2027-08-23',
            status: 'Programado',
          },
          {
            order: 2,
            days: 10,
            startDate: '2027-11-03',
            endDate: '2027-11-17',
            returnDate: '2027-11-18',
            status: 'Programado',
          },
        ],
      });

      // 1. Testa bloqueio legal de LTS no frontend
      const blockRes = service.applyLegalInterruption(activeSch.id, {
        interruptionDate: '2027-08-05',
        reason: 'HEALTH_LEAVE',
      });
      expect(blockRes.blockedByLaw).toBe(true);
      expect(blockRes.legalArticle).toContain('SEPLAG/SCAP nº 10/2014');

      // 2. Testa interrupção por parto prematuro
      const interruptRes = service.applyLegalInterruption(activeSch.id, {
        interruptionDate: '2027-08-09',
        reason: 'PREMATURE_BIRTH',
        maternityDays: 180,
      });

      expect(interruptRes.success).toBe(true);
      expect(interruptRes.residualSchedule).toBeDefined();

      // Verifica se o signal reativo interruptedSchedules capturou a interrupção
      const interrupted = service.interruptedSchedules();
      expect(interrupted.some((s) => s.id === activeSch.id)).toBe(true);

      // 3. Testa transporte excepcional de ano
      const carryRes = service.applyYearCarryover(activeSch.id, {
        targetYear: 2028,
        reason: 'MATERNITY_LEAVE',
        licenseEndDate: '2028-02-05',
      });

      expect(carryRes.success).toBe(true);
      expect(carryRes.carryoverSchedule?.isExceptionalCarryover).toBe(true);

      // Verifica auditoria de saldo regulamentar e regra de não-interferência no serviço
      const audit = service.getStaffWorkingDaysAudit(staff.id, 2028);
      expect(audit.regularEntitlement).toBe(25);
      expect(audit.exceptionalCarryoverDays).toBeGreaterThan(0);
    });
  });
});

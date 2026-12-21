import { Injectable, computed, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  AppNotification,
  School,
  StaffMember,
  TOTAL_WORKING_DAYS,
  VacationConflict,
  VacationFractionType,
  VacationHistoryEntry,
  VacationPeriod,
  VacationSchedule,
  VacationScheduleStatus,
} from '../models/vacation.model';
import { calculateVacationPeriod, getHolidaysForYear } from '../utils/vacation-calculator';
import { LegalVacationValidator } from '../utils/legal-vacation-validator';
import { getLocalTodayIso } from '../utils/date-utils';
import { OFFICIAL_SCHOOLS_SEED } from '../data/schools-seed';
import { AuthService } from './auth';

const STORAGE_KEY_STAFF = 'sgef_crg_staff_v4';
const STORAGE_KEY_SCHEDULES = 'sgef_crg_schedules_v4';
const STORAGE_KEY_NOTIFS = 'sgef_crg_notifs_v4';

@Injectable({
  providedIn: 'root',
})
export class VacationService {
  private http?: HttpClient;
  // Available schools in SRE Carangola circunscrição (30 escolas estaduais oficiais da SEE-MG)
  private readonly schoolsList = signal<School[]>(OFFICIAL_SCHOOLS_SEED);

  // Active selected school and exercise year (2027 as in official model, toggleable to 2026)
  readonly selectedSchoolId = signal<string>('esc-97012');
  readonly selectedExerciseYear = signal<number>(2027);

  // Staff members signal
  readonly staffMembers = signal<StaffMember[]>([]);

  // Schedules signal
  readonly schedules = signal<VacationSchedule[]>([]);

  // Notifications signal
  readonly notifications = signal<AppNotification[]>([]);

  // Tabela de feriados injetável (Memorando-Circular nº 20/2023/SEE/ALNP e feriados nacionais/estaduais)
  readonly holidaysTable = signal<string[]>([
    '01-01', // Confraternização Universal
    '04-21', // Tiradentes
    '05-01', // Dia do Trabalho
    '09-07', // Independência do Brasil
    '10-12', // Nossa Senhora Aparecida
    '11-02', // Finados
    '11-15', // Proclamação da República
    '11-20', // Consciência Negra
    '12-25', // Natal
  ]);

  // Toast message state for quick user feedback
  readonly activeToast = signal<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);
  private loadRequestSeq = 0;

  constructor() {
    try {
      this.http = inject(HttpClient);
    } catch {
      // Fallback outside injection context
    }
    this.initData();
  }

  // Computed signals
  readonly currentSchool = computed(() => {
    const list = this.schoolsList();
    const id = this.selectedSchoolId();
    return list.find((s) => s.id === id) || list[0];
  });

  readonly allSchools = computed(() => {
    const list = [...this.schoolsList()];
    return list.sort((a, b) => {
      const munCompare = a.municipality.localeCompare(b.municipality, 'pt-BR', { sensitivity: 'base' });
      if (munCompare !== 0) return munCompare;
      return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
    });
  });

  readonly currentSchoolStaff = computed(() => {
    const schoolId = this.selectedSchoolId();
    const year = this.selectedExerciseYear();
    return this.staffMembers().filter(
      (s) => s.schoolId === schoolId && (s.exerciseYear ?? 2027) === year
    );
  });

  readonly currentSchoolSchedules = computed(() => {
    const schoolId = this.selectedSchoolId();
    const year = this.selectedExerciseYear();
    return this.schedules().filter((sch) => sch.schoolId === schoolId && sch.exerciseYear === year);
  });

  readonly staffMap = computed(() => {
    const map = new Map<string, StaffMember>();
    for (const s of this.staffMembers()) {
      map.set(s.id, s);
    }
    return map;
  });

  // Conflicts computed across active schedules for the current school
  readonly detectedConflicts = computed<VacationConflict[]>(() => {
    const schs = this.currentSchoolSchedules().filter(
      (s) => s.status !== 'Cancelado' && s.status !== 'Rascunho'
    );
    const staffM = this.staffMap();
    const conflicts: VacationConflict[] = [];

    // Check pairs for overlapping dates within same department or critical role
    for (let i = 0; i < schs.length; i++) {
      for (let j = i + 1; j < schs.length; j++) {
        const schA = schs[i];
        const schB = schs[j];
        if (schA.staffId === schB.staffId) continue;

        const staffA = staffM.get(schA.staffId);
        const staffB = staffM.get(schB.staffId);
        if (!staffA || !staffB) continue;

        const sameDept = staffA.department === staffB.department;
        const bothAdminOrGestao =
          (staffA.roleCategory === 'Administrativo' && staffB.roleCategory === 'Administrativo') ||
          (staffA.roleCategory === 'Gestão' && staffB.roleCategory === 'Gestão');

        if (!sameDept && !bothAdminOrGestao) continue;

        for (const pA of schA.periods) {
          for (const pB of schB.periods) {
            if (this.datesOverlap(pA.startDate, pA.endDate, pB.startDate, pB.endDate)) {
              const startOverlap = pA.startDate > pB.startDate ? pA.startDate : pB.startDate;
              const endOverlap = pA.endDate < pB.endDate ? pA.endDate : pB.endDate;

              conflicts.push({
                id: `cnf-${schA.id}-${schB.id}-${pA.id}-${pB.id}`,
                staffA,
                staffB,
                department: staffA.department,
                overlapStart: startOverlap,
                overlapEnd: endOverlap,
                schoolId: schA.schoolId,
                description: `Sobreposição de férias no setor "${staffA.department}": ${staffA.name} e ${staffB.name} estão agendados simultaneamente entre ${this.formatDisplayDate(startOverlap)} e ${this.formatDisplayDate(endOverlap)}.`,
              });
            }
          }
        }
      }
    }
    return conflicts;
  });

  // Stats computed
  readonly dashboardStats = computed(() => {
    const schs = this.currentSchoolSchedules();
    const staff = this.currentSchoolStaff();
    const today = getLocalTodayIso();
    const conflicts = this.detectedConflicts();

    let inVacationToday = 0;
    let next30Days = 0;
    let pendingApproval = 0;
    let homologated = 0;

    const in30DaysDate = new Date();
    in30DaysDate.setDate(in30DaysDate.getDate() + 30);
    const in30DaysStr = this.dateToIsoString(in30DaysDate);

    for (const sch of schs) {
      if (sch.status === 'Aguardando Homologação' || sch.status === 'Rascunho') {
        pendingApproval++;
      } else if (sch.status === 'Homologado' || sch.status === 'Em Gozo' || sch.status === 'Concluído') {
        homologated++;
      }

      if (sch.status === 'Cancelado') continue;
      for (const p of sch.periods) {
        if (today >= p.startDate && today <= p.endDate) {
          inVacationToday++;
        }
        if (p.startDate > today && p.startDate <= in30DaysStr) {
          next30Days++;
        }
      }
    }

    return {
      totalStaff: staff.length,
      scheduledStaff: schs.length,
      unassignedStaff: Math.max(0, staff.length - schs.length),
      inVacationToday,
      next30Days,
      pendingApproval,
      homologated,
      conflictsCount: conflicts.length,
    };
  });

  readonly currentSchoolDraftCount = computed(() => {
    return this.currentSchoolSchedules().filter(
      (s) => s.status === 'Rascunho' || s.status === 'Cancelado'
    ).length;
  });

  readonly currentSchoolCarenciaAlertsCount = computed(() => {
    const schs = this.currentSchoolSchedules();
    const staffMap = this.staffMap();
    let alerts = 0;

    for (const sch of schs) {
      if (sch.status === 'Cancelado') continue;
      const staff = staffMap.get(sch.staffId);
      if (!staff || sch.periods.length === 0) continue;
      const firstPeriod = sch.periods[0];
      if (!firstPeriod.startDate) continue;

      const grace = LegalVacationValidator.validateGracePeriod(
        {
          masp: staff.masp,
          contractType: staff.contractType,
          admissionDate: staff.contractStartDate || staff.admissionDate,
          lastDischargeDate: staff.lastDischargeDate,
          isProrogation: staff.isProrogation,
        },
        firstPeriod.startDate
      );

      if (!grace.isValid) {
        alerts++;
      }
    }
    return alerts;
  });

  readonly unreadNotificationsCount = computed(() => {
    return this.notifications().filter((n) => !n.read).length;
  });

  // Módulo de Acúmulo e Interrupção Excepcional (Signals Reativos)
  readonly exceptionalCarryovers = computed(() => {
    return this.currentSchoolSchedules().filter((s) => s.isExceptionalCarryover === true);
  });

  readonly interruptedSchedules = computed(() => {
    return this.currentSchoolSchedules().filter((s) => s.status === 'Interrompido por Licença');
  });

  /**
   * MÓDULO DE INTERRUPÇÃO EXCEPCIONAL DE FÉRIAS REGULAMENTARES (SEE/MG)
   * Fundamentação: Orientação de Serviço SEPLAG/SCAP nº 10/2014 & Mem.-Circ. nº 20/2023/SEE/ALNP.
   */
  applyLegalInterruption(
    scheduleId: string,
    options: {
      interruptionDate: string;
      reason: 'PREMATURE_BIRTH' | 'HEALTH_LEAVE' | 'EX_OFFICIO_CALL';
      maternityDays?: number;
      justification?: string;
      periodNumber?: number;
    }
  ): {
    success: boolean;
    message: string;
    blockedByLaw?: boolean;
    legalArticle?: string;
    schedule?: VacationSchedule;
    period?: VacationPeriod;
    residualSchedule?: VacationSchedule;
    consumedDays?: number;
    remainingDays?: number;
  } {
    const sch = this.schedules().find((s) => s.id === scheduleId);
    if (!sch) {
      return { success: false, message: 'Agendamento não localizado.' };
    }

    if (sch.periods.length === 0) {
      return { success: false, message: 'Nenhuma fração de férias cadastrada para o agendamento.' };
    }

    const interruptionCheck = new Date(options.interruptionDate + 'T00:00:00');
    if (isNaN(interruptionCheck.getTime())) {
      return { success: false, message: 'Data de interrupção inválida.' };
    }

    let targetPeriod = options.periodNumber
      ? sch.periods.find((p) => p.order === options.periodNumber)
      : sch.periods.find((p) => options.interruptionDate >= p.startDate && options.interruptionDate <= p.endDate);

    if (!targetPeriod) {
      targetPeriod = sch.periods[0];
    }

    // REGRA 1: VEDAÇÃO DE INTERRUPÇÃO POR ADOECIMENTO EM CURSO (OS SEPLAG/SCAP 10/2014)
    if (options.reason === 'HEALTH_LEAVE') {
      const legalMsg =
        `VEDAÇÃO LEGAL EXPRESSA (OS SEPLAG/SCAP nº 10/2014, Item 3.1 & Mem.-Circ. nº 20/2023/SEE/ALNP): ` +
        `O adoecimento do servidor durante o gozo de férias regulamentares NÃO suspende nem interrompe a fruição em curso. ` +
        `A licença médica somente produzirá efeitos a partir do primeiro dia útil subsequente ao término da fração (retorno: ${targetPeriod.returnDate}).`;

      this.showToast('Tentativa de interrupção por LTS indeferida: vedação expressa pela OS SEPLAG/SCAP 10/2014.', 'error');

      return {
        success: false,
        blockedByLaw: true,
        legalArticle: 'Orientação de Serviço SEPLAG/SCAP nº 10/2014 (Item 3.1) e Memorando-Circular nº 20/2023/SEE/ALNP',
        message: legalMsg,
        schedule: sch,
        period: targetPeriod,
      };
    }

    // Proteção de idempotência para interrupção já deferida
    if (sch.status === 'Interrompido por Licença' || Boolean(sch.residualScheduleId)) {
      return {
        success: false,
        message: 'Esta escala já possui interrupção registrada e saldo residual emitido.',
      };
    }

    // REGRA 2: PARTO PREMATURO OU CONVOCAÇÃO EX-OFFICIO
    if (options.reason === 'PREMATURE_BIRTH' || options.reason === 'EX_OFFICIO_CALL') {
      const isPremature = options.reason === 'PREMATURE_BIRTH';
      const interruptionIso = options.interruptionDate;

      if (interruptionIso < targetPeriod.startDate || interruptionIso > targetPeriod.endDate) {
        return {
          success: false,
          message: 'A data de interrupção deve estar compreendida dentro do período de férias em gozo.',
        };
      }

      // Cálculo de dias úteis consumidos antes da interrupção
      let consumedDays = 0;
      if (interruptionIso > targetPeriod.startDate) {
        const cur = new Date(targetPeriod.startDate + 'T00:00:00');
        const limit = new Date(interruptionIso + 'T00:00:00');
        while (cur < limit) {
          const day = cur.getDay();
          const curHolidays = getHolidaysForYear(cur.getFullYear(), this.holidaysTable());
          const mDay = `${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          if (day !== 0 && day !== 6 && !curHolidays.includes(mDay)) {
            consumedDays++;
          }
          cur.setDate(cur.getDate() + 1);
        }
      }

      const remainingDays = Math.max(0, targetPeriod.days - consumedDays);
      if (remainingDays === 0) {
        return { success: false, message: 'Fração já integralmente consumida antes da interrupção.' };
      }

      const nextWork = new Date(interruptionIso + 'T00:00:00');
      if (isPremature) {
        // Projeta fim da licença-maternidade (180 dias) somente para Parto Prematuro
        const mDays = options.maternityDays || 180;
        nextWork.setDate(nextWork.getDate() + mDays);
      } else {
        // Convocação Ex-Officio: reprogramação no primeiro dia útil subsequente à data indicada
        nextWork.setDate(nextWork.getDate() + 1);
      }

      while (
        nextWork.getDay() === 0 ||
        nextWork.getDay() === 6 ||
        getHolidaysForYear(nextWork.getFullYear(), this.holidaysTable()).includes(
          `${String(nextWork.getMonth() + 1).padStart(2, '0')}-${String(nextWork.getDate()).padStart(2, '0')}`
        )
      ) {
        nextWork.setDate(nextWork.getDate() + 1);
      }

      const resStartIso = this.dateToIsoString(nextWork);
      const calcRes = calculateVacationPeriod(resStartIso, remainingDays, this.holidaysTable());

      const updatedPeriods = sch.periods.map((p) => {
        if (p.id === targetPeriod!.id) {
          return {
            ...p,
            status: 'Interrompido' as const,
            interruptionDate: interruptionIso,
            interruptedDaysConsumed: consumedDays,
            interruptedDaysRemaining: remainingDays,
          };
        }
        return p;
      });

      const residualId = `sch-res-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const operatorEmail = this.getCurrentOperatorEmail();
      const residualSummary = `1º: ${this.formatDisplayDate(resStartIso)} a ${this.formatDisplayDate(calcRes.endDate)} (${remainingDays}d)`;
      const residualSchedule: VacationSchedule = {
        id: residualId,
        staffId: sch.staffId,
        schoolId: sch.schoolId,
        adm: sch.adm,
        acquisitionPeriod: sch.acquisitionPeriod,
        exerciseYear: sch.exerciseYear,
        fractionType: 'personalizado',
        totalDays: remainingDays,
        status: 'Homologado',
        isExtemporaneous: true,
        periods: [
          {
            id: `prd-res-${Date.now()}`,
            order: 1,
            days: remainingDays,
            startDate: resStartIso,
            endDate: calcRes.endDate,
            returnDate: calcRes.returnDate,
            status: 'Programado',
          },
        ],
        observation: isPremature
          ? `[RESÍDUO DE FÉRIAS - PARTO PREMATURO] Interrupção em ${interruptionIso} da escala ${sch.id}. Saldo remanescente de ${remainingDays} dias úteis reprogramado após ${options.maternityDays || 180} dias de licença-maternidade (${resStartIso} a ${calcRes.endDate}).`
          : `[RESÍDUO DE FÉRIAS - CONVOCAÇÃO EX-OFFICIO] Interrupção em ${interruptionIso} da escala ${sch.id}. Saldo remanescente de ${remainingDays} dias úteis reprogramado (${resStartIso} a ${calcRes.endDate}).`,
        createdAt: nowIso,
        changeLog: [
          {
            id: `log-res-${Date.now()}`,
            action: 'CRIACAO',
            timestamp: nowIso,
            operatorEmail,
            newSchedule: residualSummary,
            justification: options.justification || (isPremature ? 'Saldo residual automático por interrupção (Parto Prematuro).' : 'Saldo residual automático por Convocação Ex-Officio.'),
          },
        ],
      };

      const interruptionLog: VacationHistoryEntry = {
        id: `log-int-${Date.now()}`,
        action: 'EXCECAO_LICENCA',
        timestamp: nowIso,
        operatorEmail,
        previousSchedule: this.formatPeriodsSummary(sch.periods),
        newSchedule: `${residualSummary} [Saldo Residual ${residualId}]`,
        justification: options.justification || (isPremature ? `Interrupção por Parto Prematuro em ${this.formatDisplayDate(interruptionIso)}.` : `Convocação Ex-Officio em ${this.formatDisplayDate(interruptionIso)}.`),
      };

      const updatedSchedule: VacationSchedule = {
        ...sch,
        status: 'Interrompido por Licença',
        interruptionDate: interruptionIso,
        interruptionReason: options.reason,
        interruptedDaysConsumed: consumedDays,
        interruptedDaysRemaining: remainingDays,
        residualScheduleId: residualId,
        periods: updatedPeriods,
        previousPeriodsSnapshot: [...sch.periods],
        adjustmentJustification: interruptionLog.justification,
        changeLog: [...(sch.changeLog || []), interruptionLog],
        observation: sch.observation
          ? `${sch.observation} | Interrompido por ${isPremature ? 'Parto Prematuro' : 'Convocação Ex-Officio'} em ${interruptionIso}. Saldo de ${remainingDays} dias reprogramado no protocolo ${residualId}.`
          : `Interrompido por ${isPremature ? 'Parto Prematuro' : 'Convocação Ex-Officio'} em ${interruptionIso}. Saldo de ${remainingDays} dias reprogramado no protocolo ${residualId}.`,
      };

      this.schedules.update((prev) => [
        residualSchedule,
        ...prev.map((s) => (s.id === sch.id ? updatedSchedule : s)),
      ]);

      this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
      this.showToast(
        isPremature
          ? `Férias interrompidas por Parto Prematuro! Saldo de ${remainingDays} dias úteis alocado no protocolo ${residualId}.`
          : `Férias interrompidas por Convocação Ex-Officio! Saldo de ${remainingDays} dias úteis alocado no protocolo ${residualId}.`,
        'success'
      );

      return {
        success: true,
        message: isPremature
          ? `Férias interrompidas com sucesso. Licença de ${options.maternityDays || 180} dias concedida e saldo de ${remainingDays} dias reprogramado para ${resStartIso}.`
          : `Férias interrompidas por Convocação Ex-Officio. Saldo de ${remainingDays} dias reprogramado para ${resStartIso}.`,
        schedule: updatedSchedule,
        period: targetPeriod,
        residualSchedule,
        consumedDays,
        remainingDays,
      };
    }

    return { success: false, message: 'Motivo de interrupção inválido.' };
  }

  /**
   * ACÚMULO EXCEPCIONAL DE FÉRIAS (VIRADA DE ANO CIVIL)
   * Fundamentação: Lei nº 869/1952, art. 154 e Memorando-Circular nº 20/2023/SEE/ALNP.
   */
  applyYearCarryover(
    scheduleId: string,
    options: {
      targetYear: number;
      reason: 'HEALTH_LEAVE' | 'MATERNITY_LEAVE';
      licenseEndDate: string;
      preferredStartDate?: string;
    }
  ): {
    success: boolean;
    message: string;
    carryoverSchedule?: VacationSchedule;
  } {
    const sch = this.schedules().find((s) => s.id === scheduleId);
    if (!sch) {
      return { success: false, message: 'Agendamento de origem não localizado.' };
    }

    if (options.targetYear <= sch.exerciseYear) {
      return { success: false, message: 'Ano de destino deve ser posterior ao ano da escala original.' };
    }

    const licenseEndParsed = new Date(options.licenseEndDate + 'T00:00:00');
    if (isNaN(licenseEndParsed.getTime())) {
      return { success: false, message: 'Data de término da licença inválida.' };
    }

    const duplicateCarryover = this.schedules().some(
      (s) =>
        s.staffId === sch.staffId &&
        s.exerciseYear === options.targetYear &&
        s.isExceptionalCarryover === true &&
        s.originalYear === sch.exerciseYear
    );
    if (duplicateCarryover || sch.observation?.includes('[ACÚMULO EXCEPCIONAL]')) {
      return {
        success: false,
        message: `O acúmulo excepcional de ${sch.exerciseYear} para ${options.targetYear} já foi processado anteriormente para este servidor.`,
      };
    }

    let daysToCarry = sch.interruptedDaysRemaining || 0;
    if (!daysToCarry || daysToCarry <= 0) {
      daysToCarry = sch.periods.filter((p) => p.status !== 'Concluído').reduce((sum, p) => sum + p.days, 0);
    }
    if (daysToCarry <= 0) {
      daysToCarry = sch.totalDays || 25;
    }

    // Calcula data no novo ano
    let startDate = options.preferredStartDate;
    if (!startDate || !startDate.startsWith(`${options.targetYear}-`)) {
      const lEnd = new Date(licenseEndParsed);
      lEnd.setDate(lEnd.getDate() + 1);
      while (
        lEnd.getDay() === 0 ||
        lEnd.getDay() === 6 ||
        getHolidaysForYear(lEnd.getFullYear(), this.holidaysTable()).includes(
          `${String(lEnd.getMonth() + 1).padStart(2, '0')}-${String(lEnd.getDate()).padStart(2, '0')}`
        )
      ) {
        lEnd.setDate(lEnd.getDate() + 1);
      }
      startDate = this.dateToIsoString(lEnd);
      if (!startDate.startsWith(`${options.targetYear}-`)) {
        startDate = `${options.targetYear}-01-04`;
      }
    }

    const calc = calculateVacationPeriod(startDate, daysToCarry, this.holidaysTable());
    const carryoverId = `sch-carryover-${Date.now()}`;

    const carryoverSchedule: VacationSchedule = {
      id: carryoverId,
      staffId: sch.staffId,
      schoolId: sch.schoolId,
      adm: sch.adm,
      acquisitionPeriod: sch.acquisitionPeriod,
      exerciseYear: options.targetYear,
      fractionType: 'personalizado',
      totalDays: daysToCarry,
      status: 'Homologado',
      isExceptionalCarryover: true,
      carryoverReason: options.reason,
      originalYear: sch.exerciseYear,
      previousYearBalanceWorkingDays: daysToCarry,
      periods: [
        {
          id: `prd-carryover-${Date.now()}`,
          order: 1,
          days: daysToCarry,
          startDate,
          endDate: calc.endDate,
          returnDate: calc.returnDate,
          status: 'Programado',
          isCarryoverPeriod: true,
        },
      ],
      observation: `[ACÚMULO EXCEPCIONAL - ART. 154 LEI 869/1952] Saldo de ${daysToCarry} dias úteis do exercício ${sch.exerciseYear} transportado para ${options.targetYear}. Não abate os 25 dias regulamentares do ano ${options.targetYear}.`,
      createdAt: new Date().toISOString(),
    };

    const updatedOldSch: VacationSchedule = {
      ...sch,
      status: 'Concluído',
      observation: sch.observation
        ? `${sch.observation} | [ACÚMULO EXCEPCIONAL] Saldo de ${daysToCarry} dias úteis transportado para ${options.targetYear} (Protocolo: ${carryoverId}).`
        : `[ACÚMULO EXCEPCIONAL] Saldo de ${daysToCarry} dias úteis transportado para ${options.targetYear} (Protocolo: ${carryoverId}).`,
    };

    this.schedules.update((prev) => [
      carryoverSchedule,
      ...prev.map((s) => (s.id === sch.id ? updatedOldSch : s)),
    ]);

    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast(
      `Acúmulo excepcional aprovado! Saldo de ${daysToCarry} dias úteis transportado para ${options.targetYear}.`,
      'success'
    );

    return {
      success: true,
      message: `Saldo de ${daysToCarry} dias úteis acumulado com sucesso no exercício ${options.targetYear}.`,
      carryoverSchedule,
    };
  }

  /**
   * Auditoria de Saldo Regulamentar e Regra de Não-Interferência (SEE/MG)
   */
  getStaffWorkingDaysAudit(
    staffId: string,
    year: number
  ): {
    regularEntitlement: number;
    regularScheduledDays: number;
    regularRemainingDays: number;
    exceptionalCarryoverDays: number;
    totalAvailableToSchedule: number;
  } {
    const schs = this.schedules().filter(
      (s) => s.staffId === staffId && s.exerciseYear === year && s.status !== 'Cancelado'
    );

    const regularSchedules = schs.filter((s) => !s.isExceptionalCarryover);
    const carryoverSchedules = schs.filter((s) => s.isExceptionalCarryover === true);

    const regularScheduledDays = regularSchedules.reduce((sum, s) => sum + s.totalDays, 0);
    const regularEntitlement = TOTAL_WORKING_DAYS;
    const regularRemainingDays = Math.max(0, regularEntitlement - regularScheduledDays);
    const exceptionalCarryoverDays = carryoverSchedules.reduce((sum, s) => sum + s.totalDays, 0);

    return {
      regularEntitlement,
      regularScheduledDays,
      regularRemainingDays,
      exceptionalCarryoverDays,
      totalAvailableToSchedule: regularRemainingDays + exceptionalCarryoverDays,
    };
  }

  // Public Actions
  setSchool(schoolId: string) {
    const session = AuthService.getActiveSession();
    if (
      session &&
      (session.role === 'ESCOLA' || session.role === 'ESCOLA_DIRECAO') &&
      session.schoolId &&
      session.schoolId !== schoolId
    ) {
      this.showToast('Acesso negado: Perfil de Escola possui isolamento de contexto estrito.', 'error');
      return;
    }
    if (
      session &&
      (session.role === 'TAXADOR' || session.role === 'DIPE_ADMIN') &&
      session.assignedSchoolIds &&
      session.assignedSchoolIds.length > 0 &&
      !session.assignedSchoolIds.includes(schoolId)
    ) {
      this.showToast('Acesso negado: unidade escolar fora do escopo autorizado.', 'error');
      return;
    }
    this.selectedSchoolId.set(schoolId);
    this.generateSystemNotifications();
    this.initData();
  }

  setExerciseYear(year: number) {
    this.selectedExerciseYear.set(year);
    this.generateSystemNotifications();
    if (typeof window !== 'undefined' && this.http && AuthService.getAuthToken()) {
      const seq = ++this.loadRequestSeq;
      this.syncSchedulesForYear(this.selectedSchoolId(), year, seq);
    }
  }

  async reloadCurrentSchoolFromServer(): Promise<void> {
    this.initData();
  }

  clearSensitiveMemory(): void {
    this.staffMembers.set([]);
    this.schedules.set([]);
    this.notifications.set([]);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY_STAFF);
        localStorage.removeItem(STORAGE_KEY_SCHEDULES);
        localStorage.removeItem(STORAGE_KEY_NOTIFS);
      } catch {
        // Ignora
      }
    }
  }

  forceSyncWithServer(): void {
    this.initData();
    this.showToast('Sincronização de dados com o servidor realizada com sucesso.', 'success');
  }

  getStaffBySchoolAndYear(schoolId: string, year: number): StaffMember[] {
    return this.staffMembers().filter(
      (s) => s.schoolId === schoolId && (s.exerciseYear ?? 2027) === year
    );
  }

  getSchedulesBySchoolAndYear(schoolId: string, year: number): VacationSchedule[] {
    return this.schedules().filter(
      (sch) => sch.schoolId === schoolId && sch.exerciseYear === year
    );
  }

  copyStaffToExerciseYear(options: {
    schoolId: string;
    originYear: number;
    targetYear: number;
    staffIds: string[];
  }): {
    copiedCount: number;
    skippedCount: number;
    targetYear: number;
    copiedStaff: StaffMember[];
  } {
    const { schoolId, originYear, targetYear, staffIds } = options;
    if (originYear >= targetYear) {
      this.showToast('O ano de destino deve ser posterior ao ano de origem.', 'error');
      return { copiedCount: 0, skippedCount: 0, targetYear, copiedStaff: [] };
    }

    const normalizeMasp = (masp: string) => masp.replace(/\D/g, '') || masp.trim().toLowerCase();
    const originStaff = this.getStaffBySchoolAndYear(schoolId, originYear).filter((s) =>
      staffIds.includes(s.id)
    );
    const existingTargetMasps = new Set(
      this.getStaffBySchoolAndYear(schoolId, targetYear).map((s) => normalizeMasp(s.masp))
    );

    const copiedStaff: StaffMember[] = [];
    let skippedCount = 0;
    const timestamp = Date.now().toString(36);

    originStaff.forEach((src, index) => {
      const normalized = normalizeMasp(src.masp);
      if (existingTargetMasps.has(normalized)) {
        skippedCount++;
        return;
      }

      existingTargetMasps.add(normalized);
      const clone: StaffMember = {
        ...src,
        id: `stf-${targetYear}-${timestamp}-${index}-${Math.random().toString(36).slice(2, 5)}`,
        exerciseYear: targetYear,
        sourceStaffId: src.id,
      };
      copiedStaff.push(clone);
    });

    if (copiedStaff.length > 0) {
      this.staffMembers.update((prev) => [...copiedStaff, ...prev]);
      this.saveToStorage(STORAGE_KEY_STAFF, this.staffMembers());

      if (this.http) {
        for (const cloned of copiedStaff) {
          this.http.post('/api/servidores', cloned).subscribe({
            error: (err) => { console.warn('API error:', err); },
          });
        }
      }
    }

    return {
      copiedCount: copiedStaff.length,
      skippedCount,
      targetYear,
      copiedStaff,
    };
  }

  // Staff CRUD
  addStaff(staff: Omit<StaffMember, 'id'>): StaffMember {
    const newStaff: StaffMember = {
      ...staff,
      id: `stf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exerciseYear: staff.exerciseYear ?? this.selectedExerciseYear(),
    };
    this.staffMembers.update((prev) => [newStaff, ...prev]);
    this.saveToStorage(STORAGE_KEY_STAFF, this.staffMembers());
    this.showToast(`Servidor(a) ${newStaff.name} cadastrado(a) com sucesso!`, 'success');

    if (this.http) {
      this.http.post('/api/servidores', newStaff).subscribe({ error: (err) => { console.warn('API error:', err); } });
    }
    return newStaff;
  }

  updateStaff(updated: StaffMember): void {
    this.staffMembers.update((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    this.saveToStorage(STORAGE_KEY_STAFF, this.staffMembers());
    this.showToast(`Dados de ${updated.name} atualizados com sucesso.`, 'success');

    if (this.http) {
      this.http.put(`/api/servidores/${updated.id}`, updated).subscribe({ error: (err) => { console.warn('API error:', err); } });
    }
  }

  deleteStaff(id: string): void {
    const staff = this.staffMap().get(id);
    this.staffMembers.update((prev) => prev.filter((s) => s.id !== id));
    // Remove apenas escalas vinculadas especificamente a este registro (isolado por ano)
    this.schedules.update((prev) => prev.filter((sch) => sch.staffId !== id));
    this.saveToStorage(STORAGE_KEY_STAFF, this.staffMembers());
    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast(`Servidor(a) ${staff?.name || ''} removido(a).`, 'info');

    if (this.http) {
      this.http.delete(`/api/servidores/${id}`).subscribe({ error: (err) => { console.warn('API error:', err); } });
    }
  }

  // Schedule CRUD
  saveSchedule(scheduleData: {
    id?: string;
    staffId: string;
    schoolId: string;
    acquisitionPeriod: string;
    exerciseYear: number;
    fractionType: VacationFractionType;
    periods: Omit<VacationPeriod, 'id'>[];
    legalSubstitute?: string;
    substituteMasp?: string;
    observation?: string;
    status: VacationScheduleStatus;
  }): VacationSchedule {
    const staff = this.staffMap().get(scheduleData.staffId);
    if (staff) {
      const legalCheck = LegalVacationValidator.validateCompleteSchedule(
        {
          masp: staff.masp,
          contractType: staff.contractType,
          admissionDate: staff.contractStartDate || staff.admissionDate,
          lastDischargeDate: staff.lastDischargeDate,
          contractEndDate: staff.contractEndDate,
          isProrogation: staff.isProrogation,
        },
        scheduleData.periods.map((p, idx) => ({
          order: ((p.order || idx + 1) === 2 ? 2 : 1) as 1 | 2,
          startDate: p.startDate,
          endDate: p.endDate,
          workingDays: p.days,
        })),
        scheduleData.exerciseYear
      );
      if (!legalCheck.isValid) {
        const msg = legalCheck.message || 'Escala em desacordo com as regras legais do SGEF.';
        this.showToast(msg, 'error');
        throw new Error(msg);
      }
    }

    const session = AuthService.getActiveSession();
    const isRestrictedSchoolSession =
      session && (session.role === 'ESCOLA' || session.role === 'ESCOLA_DIRECAO');
    const safeStatus: VacationScheduleStatus =
      isRestrictedSchoolSession && scheduleData.status === 'Homologado'
        ? 'Aguardando Homologação'
        : scheduleData.status || 'Aguardando Homologação';

    const existingIndex = scheduleData.id ? this.schedules().findIndex((s) => s.id === scheduleData.id) : -1;

    const periodsWithIds: VacationPeriod[] = scheduleData.periods.map((p, idx) => ({
      ...p,
      id: p.order ? `prd-${idx + 1}-${Date.now()}` : `prd-${idx + 1}`,
    }));

    const totalDays = periodsWithIds.reduce((acc, curr) => acc + curr.days, 0);
    const nowIso = new Date().toISOString();
    const operatorEmail = this.getCurrentOperatorEmail();
    const newSummary = this.formatPeriodsSummary(periodsWithIds);

    let savedSchedule: VacationSchedule;

    if (existingIndex >= 0 && scheduleData.id) {
      const existing = this.schedules()[existingIndex];
      const historyEntry: VacationHistoryEntry = {
        id: `log-${Date.now()}`,
        action: 'ALTERACAO_SOLICITADA',
        timestamp: nowIso,
        operatorEmail,
        previousSchedule: this.formatPeriodsSummary(existing.periods),
        newSchedule: newSummary,
        justification: scheduleData.observation || 'Atualização cadastral da escala regulamentar de férias.',
      };
      savedSchedule = {
        ...existing,
        ...scheduleData,
        status: safeStatus,
        id: scheduleData.id,
        periods: periodsWithIds,
        totalDays,
        previousPeriodsSnapshot: [...existing.periods],
        adjustmentJustification: scheduleData.observation || existing.adjustmentJustification,
        changeLog: [...(existing.changeLog || []), historyEntry],
      };
      this.schedules.update((prev) => prev.map((item, idx) => (idx === existingIndex ? savedSchedule : item)));
      this.showToast(`Escala de ${staff?.name || 'servidor'} atualizada com sucesso!`, 'success');
    } else {
      const historyEntry: VacationHistoryEntry = {
        id: `log-${Date.now()}`,
        action: 'CRIACAO',
        timestamp: nowIso,
        operatorEmail,
        newSchedule: newSummary,
        justification: scheduleData.observation || 'Lançamento inicial da escala regulamentar de férias (25 dias úteis).',
      };
      savedSchedule = {
        id: 'sch-' + Date.now(),
        staffId: scheduleData.staffId,
        schoolId: scheduleData.schoolId,
        acquisitionPeriod: scheduleData.acquisitionPeriod,
        exerciseYear: scheduleData.exerciseYear,
        fractionType: scheduleData.fractionType,
        totalDays,
        periods: periodsWithIds,
        legalSubstitute: scheduleData.legalSubstitute || '',
        substituteMasp: scheduleData.substituteMasp || '',
        observation: scheduleData.observation || '',
        status: safeStatus,
        createdAt: nowIso,
        calendarSyncedAll: false,
        changeLog: [historyEntry],
      };
      this.schedules.update((prev) => [savedSchedule, ...prev]);
      this.showToast(`Escala de férias cadastrada para ${staff?.name || 'servidor'}!`, 'success');
    }

    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.generateSystemNotifications();

    if (this.http && AuthService.getAuthToken()) {
      if (existingIndex >= 0 && scheduleData.id) {
        this.http.put(`/api/escalas/${scheduleData.id}`, {
          updates: savedSchedule,
          clientVersion: (savedSchedule as unknown as Record<string, unknown>)['version'] || 1,
          periods: savedSchedule.periods,
        }).subscribe({
          error: (err) => { console.warn('API error:', err); },
        });
      } else {
        this.http.post('/api/escalas', { schedule: savedSchedule, periods: savedSchedule.periods }).subscribe({
          error: (err) => { console.warn('API error:', err); },
        });
      }
    }

    return savedSchedule;
  }

  homologateSchedule(id: string): void {
    const sch = this.schedules().find((s) => s.id === id);
    if (!sch) return;

    if (
      sch.status !== 'Aguardando Homologação' &&
      sch.status !== 'Aguardando Homologação Ad-Hoc' &&
      sch.status !== 'Homologado'
    ) {
      this.showToast('Somente escalas já validadas (Aguardando Homologação) podem ser homologadas.', 'error');
      return;
    }

    const session = AuthService.getActiveSession();
    if (typeof window !== 'undefined' && !session) {
      this.showToast('Sessão autenticada obrigatória para homologar escalas.', 'error');
      return;
    }

    const staff = this.staffMap().get(sch.staffId);
    const nowIso = new Date().toISOString();
    const taxadorName = session?.name || 'Taxador DIPE SRE Carangola';
    const taxadorMasp = session?.masp || 'Não informado';
    const operatorEmail = this.getCurrentOperatorEmail();

    this.schedules.update((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const summary = this.formatPeriodsSummary(s.periods);
        const entry: VacationHistoryEntry = {
          id: `log-hom-${Date.now()}`,
          action: 'HOMOLOGADA_DIPE',
          timestamp: nowIso,
          operatorEmail,
          previousSchedule: summary,
          newSchedule: `${summary} [Homologado por Taxador]`,
          justification: `Homologação oficial registrada por ${taxadorName} (MASP: ${taxadorMasp}).`,
        };
        return {
          ...s,
          status: 'Homologado',
          approvedAt: nowIso,
          approvedBy: `${taxadorName} (MASP: ${taxadorMasp})`,
          changeLog: [...(s.changeLog || []), entry],
        };
      })
    );
    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast(`Escala de ${staff?.name} homologada com sucesso por ${taxadorName}!`, 'success');
    this.generateSystemNotifications();

    if (this.http && AuthService.getAuthToken()) {
      const updated = this.schedules().find((s) => s.id === id);
      if (updated) {
        this.http.put(`/api/escalas/${encodeURIComponent(id)}`, {
          updates: {
            status: 'Homologado',
            approvedAt: updated.approvedAt,
            approvedBy: updated.approvedBy,
            observation: updated.observation,
          },
          clientVersion: (updated as unknown as Record<string, unknown>)['version'] || 1,
        }).subscribe({
          error: () => {
            this.showToast('Aviso: falha ao sincronizar homologação com o servidor.', 'error');
          },
        });
      }
    }
  }

  recordSisapImplementation(scheduleId: string, sisapImplementedDate: string, sisapObservation?: string): void {
    const sch = this.schedules().find((s) => s.id === scheduleId);
    if (!sch) return;

    const session = AuthService.getActiveSession();
    if (typeof window !== 'undefined' && !session) {
      this.showToast('Sessão autenticada obrigatória para registrar implementação no SISAP.', 'error');
      return;
    }

    const staff = this.staffMap().get(sch.staffId);
    const nowIso = new Date().toISOString();
    const taxadorName = session?.name || 'Analista Taxador DIPE SRE Carangola';
    const taxadorMasp = session?.masp || 'Não informado';
    const operatorEmail = this.getCurrentOperatorEmail();

    this.schedules.update((prev) =>
      prev.map((s) => {
        if (s.id !== scheduleId) return s;
        const summary = this.formatPeriodsSummary(s.periods);
        const entry: VacationHistoryEntry = {
          id: `log-sisap-${Date.now()}`,
          action: 'HOMOLOGADA_DIPE',
          timestamp: nowIso,
          operatorEmail,
          previousSchedule: summary,
          newSchedule: `${summary} [Implementado no SISAP em ${sisapImplementedDate}]`,
          justification: `Validação e registro de implementação no SISAP por ${taxadorName} (MASP: ${taxadorMasp}). Data SISAP: ${sisapImplementedDate}. ${sisapObservation ? 'Obs: ' + sisapObservation : ''}`,
        };
        return {
          ...s,
          status: 'Homologado',
          approvedAt: nowIso,
          approvedBy: `${taxadorName} (MASP: ${taxadorMasp})`,
          sisapImplementedDate,
          sisapObservation: sisapObservation || '',
          changeLog: [...(s.changeLog || []), entry],
        };
      })
    );
    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast(`Escala de ${staff?.name} validada e registrada no SISAP com sucesso!`, 'success');
    this.generateSystemNotifications();

    if (this.http && AuthService.getAuthToken()) {
      const updated = this.schedules().find((s) => s.id === scheduleId);
      if (updated) {
        this.http.put(`/api/escalas/${encodeURIComponent(scheduleId)}`, {
          updates: {
            status: 'Homologado',
            approvedAt: updated.approvedAt,
            approvedBy: updated.approvedBy,
            sisapImplementedDate,
            sisapObservation: sisapObservation || '',
          },
          clientVersion: (updated as unknown as Record<string, unknown>)['version'] || 1,
        }).subscribe({
          error: () => {
            this.showToast('Aviso: falha ao gravar registro do SISAP no servidor.', 'error');
          },
        });
      }
    }
  }

  /**
   * Homologação Escolar e Assinatura Digital do Diretor em lote (Conforme PASSO 2)
   * Valida se todos estão aptos e obtém selo HMAC-SHA256 emitido pelo servidor.
   */
  async homologateEntireSchoolBatch(schoolId: string, directorName: string, directorMasp: string): Promise<{ success: boolean; message: string; auditHash?: string }> {
    const schs = this.schedules().filter((s) => s.schoolId === schoolId && s.exerciseYear === this.selectedExerciseYear());
    if (schs.length === 0) {
      return { success: false, message: 'Nenhuma escala cadastrada nesta escola para homologação.' };
    }

    const nonEligible = schs.filter((s) => s.status !== 'Aguardando Homologação' && s.status !== 'Homologado');
    if (nonEligible.length > 0) {
      const staffMap = this.staffMap();
      const pendentes = nonEligible.map((s) => `${staffMap.get(s.staffId)?.name || s.staffId} (${s.status})`).join(', ');
      return {
        success: false,
        message: `Não é possível homologar a grade escolar. Todos os servidores devem estar com status 'Aguardando Homologação'. Pendências: ${pendentes}`
      };
    }

    const payload = {
      scheduleList: schs.map((s) => ({
        id: s.id,
        status: s.status,
        staffName: this.staffMap().get(s.staffId)?.name,
      })),
      directorName,
      directorMasp,
      exerciseYear: this.selectedExerciseYear(),
    };

    try {
      const res = await fetch(`/api/schools/${encodeURIComponent(schoolId)}/homologate`, {
        method: 'POST',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const timestamp = data.homologatedAt || new Date().toISOString();
        const auditHash = data.auditHash;
        const signature = data.directorSignature;

        const operatorEmail = this.getCurrentOperatorEmail();
        this.schedules.update((prev) =>
          prev.map((s) => {
            if (s.schoolId === schoolId && s.exerciseYear === this.selectedExerciseYear()) {
              const summary = this.formatPeriodsSummary(s.periods);
              const entry: VacationHistoryEntry = {
                id: `log-batch-${Date.now()}-${s.id}`,
                action: 'HOMOLOGADA_DIPE',
                timestamp,
                operatorEmail,
                previousSchedule: summary,
                newSchedule: `${summary} [Homologado SHA-256]`,
                justification: `Homologação em lote assinada por ${directorName} (MASP: ${directorMasp}).`,
              };
              return {
                ...s,
                status: 'Homologado',
                approvedAt: timestamp,
                approvedBy: directorName,
                auditHash,
                directorSignature: signature,
                changeLog: [...(s.changeLog || []), entry],
              };
            }
            return s;
          })
        );

        this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
        this.generateSystemNotifications();
        this.showToast(`Grade escolar homologada com sucesso! Protocolo de auditoria gerado.`, 'success');
        return { success: true, message: data.message, auditHash };
      }

      const errMsg = data?.message || 'Erro ao homologar a grade escolar no servidor.';
      this.showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch {
      const msg = 'Não foi possível conectar ao servidor para concluir a homologação oficial.';
      this.showToast(msg, 'error');
      return { success: false, message: msg };
    }
  }

  /**
   * Reprogramação de Período Homologado (Ciclo de Vida de Férias)
   * Impõe trava de antecedência mínima de 30 dias (Item 6.3 Mem.-Circ. nº 20/2023),
   * exceto quando marcada exceção de licença médica emergencial / afastamento legal com laudo.
   */
  async rescheduleVacation(scheduleId: string, options: {
    periodNumber?: number;
    newStartDate: string;
    reason?: string;
    licenseType?: string;
    isEmergencyMedicalLeave?: boolean;
    medicalReportNumber?: string;
  }): Promise<{ success: boolean; message: string; urgencyAlert?: boolean; warning?: string }> {
    const isEmergencyException = Boolean(
      options.licenseType || (options.isEmergencyMedicalLeave && options.medicalReportNumber?.trim())
    );
    const startObj = new Date(options.newStartDate + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((startObj.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (!isNaN(startObj.getTime()) && diffDays < 30 && !isEmergencyException) {
      const blockMessage =
        'Solicitações de alteração devem ser encaminhadas com antecedência mínima de 30 dias do início pretendido (item 6.3 do Memorando-Circular nº 20/2023).';
      this.showToast(blockMessage, 'error');
      return { success: false, message: blockMessage };
    }

    const existingSchedule = this.schedules().find((s) => s.id === scheduleId);
    const previousSnapshot = existingSchedule ? [...existingSchedule.periods] : undefined;
    const previousSummary = existingSchedule ? this.formatPeriodsSummary(existingSchedule.periods) : undefined;
    const nowIso = new Date().toISOString();
    const operatorEmail = this.getCurrentOperatorEmail();
    const justificationText = options.isEmergencyMedicalLeave && options.medicalReportNumber
      ? `${options.reason || 'Exceção de Licença Médica Emergencial'} (Laudo/Protocolo: ${options.medicalReportNumber})`
      : options.reason || 'Remarcação solicitada pela chefia imediata a bem do serviço público.';

    try {
      const res = await fetch(`/api/vacations/${encodeURIComponent(scheduleId)}/reschedule`, {
        method: 'PATCH',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(options),
      });
      const data = await res.json();
      if (res.ok && data.success && data.schedule) {
        const updatedSch = data.schedule;
        const updatedPeriod = data.period;
        this.schedules.update((prev) =>
          prev.map((s) => {
            if (s.id !== scheduleId) return s;
            const newPeriods = s.periods.map((p) =>
              p.order === (options.periodNumber || 1)
                ? {
                    ...p,
                    startDate: updatedPeriod.startDate,
                    endDate: updatedPeriod.endDate,
                    returnDate: updatedPeriod.returnDate,
                  }
                : p
            );
            const logEntry: VacationHistoryEntry = {
              id: `log-resc-${Date.now()}`,
              action: isEmergencyException ? 'EXCECAO_LICENCA' : 'ALTERACAO_SOLICITADA',
              timestamp: nowIso,
              operatorEmail,
              previousSchedule: previousSummary,
              newSchedule: this.formatPeriodsSummary(newPeriods),
              justification: justificationText,
            };
            return {
              ...s,
              status: updatedSch.status,
              urgencyTag: updatedSch.urgencyTag,
              rescheduledFrom: updatedSch.rescheduledFrom,
              rescheduledAt: updatedSch.rescheduledAt,
              licenseType: updatedSch.licenseType || (options.isEmergencyMedicalLeave ? 'Licença Médica Emergencial' : undefined),
              observation: updatedSch.observation,
              periods: newPeriods,
              previousPeriodsSnapshot: previousSnapshot,
              adjustmentJustification: justificationText,
              changeLog: [...(s.changeLog || []), logEntry],
            };
          })
        );
        this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
        this.showToast(data.message, data.urgencyAlert ? 'info' : 'success');
        return data;
      }
      this.showToast(data.message || 'Falha ao reprogramar férias.', 'error');
      return { success: false, message: data.message || 'Erro ao processar remarcação.' };
    } catch {
      const msg = 'Falha de comunicação com o servidor ao processar remarcação.';
      this.showToast(msg, 'error');
      return { success: false, message: msg };
    }
  }

  /**
   * Inclusão de Escala Extemporânea com Validação de Carência de 11 Meses
   */
  async addExtemporaneousSchedule(data: {
    staffId: string;
    schoolId: string;
    period1StartDate: string;
    period1Days: number;
    period2StartDate?: string;
    period2Days?: number;
    reason?: string;
    exerciseYear?: number;
    sendEmailNotification?: boolean;
  }): Promise<{ success: boolean; message: string; adhocHash?: string; warning?: string }> {
    const nowIso = new Date().toISOString();
    const operatorEmail = this.getCurrentOperatorEmail();
    try {
      const res = await fetch('/api/vacations/extemporaneous', {
        method: 'POST',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (res.ok && resData.success && resData.schedule) {
        const sch = resData.schedule;
        const calc1 = this.calculateEndDateWorkingDays(data.period1StartDate, data.period1Days);
        const periods: VacationPeriod[] = [
          {
            id: `prd-1-${Date.now()}`,
            order: 1,
            startDate: data.period1StartDate,
            endDate: calc1.endDate,
            returnDate: calc1.returnDate,
            days: data.period1Days,
            status: 'Programado',
          },
        ];
        if (data.period2StartDate && data.period2Days) {
          const calc2 = this.calculateEndDateWorkingDays(data.period2StartDate, data.period2Days);
          periods.push({
            id: `prd-2-${Date.now() + 1}`,
            order: 2,
            startDate: data.period2StartDate,
            endDate: calc2.endDate,
            returnDate: calc2.returnDate,
            days: data.period2Days,
            status: 'Programado',
          });
        }

        const newSch: VacationSchedule = {
          id: sch.id,
          staffId: data.staffId,
          schoolId: data.schoolId,
          adm: '01',
          acquisitionPeriod: `${(data.exerciseYear || 2027) - 1}/${data.exerciseYear || 2027}`,
          exerciseYear: data.exerciseYear || 2027,
          fractionType: periods.length > 1 ? 'fracionado_15_10' : 'integral_25',
          totalDays: data.period1Days + (data.period2Days || 0),
          periods,
          status: 'Aguardando Homologação Ad-Hoc',
          isExtemporaneous: true,
          adhocHash: resData.adhocHash,
          adjustmentJustification: data.reason || 'Inclusão extemporânea de servidor com direito adquirido no exercício.',
          observation: sch.observation,
          createdAt: nowIso,
          changeLog: [
            {
              id: `log-ext-${Date.now()}`,
              action: 'CRIACAO',
              timestamp: nowIso,
              operatorEmail,
              newSchedule: this.formatPeriodsSummary(periods),
              justification: data.reason || 'Inclusão extemporânea fora da taxação anual (Ad-Hoc).',
            },
          ],
        };

        this.schedules.update((prev) => [newSch, ...prev]);
        this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
        this.showToast(resData.message, 'success');
        return resData;
      }
      this.showToast(resData.message || 'Falha ao incluir escala extemporânea.', 'error');
      return { success: false, message: resData.message || 'Falha na inclusão.' };
    } catch {
      const msg = 'Falha de comunicação com o servidor ao registrar escala extemporânea.';
      this.showToast(msg, 'error');
      return { success: false, message: msg };
    }
  }

  markPeriodSynced(scheduleId: string, periodId: string): void {
    this.schedules.update((prev) =>
      prev.map((s) => {
        if (s.id !== scheduleId) return s;
        const updatedPeriods = s.periods.map((p) => (p.id === periodId ? { ...p, calendarSynced: true } : p));
        const allSynced = updatedPeriods.every((p) => p.calendarSynced);
        return { ...s, periods: updatedPeriods, calendarSyncedAll: allSynced };
      })
    );
    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast('Período de férias sincronizado com o Google Calendar!', 'success');
  }

  deleteSchedule(id: string): void {
    const sch = this.schedules().find((s) => s.id === id);
    const staff = sch ? this.staffMap().get(sch.staffId) : null;
    this.schedules.update((prev) => prev.filter((s) => s.id !== id));
    this.saveToStorage(STORAGE_KEY_SCHEDULES, this.schedules());
    this.showToast(`Escala de férias ${staff?.name ? `de ${staff.name}` : ''} excluída.`, 'info');
    this.generateSystemNotifications();

    if (this.http && AuthService.getAuthToken()) {
      this.http.delete(`/api/escalas/${encodeURIComponent(id)}`).subscribe({
        error: () => {
          this.showToast('Aviso: não foi possível excluir a escala no servidor.', 'error');
        },
      });
    }
  }

  // Notifications Actions
  markNotificationAsRead(id: string): void {
    this.notifications.update((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    this.saveToStorage(STORAGE_KEY_NOTIFS, this.notifications());
  }

  markAllNotificationsAsRead(): void {
    this.notifications.update((prev) => prev.map((n) => ({ ...n, read: true })));
    this.saveToStorage(STORAGE_KEY_NOTIFS, this.notifications());
    this.showToast('Todas as notificações foram marcadas como lidas.', 'info');
  }

  clearNotifications(): void {
    this.notifications.set([]);
    this.saveToStorage(STORAGE_KEY_NOTIFS, []);
    this.showToast('Histórico de notificações limpo.', 'info');
  }

  showToast(message: string, type: 'success' | 'info' | 'error' = 'info'): void {
    this.activeToast.set({ message, type });
    setTimeout(() => {
      this.activeToast.set(null);
    }, 4000);
  }

  // Date Calculation Helpers
  calculateEndDate(startDateStr: string, days: number): { endDate: string; returnDate: string } {
    if (!startDateStr || days <= 0) return { endDate: '', returnDate: '' };
    
    const parts = startDateStr.split('-');
    const start = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    
    const end = new Date(start);
    end.setDate(start.getDate() + (days - 1));

    const returnD = new Date(end);
    returnD.setDate(end.getDate() + 1);

    return {
      endDate: this.dateToIsoString(end),
      returnDate: this.dateToIsoString(returnD),
    };
  }

  /**
   * Cálculo Automático de Dias Úteis (como solicitado na escala da SRE Carangola):
   * Exclui Sábados, Domingos e Feriados Estaduais/Nacionais de Minas Gerais.
   */
  calculateEndDateWorkingDays(startDateStr: string, workingDays: number): { endDate: string; returnDate: string } {
    const res = calculateVacationPeriod(startDateStr, workingDays, this.holidaysTable());
    return {
      endDate: res.endDate,
      returnDate: res.returnDate,
    };
  }

  /**
   * Lógica de cálculo de férias regulamentares seguindo o Memorando-Circular nº 20/2023/SEE/ALNP
   * Utiliza a tabela de feriados injetável, exclui finais de semana e calcula com precisão os dias úteis.
   */
  calculateEndDateWorkingDaysMemorando20(startDateStr: string, workingDays: number): { endDate: string; returnDate: string } {
    const res = calculateVacationPeriod(startDateStr, workingDays, this.holidaysTable());
    return {
      endDate: res.endDate,
      returnDate: res.returnDate,
    };
  }

  /**
   * Valida se o servidor atendeu ao período aquisitivo mínimo de 11 meses de efetivo exercício
   * Delegado ao LegalVacationValidator para consistência integral entre serviços e modais.
   */
  checkAcquisitionPeriod(staffId: string, startDateStr: string): { isValid: boolean; monthsServed: number; message: string } {
    const staff = this.staffMap().get(staffId);
    if (!staff || !(staff.contractStartDate || staff.admissionDate) || !startDateStr) {
      return { isValid: true, monthsServed: 12, message: 'Período aquisitivo válido.' };
    }

    const check = LegalVacationValidator.validateGracePeriod(
      {
        masp: staff.masp,
        contractType: staff.contractType,
        admissionDate: staff.contractStartDate || staff.admissionDate,
        lastDischargeDate: staff.lastDischargeDate,
        isProrogation: staff.isProrogation,
      },
      startDateStr
    );

    return {
      isValid: check.isValid,
      monthsServed: check.servedMonths ?? 0,
      message: check.message || 'Período aquisitivo atendido.',
    };
  }

  // Reorganizar a ordem dos servidores na lista da escala (escopo isolado por escola e exercício)
  reorderSchedule(scheduleId: string, direction: 'up' | 'down'): void {
    const list = [...this.schedules()];
    const target = list.find((s) => s.id === scheduleId);
    if (!target) return;

    const scopedIndices: number[] = [];
    list.forEach((s, idx) => {
      if (s.schoolId === target.schoolId && s.exerciseYear === target.exerciseYear) {
        scopedIndices.push(idx);
      }
    });

    const targetIndex = list.indexOf(target);
    const posInScope = scopedIndices.indexOf(targetIndex);
    if (posInScope < 0) return;

    if (direction === 'up' && posInScope > 0) {
      const neighborIndex = scopedIndices[posInScope - 1];
      const temp = list[targetIndex];
      list[targetIndex] = list[neighborIndex];
      list[neighborIndex] = temp;
      this.schedules.set(list);
      this.saveToStorage(STORAGE_KEY_SCHEDULES, list);
    } else if (direction === 'down' && posInScope < scopedIndices.length - 1) {
      const neighborIndex = scopedIndices[posInScope + 1];
      const temp = list[targetIndex];
      list[targetIndex] = list[neighborIndex];
      list[neighborIndex] = temp;
      this.schedules.set(list);
      this.saveToStorage(STORAGE_KEY_SCHEDULES, list);
    }
  }

  private dateToIsoString(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private datesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
    return startA <= endB && startB <= endA;
  }

  private formatDisplayDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  }

  // Initialize Data for SRE Carangola
  private initData(): void {
    if (typeof window === 'undefined') {
      if (this.staffMembers().length === 0) {
        this.seedInitialData();
      }
      return;
    }

    if (!this.http || !AuthService.getAuthToken()) {
      return;
    }

    const seq = ++this.loadRequestSeq;
    const schoolId = this.selectedSchoolId();
    const year = this.selectedExerciseYear();

    this.http.get<{ success: boolean; data: StaffMember[] }>(`/api/servidores?schoolId=${encodeURIComponent(schoolId)}`).subscribe({
      next: (res) => {
        if (seq !== this.loadRequestSeq) return;
        if (res.success && Array.isArray(res.data)) {
          this.staffMembers.update((prev) => {
            const others = prev.filter((s) => s.schoolId !== schoolId);
            const incoming = res.data.map((item) => ({ ...item, exerciseYear: item.exerciseYear ?? 2027 }));
            return [...incoming, ...others];
          });
        }
      },
      error: (err) => { console.warn('API error:', err); },
    });

    this.syncSchedulesForYear(schoolId, year, seq);
  }

  private syncSchedulesForYear(schoolId: string, year: number, expectedSeq?: number): void {
    if (!this.http || !AuthService.getAuthToken()) return;
    const seq = expectedSeq ?? this.loadRequestSeq;
    this.http.get<{ success: boolean; data: unknown[] }>(`/api/escalas?schoolId=${encodeURIComponent(schoolId)}&year=${year}`).subscribe({
      next: (res) => {
        if (seq !== this.loadRequestSeq) return;
        if (res.success && Array.isArray(res.data)) {
          const loaded: VacationSchedule[] = res.data.map((item) => {
            const { periods, ...sch } = item as Record<string, unknown>;
            return { ...(sch as unknown as VacationSchedule), periods: (periods as VacationPeriod[]) || [] };
          });
          this.schedules.update((prev) => {
            const others = prev.filter((s) => !(s.schoolId === schoolId && s.exerciseYear === year));
            return [...loaded, ...others];
          });
          this.generateSystemNotifications();
        }
      },
      error: (err) => { console.warn('API error:', err); },
    });
  }

  async resetDatabase(): Promise<void> {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY_STAFF);
        localStorage.removeItem(STORAGE_KEY_SCHEDULES);
        localStorage.removeItem(STORAGE_KEY_NOTIFS);
        localStorage.removeItem('sgef_taxadores_v1');
        localStorage.removeItem('sgef_auth_session_v1');
      } catch {
        // Ignora
      }

      if (AuthService.getAuthToken()) {
        try {
          const res = await fetch('/api/staging/reset-seed', {
            method: 'POST',
            headers: AuthService.getAuthHeaders(),
          });
          const data = (await res.json()) as { success?: boolean; message?: string };
          if (!res.ok || !data.success) {
            this.showToast(data.message || 'Erro ao restaurar base de dados no servidor.', 'error');
            return;
          }
          await this.reloadCurrentSchoolFromServer();
          this.showToast('Base de dados restaurada com segurança no servidor!', 'success');
          return;
        } catch {
          this.showToast('Erro de conexão ao restaurar o banco no servidor.', 'error');
          return;
        }
      }
      return;
    }

    this.seedInitialData();
    this.showToast('Banco de dados limpo e redefinido para o estado inicial com sucesso!', 'success');
  }

  private seedInitialData(): void {
    const defaultStaff: StaffMember[] = [
      {
        id: 'stf-97012-servidor-a',
        masp: '1048293-1',
        name: 'Carlos Alberto Fagundes (Servidor A - Efetivo)',
        adm: '01',
        email: 'carlos.fagundes@educacao.mg.gov.br',
        role: 'Assistente Técnico de Educação Básica (ATB)',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2018-02-01',
        contractType: 'Efetivo',
        phone: '(32) 98844-3321',
        exerciseYear: 2027,
      },
      {
        id: 'stf-97012-servidor-b',
        masp: '1394821-4',
        name: 'Mariana Silva Ferreira (Servidor B - Contratada Lei 23.750)',
        adm: '01',
        email: 'mariana.ferreira@educacao.mg.gov.br',
        role: 'Auxiliar de Serviços de Educação Básica (ASB)',
        cargoFormal: 'ASBD1/A',
        roleCategory: 'Administrativo',
        department: 'Serviços Gerais e Apoio',
        schoolId: 'esc-97012',
        admissionDate: '2026-01-02',
        lastDischargeDate: '2025-12-31',
        contractType: 'Designado / Convocado',
        phone: '(32) 99123-4567',
        exerciseYear: 2027,
      },
      {
        id: 'stf-97012-servidor-c',
        masp: '1182734-8',
        name: 'Roberto Silveira Santos (Servidor C - Início Inválido)',
        adm: '01',
        email: 'roberto.santos@educacao.mg.gov.br',
        role: 'Assistente Técnico de Educação Básica (ATB)',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2015-03-01',
        contractType: 'Efetivo',
        phone: '(32) 98765-4321',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-01',
        masp: '1.034.567-8',
        name: 'MARIA DAS GRAÇAS FONSECA SILVA',
        adm: '01',
        email: 'maria.fonseca@educacao.mg.gov.br',
        role: 'Secretária Escolar',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012', // EE Emília Esteves Marques - Carangola
        admissionDate: '2010-02-15',
        contractType: 'Efetivo',
        phone: '(32) 98844-1234',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-02',
        masp: '1.155.892-1',
        name: 'JOSÉ ROBERTO DE OLIVEIRA PINTO',
        adm: '01',
        email: 'jose.pinto@educacao.mg.gov.br',
        role: 'Assistente Técnico da Educação',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2015-08-01',
        contractType: 'Efetivo',
        phone: '(32) 99123-5566',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-03',
        masp: '1.288.450-4',
        name: 'TERESA CRISTINA BARROSO LIMA',
        adm: '01',
        email: 'teresa.lima@educacao.mg.gov.br',
        role: 'Auxiliar de Serviços da Educação Básica',
        cargoFormal: 'ASBD1/A',
        roleCategory: 'Apoio',
        department: 'Serviços Gerais e Limpeza',
        schoolId: 'esc-97012',
        admissionDate: '2016-03-10',
        contractType: 'Efetivo',
        phone: '(32) 98455-7788',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-04',
        masp: '1.344.901-2',
        name: 'ANTÔNIO MARCOS DE SOUZA',
        adm: '01',
        email: 'antonio.souza@educacao.mg.gov.br',
        role: 'Auxiliar de Serviços da Educação Básica',
        cargoFormal: 'ASBD1/A',
        roleCategory: 'Apoio',
        department: 'Serviços Gerais e Limpeza',
        schoolId: 'esc-97012',
        admissionDate: '2019-09-03',
        contractType: 'Designado / Convocado',
        phone: '(32) 99877-2211',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-05',
        masp: '1.450.312-9',
        name: 'FERNANDO ALCÂNTARA NUNES',
        adm: '01',
        email: 'fernando.nunes@educacao.mg.gov.br',
        role: 'Assistente Técnico de Educação Básica (ATB)',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2014-06-01',
        contractType: 'Efetivo',
        phone: '(32) 99654-2020',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-06',
        masp: '1.512.678-0',
        name: 'LUCIA HELENA RESENDE CARVALHO',
        adm: '01',
        email: 'lucia.carvalho@educacao.mg.gov.br',
        role: 'Secretária de Escola',
        cargoFormal: 'SEC-ESC',
        roleCategory: 'Gestão',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97012',
        admissionDate: '2017-04-12',
        contractType: 'Efetivo',
        phone: '(32) 99911-3344',
        exerciseYear: 2027,
      },
      {
        id: 'stf-crg-07',
        masp: '1.623.111-5',
        name: 'CARLOS EDUARDO PEÇANHA',
        adm: '02',
        email: 'carlos.pecanha@educacao.mg.gov.br',
        role: 'Assistente Técnico da Educação',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria Escolar',
        schoolId: 'esc-97241', // E.E. Pedro de Oliveira - Divino
        admissionDate: '2018-02-01',
        contractType: 'Efetivo',
        phone: '(32) 98822-9900',
        exerciseYear: 2027,
      },
    ];

    const defaultSchedules: VacationSchedule[] = [
      {
        id: 'sch-crg-01',
        staffId: 'stf-crg-01',
        schoolId: 'esc-97012',
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'fracionado_15_10',
        totalDays: 25,
        periods: [
          {
            id: 'prd-01-1',
            order: 1,
            days: 15,
            startDate: '2027-01-04',
            endDate: '2027-01-22',
            returnDate: '2027-01-25',
            status: 'Programado',
            calendarSynced: true,
          },
          {
            id: 'prd-01-2',
            order: 2,
            days: 10,
            startDate: '2027-07-12',
            endDate: '2027-07-23',
            returnDate: '2027-07-26',
            status: 'Programado',
            calendarSynced: false,
          },
        ],
        legalSubstitute: 'JOSÉ ROBERTO DE OLIVEIRA PINTO (MASP 1.155.892-1)',
        substituteMasp: '1.155.892-1',
        observation: 'Escala da secretaria escalonada conforme Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis).',
        statusMessage: 'REGULAR',
        status: 'Homologado',
        createdAt: '2026-10-15T09:00:00Z',
        approvedAt: '2026-10-20T14:30:00Z',
        approvedBy: 'Profª. Vânia Maria Faria (Diretora)',
        calendarSyncedAll: false,
        changeLog: [
          {
            id: 'log-seed-01-1',
            action: 'CRIACAO',
            timestamp: '2026-10-15T09:00:00Z',
            operatorEmail: 'escola.97012@educacao.mg.gov.br',
            newSchedule: '1º: 04/01/2027 a 22/01/2027 (15d) | 2º: 12/07/2027 a 23/07/2027 (10d)',
            justification: 'Lançamento inicial da escala anual 2027.',
          },
          {
            id: 'log-seed-01-2',
            action: 'HOMOLOGADA_DIPE',
            timestamp: '2026-10-20T14:30:00Z',
            operatorEmail: 'sre.carangola.dipe@educacao.mg.gov.br',
            previousSchedule: '1º: 04/01/2027 a 22/01/2027 (15d) | 2º: 12/07/2027 a 23/07/2027 (10d)',
            newSchedule: '1º: 04/01/2027 a 22/01/2027 (15d) | 2º: 12/07/2027 a 23/07/2027 (10d) [Homologado]',
            justification: 'Homologação regional em conformidade com o Memorando-Circular nº 20/2023.',
          },
        ],
      },
      {
        id: 'sch-crg-02',
        staffId: 'stf-crg-02',
        schoolId: 'esc-97012',
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'fracionado_15_10',
        totalDays: 25,
        periods: [
          {
            id: 'prd-02-1',
            order: 1,
            days: 15,
            startDate: '2027-01-25',
            endDate: '2027-02-12',
            returnDate: '2027-02-15',
            status: 'Programado',
            calendarSynced: false,
          },
          {
            id: 'prd-02-2',
            order: 2,
            days: 10,
            startDate: '2027-08-02',
            endDate: '2027-08-13',
            returnDate: '2027-08-16',
            status: 'Programado',
            calendarSynced: false,
          },
        ],
        legalSubstitute: 'MARIA DAS GRAÇAS FONSECA SILVA (MASP 1.034.567-8)',
        substituteMasp: '1.034.567-8',
        observation: 'Revezamento de expediente na Secretaria Escolar (25 dias úteis).',
        statusMessage: 'REGULAR',
        status: 'Homologado',
        createdAt: '2026-10-22T11:20:00Z',
        calendarSyncedAll: false,
      },
      {
        id: 'sch-crg-03',
        staffId: 'stf-crg-03',
        schoolId: 'esc-97012',
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'integral_25',
        totalDays: 25,
        periods: [
          {
            id: 'prd-03-1',
            order: 1,
            days: 25,
            startDate: '2027-01-04',
            endDate: '2027-02-05',
            returnDate: '2027-02-08',
            status: 'Programado',
            calendarSynced: true,
          },
        ],
        legalSubstitute: 'ANTÔNIO MARCOS DE SOUZA (MASP 1.344.901-2)',
        substituteMasp: '1.344.901-2',
        observation: 'Férias integrais de 25 dias úteis em janeiro/fevereiro.',
        statusMessage: 'REGULAR',
        status: 'Homologado',
        createdAt: '2026-10-10T10:00:00Z',
        approvedAt: '2026-10-18T16:00:00Z',
        approvedBy: 'Profª. Vânia Maria Faria (Diretora)',
        calendarSyncedAll: true,
      },
      {
        id: 'sch-crg-04',
        staffId: 'stf-crg-04',
        schoolId: 'esc-97012',
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'fracionado_12_13',
        totalDays: 25,
        periods: [
          {
            id: 'prd-04-1',
            order: 1,
            days: 12,
            startDate: '2027-02-15',
            endDate: '2027-03-02',
            returnDate: '2027-03-03',
            status: 'Programado',
            calendarSynced: false,
          },
          {
            id: 'prd-04-2',
            order: 2,
            days: 13,
            startDate: '2027-07-12',
            endDate: '2027-07-28',
            returnDate: '2027-07-29',
            status: 'Programado',
            calendarSynced: false,
          },
        ],
        legalSubstitute: 'TERESA CRISTINA BARROSO LIMA (MASP 1.288.450-4)',
        substituteMasp: '1.288.450-4',
        observation: 'Revezamento dos serviços de apoio (12 + 13 = 25 dias úteis).',
        statusMessage: 'REGULAR',
        status: 'Aguardando Homologação',
        createdAt: '2026-10-25T11:00:00Z',
        calendarSyncedAll: false,
      },
      {
        id: 'sch-crg-05',
        staffId: 'stf-crg-05',
        schoolId: 'esc-97012',
        adm: '01',
        acquisitionPeriod: '2026/2027',
        exerciseYear: 2027,
        fractionType: 'integral_25',
        totalDays: 25,
        periods: [
          {
            id: 'prd-05-1',
            order: 1,
            days: 25,
            startDate: '2027-01-04',
            endDate: '2027-02-05',
            returnDate: '2027-02-08',
            status: 'Programado',
            calendarSynced: false,
          },
        ],
        observation: 'Férias regulamentares do Quadro Administrativo em período contínuo de 25 dias úteis.',
        statusMessage: 'REGULAR',
        status: 'Homologado',
        createdAt: '2026-10-20T10:15:00Z',
        approvedAt: '2026-10-25T11:00:00Z',
        approvedBy: 'Profª. Vânia Maria Faria (Diretora)',
        calendarSyncedAll: false,
      },
    ];

    this.staffMembers.set(defaultStaff);
    this.schedules.set(defaultSchedules);

    this.saveToStorage(STORAGE_KEY_STAFF, defaultStaff);
    this.saveToStorage(STORAGE_KEY_SCHEDULES, defaultSchedules);

    this.generateSystemNotifications();
  }

  generateSystemNotifications(): void {
    const schs = this.currentSchoolSchedules();
    const staffM = this.staffMap();
    const today = getLocalTodayIso();
    const notifs: AppNotification[] = [];

    // 1. Conflict Notifications
    const conflicts = this.detectedConflicts();
    for (const c of conflicts) {
      notifs.push({
        id: `ntf-${c.id}`,
        title: '⚠️ Conflito de Escala Detectado',
        message: c.description,
        type: 'warning',
        category: 'conflito',
        date: today,
        read: false,
        actionText: 'Revisar Escala',
        actionType: 'view_schedule',
      });
    }

    // 2. Upcoming Vacation Proximity (next 15 days or starting soon)
    const next15Days = new Date();
    next15Days.setDate(next15Days.getDate() + 15);
    const next15DaysStr = this.dateToIsoString(next15Days);

    for (const sch of schs) {
      if (sch.status === 'Cancelado') continue;
      const staff = staffM.get(sch.staffId);
      if (!staff) continue;

      for (const p of sch.periods) {
        if (p.startDate >= today && p.startDate <= next15DaysStr) {
          const daysUntil = Math.ceil((new Date(p.startDate + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / (1000 * 3600 * 24));
          notifs.push({
            id: `ntf-prox-${sch.id}-${p.id}`,
            title: `📅 Férias Próximas: ${staff.name}`,
            message: `O servidor ${staff.name} (${staff.role}) iniciará as férias em ${this.formatDisplayDate(p.startDate)} (${daysUntil} dia${daysUntil !== 1 ? 's' : ''}). Substituto: ${sch.legalSubstitute || 'Não informado'}.`,
            type: 'info',
            category: 'proximidade',
            date: today,
            read: false,
            staffId: staff.id,
            scheduleId: sch.id,
            actionText: 'Sincronizar no Google Calendar',
            actionType: 'sync_calendar',
          });
        }

        // Return from vacation reminder
        if (p.returnDate >= today && p.returnDate <= next15DaysStr && today >= p.startDate) {
          notifs.push({
            id: `ntf-ret-${sch.id}-${p.id}`,
            title: `🔔 Retorno Previsto: ${staff.name}`,
            message: `O servidor ${staff.name} retorna ao exercício regular de suas funções em ${this.formatDisplayDate(p.returnDate)}.`,
            type: 'info',
            category: 'proximidade',
            date: today,
            read: false,
            staffId: staff.id,
            scheduleId: sch.id,
          });
        }
      }

      // 3. Pending Homologation
      if (sch.status === 'Aguardando Homologação') {
        notifs.push({
          id: `ntf-homolog-${sch.id}`,
          title: `📝 Homologação Pendente: ${staff.name}`,
          message: `A escala anual de ${staff.name} (${staff.role}) aguarda assinatura e homologação da Direção Escolar.`,
          type: 'alert',
          category: 'homologacao',
          date: today,
          read: false,
          scheduleId: sch.id,
          actionText: 'Homologar Agora',
          actionType: 'homologate',
        });
      }
    }

    // 4. Google Calendar Integration Recommendation
    notifs.push({
      id: 'ntf-gcal-info',
      title: '🗓️ Integração com Google Calendar Ativa',
      message: 'Você pode sincronizar eventos individuais na sua agenda do Google com 1 clique ou baixar o arquivo .ics oficial da escola para importação completa.',
      type: 'success',
      category: 'google_calendar',
      date: today,
      read: true,
      actionText: 'Ver Ferramenta de Sincronização',
      actionType: 'sync_calendar',
    });

    this.notifications.set(notifs);
  }

  private getCurrentOperatorEmail(): string {
    return AuthService.getActiveSession()?.email || 'sistema@educacao.mg.gov.br';
  }

  private formatPeriodsSummary(periods: { order: number; startDate: string; endDate: string; days: number }[]): string {
    if (!periods || periods.length === 0) return 'Sem período';
    return periods
      .map((p) => `${p.order}º: ${this.formatDisplayDate(p.startDate)} a ${this.formatDisplayDate(p.endDate)} (${p.days}d)`)
      .join(' | ');
  }

  private saveToStorage(key: string, data: unknown): void {
    // Não persiste PII em localStorage no navegador sem autenticação
    if (typeof window === 'undefined' || !AuthService.getActiveSession()) return;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      console.warn('LocalStorage save failed:', e);
    }
  }
}

import crypto from 'node:crypto';
import {
  DbHomologationAudit,
  DbSchool,
  DbStaffMember,
  DbVacationPeriod,
  DbVacationSchedule,
  DbPayrollClosure,
  DipeOverviewResponse,
  SchoolConformityStatus,
  SchoolOverviewMatrixItem,
} from './schema.js';
import { getRuntimeSecret } from '../services/runtime-secret.js';
import {
  calculateVacationPeriod,
  formatDateToIso,
  getHolidaysForYear,
  isWorkingDay,
  parseDateBrOrIso,
} from '../../app/utils/vacation-calculator.js';

export const OFFICIAL_MUNICIPALITIES: string[] = [
  'Carangola', 'Espera Feliz', 'Divino', 'Tombos', 'Fervedouro', 'Alto Caparaó', 'Caparaó', 'Orizânia', 'Pedra Dourada', 'Caiana', 'Faria Lemos',
];

export const OFFICIAL_SCHOOLS_SEED_DATA: DbSchool[] = [
  // 1. ALTO CAPARAÓ (1 unidade)
  { id: 'esc-96792', code: '96792', name: 'EE Cel. Américo Vespúcio Carvalho', municipality: 'Alto Caparaó', director: 'Monik Gonçalves de Oliveira', sre: 'SRE Carangola', email: 'escola.96792@educacao.mg.gov.br' },

  // 2. CAIANA (1 unidade)
  { id: 'esc-96750', code: '96750', name: 'EE Prefeito Jayme Toledo', municipality: 'Caiana', director: 'Iasmin Aguiar Araújo', sre: 'SRE Carangola', email: 'escola.96750@educacao.mg.gov.br' },

  // 3. CAPARAÓ (1 unidade)
  { id: 'esc-96784', code: '96784', name: 'EE Professor Francisco Lentz', municipality: 'Caparaó', director: 'Valter Martins da Silva', sre: 'SRE Carangola', email: 'escola.96784@educacao.mg.gov.br' },

  // 4. CARANGOLA (8 unidades)
  { id: 'esc-96920', code: '96920', name: 'EE Benedito Valadares', municipality: 'Carangola', director: 'Rosângela Maria de Oliveira', sre: 'SRE Carangola', email: 'escola.96920@educacao.mg.gov.br' },
  { id: 'esc-96890', code: '96890', name: 'EE Dr. Jonas Faria Castro', municipality: 'Carangola', director: 'Vanusa Silva Cruz', sre: 'SRE Carangola', email: 'escola.96890@educacao.mg.gov.br' },
  { id: 'esc-97012', code: '97012', name: 'EE Emília Esteves Marques', municipality: 'Carangola', director: 'Maria Célia Marinho Dornelas', sre: 'SRE Carangola', email: 'escola.97012@educacao.mg.gov.br' },
  { id: 'esc-96938', code: '96938', name: 'EE João Belo de Oliveira', municipality: 'Carangola', director: 'Renato Torres Camilo', sre: 'SRE Carangola', email: 'escola.96938@educacao.mg.gov.br' },
  { id: 'esc-96971', code: '96971', name: 'EE Melo Viana', municipality: 'Carangola', director: 'Keyla de Oliveira Barcelos', sre: 'SRE Carangola', email: 'escola.96971@educacao.mg.gov.br' },
  { id: 'esc-97039', code: '97039', name: 'EE Nascimento Leal', municipality: 'Carangola', director: 'Fábio Pereira Nunes', sre: 'SRE Carangola', email: 'escola.97039@educacao.mg.gov.br' },
  { id: 'esc-97241', code: '97241', name: 'EE Pedro de Oliveira', municipality: 'Carangola', director: 'Bruno de Oliveira Carneiro', sre: 'SRE Carangola', email: 'escola.97241@educacao.mg.gov.br' },
  { id: 'esc-96806', code: '96806', name: 'EE Walton Batalha Lima', municipality: 'Carangola', director: 'Ana Amélia Rocha Nunes', sre: 'SRE Carangola', email: 'escola.96806@educacao.mg.gov.br' },

  // 5. DIVINO (4 unidades)
  { id: 'esc-97551', code: '97551', name: 'EE Dr. Pedro Paulo Neto', municipality: 'Divino', director: 'Renata de Souza Reis Costa', sre: 'SRE Carangola', email: 'escola.97551@educacao.mg.gov.br' },
  { id: 'esc-97519', code: '97519', name: 'EE Marly de Castro Lima', municipality: 'Divino', director: 'Sandra Aparecida Gomes de Carvalho Bastos', sre: 'SRE Carangola', email: 'escola.97519@educacao.mg.gov.br' },
  { id: 'esc-97578', code: '97578', name: 'EE Melo Viana', municipality: 'Divino', director: 'Quézia Verônica Rufino Marques', sre: 'SRE Carangola', email: 'escola.97578@educacao.mg.gov.br' },
  { id: 'esc-97632', code: '97632', name: 'EE Vereador José de Souza Gomes', municipality: 'Divino', director: 'Helton Rodrigues Pereira', sre: 'SRE Carangola', email: 'escola.97632@educacao.mg.gov.br' },

  // 6. ESPERA FELIZ (6 unidades)
  { id: 'esc-97683', code: '97683', name: 'EE Altivo Leopoldino de Souza', municipality: 'Espera Feliz', director: 'Adriana Muller Dimas e Souza', sre: 'SRE Carangola', email: 'escola.97683@educacao.mg.gov.br' },
  { id: 'esc-97675', code: '97675', name: 'EE Erênio de Souza Castro', municipality: 'Espera Feliz', director: 'Cintia Tereza Coelho Costa Verdeiro', sre: 'SRE Carangola', email: 'escola.97675@educacao.mg.gov.br' },
  { id: 'esc-97764', code: '97764', name: 'EE Fazenda Paraíso', municipality: 'Espera Feliz', director: 'Rosana Gomes Borges', sre: 'SRE Carangola', email: 'escola.97764@educacao.mg.gov.br' },
  { id: 'esc-97705', code: '97705', name: 'EE Interventor Júlio de Carvalho', municipality: 'Espera Feliz', director: 'Heuda Aparecida Coelho Costa', sre: 'SRE Carangola', email: 'escola.97705@educacao.mg.gov.br' },
  { id: 'esc-97713', code: '97713', name: 'EE Pedro Inácio Nogueira', municipality: 'Espera Feliz', director: 'Rodolfo Silva Guimarães', sre: 'SRE Carangola', email: 'escola.97713@educacao.mg.gov.br' },
  { id: 'esc-97721', code: '97721', name: 'EE São Sebastião', municipality: 'Espera Feliz', director: 'Alexandra L. C. dos Santos Moraes', sre: 'SRE Carangola', email: 'escola.97721@educacao.mg.gov.br' },

  // 7. FARIA LEMOS (1 unidade)
  { id: 'esc-98035', code: '98035', name: 'EE São Mateus', municipality: 'Faria Lemos', director: 'Juciane Damas Santos', sre: 'SRE Carangola', email: 'escola.98035@educacao.mg.gov.br' },

  // 8. FERVEDOURO (4 unidades)
  { id: 'esc-97250', code: '97250', name: 'EE Bom Jesus do Madeira', municipality: 'Fervedouro', director: 'Alexandre Medeiros Muniz', sre: 'SRE Carangola', email: 'escola.97250@educacao.mg.gov.br' },
  { id: 'esc-97179', code: '97179', name: 'EE Joaquim Bartholomeu Pedrosa', municipality: 'Fervedouro', director: 'Hermes Dias Barbosa', sre: 'SRE Carangola', email: 'escola.97179@educacao.mg.gov.br' },
  { id: 'esc-351148', code: '351148', name: 'EE Maria Rosa de Freitas', municipality: 'Fervedouro', director: 'Beatriz Aparecida Guimarães dos Santos Andrade', sre: 'SRE Carangola', email: 'escola.351148@educacao.mg.gov.br' },
  { id: 'esc-97292', code: '97292', name: 'EE São Pedro do Glória', municipality: 'Fervedouro', director: 'Mayra Pereira de Jesus', sre: 'SRE Carangola', email: 'escola.97292@educacao.mg.gov.br' },

  // 9. ORIZÂNIA (1 unidade)
  { id: 'esc-97641', code: '97641', name: 'EE Dos Dornelas', municipality: 'Orizânia', director: 'Roanita Henriques Ramos', sre: 'SRE Carangola', email: 'escola.97641@educacao.mg.gov.br' },

  // 10. PEDRA DOURADA (1 unidade)
  { id: 'esc-322652', code: '322652', name: 'EE Maria da Conceição Gonçalves Carrara', municipality: 'Pedra Dourada', director: 'Izabella Figueiredo de Almeida e Silva', sre: 'SRE Carangola', email: 'escola.322652@educacao.mg.gov.br' },

  // 11. TOMBOS (2 unidades)
  { id: 'esc-99546', code: '99546', name: 'EE Antônia Martins de Barros', municipality: 'Tombos', director: 'Juliana Medeiros Janeti Soares', sre: 'SRE Carangola', email: 'escola.99546@educacao.mg.gov.br' },
  { id: 'esc-99503', code: '99503', name: 'EE Ilka Campos Vargas', municipality: 'Tombos', director: 'Maisa Gallo Martins Guerra', sre: 'SRE Carangola', email: 'escola.99503@educacao.mg.gov.br' },
];

export const INITIAL_SCHOOLS: DbSchool[] = OFFICIAL_SCHOOLS_SEED_DATA;

class RelationalDatabaseStore {
  private schools = new Map<string, DbSchool>();
  private staffMembers = new Map<string, DbStaffMember>();
  private schedules = new Map<string, DbVacationSchedule>();
  private periods = new Map<string, DbVacationPeriod>();
  private audits = new Map<string, DbHomologationAudit[]>();
  private payrollClosures = new Map<string, DbPayrollClosure>();
  private consumedTokenJtis = new Set<string>();

  constructor() { this.seedDatabase(); }

  private seedDatabase(): void {
    for (const sc of INITIAL_SCHOOLS) this.schools.set(sc.id, { ...sc, createdAt: '2026-01-01T08:00:00Z', updatedAt: '2026-01-01T08:00:00Z' });
  }

  resolveSchoolId(identifier: string): string {
    if (this.schools.has(identifier)) return identifier;
    for (const sc of this.schools.values()) {
      if (sc.code === identifier || sc.id === identifier) {
        return sc.id;
      }
    }
    return identifier;
  }

  getAllSchools(): DbSchool[] {
    const list = Array.from(this.schools.values());
    return list.sort((a, b) => {
      const munCompare = a.municipality.localeCompare(b.municipality, 'pt-BR', { sensitivity: 'base' });
      if (munCompare !== 0) return munCompare;
      return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
    });
  }
  getSchoolById(id: string): DbSchool | undefined {
    const resolved = this.resolveSchoolId(id);
    return this.schools.get(resolved);
  }
  addSchool(school: DbSchool): void { this.schools.set(school.id, school); }

  getStaffBySchool(schoolId: string, year?: number): DbStaffMember[] {
    const resolved = this.resolveSchoolId(schoolId);
    return Array.from(this.staffMembers.values()).filter((s) => {
      if (s.schoolId !== resolved) return false;
      if (year !== undefined) {
        return (s.exerciseYear ?? 2027) === year;
      }
      return true;
    });
  }
  getStaffById(id: string): DbStaffMember | undefined { return this.staffMembers.get(id); }
  addStaffMember(staff: DbStaffMember): void {
    this.staffMembers.set(staff.id, {
      ...staff,
      exerciseYear: staff.exerciseYear ?? 2027,
    });
  }
  updateStaffMember(staff: DbStaffMember): void {
    const existing = this.staffMembers.get(staff.id);
    if (!existing) return;
    this.staffMembers.set(staff.id, {
      ...existing,
      name: staff.name ?? existing.name,
      masp: staff.masp ?? existing.masp,
      adm: staff.adm ?? existing.adm,
      email: staff.email ?? existing.email,
      role: staff.role ?? existing.role,
      cargoFormal: staff.cargoFormal ?? existing.cargoFormal,
      roleCategory: staff.roleCategory ?? existing.roleCategory,
      department: staff.department ?? existing.department,
      admissionDate: staff.admissionDate ?? existing.admissionDate,
      lastDischargeDate: staff.lastDischargeDate,
      contractType: staff.contractType ?? existing.contractType,
      phone: staff.phone,
      exerciseYear: staff.exerciseYear ?? existing.exerciseYear,
      updatedAt: new Date().toISOString(),
    });
  }
  deleteStaffMember(id: string): boolean {
    const deleted = this.staffMembers.delete(id);
    if (deleted) {
      for (const [schId, sch] of this.schedules.entries()) {
        if (sch.staffId === id) {
          this.schedules.delete(schId);
          for (const [pId, p] of this.periods.entries()) {
            if (p.scheduleId === schId) this.periods.delete(pId);
          }
        }
      }
    }
    return deleted;
  }

  getSchedulesBySchool(schoolId: string, year = 2027): DbVacationSchedule[] {
    const resolved = this.resolveSchoolId(schoolId);
    return Array.from(this.schedules.values()).filter((s) => s.schoolId === resolved && s.exerciseYear === year);
  }
  getScheduleById(id: string): DbVacationSchedule | undefined { return this.schedules.get(id); }
  addSchedule(schedule: DbVacationSchedule, periods?: DbVacationPeriod[]): void {
    const withVersion = { ...schedule, version: 1 };
    this.schedules.set(schedule.id, withVersion);
    if (periods) {
      for (const p of periods) {
        this.periods.set(p.id, p);
      }
    }
  }

  updateSchedule(scheduleId: string, updates: Partial<DbVacationSchedule>, clientVersion?: number): { success: boolean; schedule?: DbVacationSchedule; error?: string; errorCode?: string } {
    const existing = this.schedules.get(scheduleId);
    if (!existing) {
      return { success: false, error: 'Escala não encontrada.', errorCode: 'NOT_FOUND' };
    }
    const currentVersion = existing.version || 1;
    if (clientVersion !== undefined && clientVersion < currentVersion) {
      return {
        success: false,
        error: 'Conflito de concorrência otimista: Os dados foram atualizados por outro operador. Por favor, recarregue a página.',
        errorCode: 'OPTIMISTIC_CONCURRENCY_CONFLICT',
      };
    }

    const allowedUpdates: Partial<DbVacationSchedule> = {};
    if (updates.acquisitionPeriod !== undefined) allowedUpdates.acquisitionPeriod = updates.acquisitionPeriod;
    if (updates.exerciseYear !== undefined) allowedUpdates.exerciseYear = updates.exerciseYear;
    if (updates.fractionType !== undefined) allowedUpdates.fractionType = updates.fractionType;
    if (updates.totalDays !== undefined) allowedUpdates.totalDays = updates.totalDays;
    if (updates.observation !== undefined) allowedUpdates.observation = updates.observation;
    if (updates.status !== undefined && updates.status !== 'Homologado') {
      allowedUpdates.status = updates.status;
    }

    const updated: DbVacationSchedule = {
      ...existing,
      ...allowedUpdates,
      version: currentVersion + 1,
      updatedAt: new Date().toISOString(),
    };
    this.schedules.set(scheduleId, updated);
    return { success: true, schedule: updated };
  }

  deleteSchedule(scheduleId: string): boolean {
    const deleted = this.schedules.delete(scheduleId);
    if (deleted) {
      for (const [pId, p] of this.periods.entries()) {
        if (p.scheduleId === scheduleId) {
          this.periods.delete(pId);
        }
      }
    }
    return deleted;
  }

  addPeriod(period: DbVacationPeriod): void { this.periods.set(period.id, period); }
  getPeriodsByScheduleId(scheduleId: string): DbVacationPeriod[] {
    return Array.from(this.periods.values()).filter((p) => p.scheduleId === scheduleId);
  }

  isValidationTokenConsumed(jti: string): boolean {
    return this.consumedTokenJtis.has(jti);
  }

  consumeValidationToken(jti: string): boolean {
    if (!jti || this.consumedTokenJtis.has(jti)) {
      return false;
    }
    this.consumedTokenJtis.add(jti);
    return true;
  }

  getAuditBySchool(schoolId: string): DbHomologationAudit | undefined {
    const resolved = this.resolveSchoolId(schoolId);
    const list = this.audits.get(resolved);
    if (!list || list.length === 0) return undefined;
    return list[list.length - 1];
  }

  getAuditHistoryBySchool(schoolId: string): DbHomologationAudit[] {
    const resolved = this.resolveSchoolId(schoolId);
    return [...(this.audits.get(resolved) || [])];
  }

  clearSchoolData(schoolId: string): void {
    const resolved = this.resolveSchoolId(schoolId);
    for (const [id, s] of this.staffMembers.entries()) {
      if (s.schoolId === resolved) this.staffMembers.delete(id);
    }
    const schoolSchedules = Array.from(this.schedules.values()).filter((s) => s.schoolId === resolved);
    for (const sch of schoolSchedules) {
      this.schedules.delete(sch.id);
      for (const [pId, p] of this.periods.entries()) {
        if (p.scheduleId === sch.id) this.periods.delete(pId);
      }
    }
    this.audits.delete(resolved);
    for (const [cId, closure] of this.payrollClosures.entries()) {
      if (closure.schoolId === resolved) this.payrollClosures.delete(cId);
    }
  }

  resetDatabase(): void {
    this.schools.clear();
    this.staffMembers.clear();
    this.schedules.clear();
    this.periods.clear();
    this.audits.clear();
    this.payrollClosures.clear();
    this.consumedTokenJtis.clear();
    this.seedDatabase();
  }

  registerHomologation(audit: DbHomologationAudit, scheduleIds: string[]): void {
    const resolvedSchool = this.resolveSchoolId(audit.schoolId);
    const existingList = this.audits.get(resolvedSchool) || [];
    existingList.push({ ...audit, schoolId: resolvedSchool });
    this.audits.set(resolvedSchool, existingList);

    for (const id of scheduleIds) {
      const sch = this.schedules.get(id);
      if (sch && sch.schoolId === resolvedSchool) {
        sch.status = 'Homologado';
        sch.auditHash = audit.auditHash;
        sch.directorSignature = `ASSINATURA DIGITAL VALIDADA: ${audit.directorName} (MASP: ${audit.directorMasp}) - PROTOCOLO ${audit.auditHash.substring(0, 16).toUpperCase()}`;
        sch.updatedAt = audit.homologatedAt;
      }
    }
  }

  updateScheduleStatus(scheduleId: string, status: 'Rascunho' | 'Aguardando Homologação' | 'Homologado' | 'Em Gozo' | 'Concluído' | 'Cancelado', observation?: string): boolean {
    const sch = this.schedules.get(scheduleId);
    if (!sch) return false;
    sch.status = status;
    if (observation !== undefined) sch.observation = observation;
    sch.updatedAt = new Date().toISOString();
    return true;
  }

  getDipeRegionalOverview(exerciseYear = 2027, allowedSchoolIds?: string[] | null): DipeOverviewResponse {
    const allSchools = this.getAllSchools().filter(
      (sc) => !allowedSchoolIds || allowedSchoolIds.includes(sc.id)
    );
    let totalRegionalStaff = 0, totalHomologados = 0, totalAguardando = 0, totalRascunho = 0, totalEmGozo = 0, fullyHomologatedCount = 0;
    const schoolsMatrix: SchoolOverviewMatrixItem[] = [];

    for (const sc of allSchools) {
      const staffList = this.getStaffBySchool(sc.id, exerciseYear);
      const schoolSchedules = this.getSchedulesBySchool(sc.id, exerciseYear);
      let sHomologados = 0, sAguardando = 0, sRascunho = 0, sEmGozo = 0;

      for (const sch of schoolSchedules) {
        if (sch.status === 'Homologado') sHomologados++;
        else if (sch.status === 'Aguardando Homologação') sAguardando++;
        else if (sch.status === 'Rascunho') sRascunho++;
        else if (sch.status === 'Em Gozo') sEmGozo++;
      }
      const countStaff = staffList.length;
      totalRegionalStaff += countStaff;
      totalHomologados += sHomologados;
      totalAguardando += sAguardando;
      totalRascunho += sRascunho;
      totalEmGozo += sEmGozo;
      const percent = countStaff > 0 ? Math.min(100, Math.round((sHomologados / countStaff) * 100)) : 0;
      let statusGeral: SchoolConformityStatus = 'Sem Lançamentos';
      if (countStaff > 0 && percent >= 100) { statusGeral = '100% Homologado'; fullyHomologatedCount++; }
      else if (sHomologados > 0 || sAguardando > 0) statusGeral = 'Pendente de Homologação';
      else if (sRascunho > 0) statusGeral = 'Em Elaboração';
      
      const audit = this.getAuditBySchool(sc.id);
      schoolsMatrix.push({ schoolId: sc.id, name: sc.name, code: sc.code, municipality: sc.municipality, director: sc.director, email: sc.email, totalStaff: countStaff, homologados: sHomologados, aguardandoHomologacao: sAguardando, rascunho: sRascunho, emGozo: sEmGozo, percentHomologado: percent, statusGeral, lastAuditHash: audit?.auditHash, lastHomologatedAt: audit?.homologatedAt });
    }

    return {
      success: true,
      exerciseYear,
      regionalSre: 'SRE Carangola - DIPE',
      timestamp: new Date().toISOString(),
      summary: { totalSchools: allSchools.length, totalMunicipalities: OFFICIAL_MUNICIPALITIES.length, totalStaff: totalRegionalStaff, homologados: totalHomologados, aguardandoHomologacao: totalAguardando, rascunho: totalRascunho, emGozo: totalEmGozo, globalHomologationRate: totalRegionalStaff > 0 ? Math.round((totalHomologados / totalRegionalStaff) * 100) : 0, fullyHomologatedSchoolsCount: fullyHomologatedCount, pendingSchoolsCount: allSchools.length - fullyHomologatedCount },
      schoolsMatrix,
      municipalities: OFFICIAL_MUNICIPALITIES,
    };
  }

  getFractionationTermData(scheduleId: string) {
    const schedule = this.schedules.get(scheduleId);
    if (!schedule) return null;
    const periods = Array.from(this.periods.values()).filter(p => p.scheduleId === scheduleId);
    const staff = this.staffMembers.get(schedule.staffId);
    const school = this.schools.get(schedule.schoolId);
    if (!staff || !school) return null;
    return { schedule: { ...schedule, periods }, staff, school, isValid: periods.length === 2 && periods.every(p => p.days >= 10) };
  }

  validateFractionationStatus(scheduleId: string, options?: { acceptedConstitutionalThird?: boolean; observation?: string }): boolean {
    const schedule = this.schedules.get(scheduleId);
    if (!schedule) return false;
    schedule.status = 'Aguardando Homologação';
    if (options?.acceptedConstitutionalThird) {
      const extra = 'Aceite formal do 1/3 constitucional no 1º período registrado conforme Decreto nº 44.693/2007.';
      schedule.observation = schedule.observation ? `${schedule.observation} | ${extra}` : extra;
    }
    if (options?.observation) {
      schedule.observation = options.observation;
    }
    schedule.updatedAt = new Date().toISOString();
    return true;
  }

  getSchoolPayrollData(schoolId: string, year = 2027) {
    const resolved = this.resolveSchoolId(schoolId);
    const school = this.schools.get(resolved);
    const schedules = this.getSchedulesBySchool(resolved, year);
    const payrollData = schedules.map(sch => {
        const staff = this.staffMembers.get(sch.staffId);
        const periods = Array.from(this.periods.values()).filter(p => p.scheduleId === sch.id);
        return { ...sch, staff, periods };
    });
    return { school, payrollData };
  }

  homologatePayroll(schoolId: string, year: number, directorMasp: string): { success: boolean; hash?: string; error?: string; schoolId?: string; count?: number } {
    const targetId = this.resolveSchoolId(schoolId);
    const schedules = this.getSchedulesBySchool(targetId, year);
    if (schedules.length === 0) {
      return { success: false, error: `Nenhum agendamento encontrado para homologação no exercício ${year} da escola ${schoolId}.` };
    }
    if (schedules.some(s => s.status === 'Rascunho')) {
      const draftCount = schedules.filter(s => s.status === 'Rascunho').length;
      return { success: false, error: `Existem ${draftCount} agendamentos em rascunho pendentes de validação funcional.` };
    }
    const ineligible = schedules.filter(s => s.status !== 'Aguardando Homologação' && s.status !== 'Homologado');
    if (ineligible.length > 0) {
      return {
        success: false,
        error: `Existem ${ineligible.length} escalas com status não elegível (${ineligible.map(s => s.status).join(', ')}) para homologação.`,
      };
    }

    // Assinatura HMAC-SHA256 autenticada pela chave do servidor
    const sorted = [...schedules].sort((a, b) => a.id.localeCompare(b.id));
    const canonicalString = `${targetId}|${year}|${directorMasp}|${sorted.map(s => s.id).join(',')}`;
    const hash = crypto.createHmac('sha256', getRuntimeSecret()).update(canonicalString).digest('hex');

    // Update schedules
    for (const sch of schedules) {
      sch.status = 'Homologado';
      sch.auditHash = hash;
      sch.directorSignature = `ASSINATURA DIGITAL VALIDADA: Diretor(a) Escolar (MASP: ${directorMasp}) - PROTOCOLO ${hash.substring(0, 16).toUpperCase()}`;
      sch.updatedAt = new Date().toISOString();
    }

    // Persist closure & append audit history
    const now = new Date().toISOString();
    const closure: DbPayrollClosure = {
      id: `pay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      schoolId: targetId,
      exerciseYear: year,
      auditHash: hash,
      directorMasp,
      createdAt: now,
    };
    this.payrollClosures.set(closure.id, closure);

    const school = this.schools.get(targetId);
    this.registerHomologation(
      {
        id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        schoolId: targetId,
        exerciseYear: year,
        directorName: school?.director || 'Diretoria Escolar',
        directorMasp,
        auditHash: hash,
        schedulesCount: schedules.length,
        homologatedAt: now,
      },
      schedules.map((s) => s.id)
    );

    return { success: true, hash, schoolId: targetId, count: schedules.length };
  }

  /**
   * Rotina de Manutenção Automática e Expiração de Tokens (Janela jurídica de 72 horas)
   * Varre agendamentos em 'Rascunho' com tokens/solicitações enviadas há mais de 72 horas,
   * invalidando hashes temporários e registrando expiração para garantia jurídica da SEE/MG.
   */
  expireDraftTokensSweep(): { invalidatedCount: number; timestamp: string } {
    const seventyTwoHoursMs = 72 * 60 * 60 * 1000;
    const now = Date.now();
    let invalidatedCount = 0;

    for (const sch of this.schedules.values()) {
      if (sch.status === 'Rascunho') {
        const updatedAtTime = sch.updatedAt ? new Date(sch.updatedAt).getTime() : 0;
        const createdAtTime = sch.createdAt ? new Date(sch.createdAt).getTime() : 0;
        const referenceTime = Math.max(updatedAtTime, createdAtTime);

        // Se a escala está em rascunho com pendência há mais de 72 horas, invalida token temporário
        if (referenceTime > 0 && now - referenceTime > seventyTwoHoursMs) {
          sch.observation = `[TOKEN EXPIRADO - 72H] Link de validação funcional expirado automaticamente por decurso de prazo. Solicite novo envio junto à Direção Escolar.`;
          sch.auditHash = undefined;
          sch.updatedAt = new Date().toISOString();
          invalidatedCount++;
        }
      }
    }

    return {
      invalidatedCount,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Reprogramação de Férias Homologadas (Ciclo de Vida de Férias)
   * Suporta alteração com recálculo de dias úteis, trava de antecedência de 30 dias (alerta e prioridade de urgência)
   * e limite do exercício até 31/12.
   */
  rescheduleVacation(
    scheduleId: string,
    options: {
      periodNumber?: number;
      newStartDate: string;
      reason?: string;
      licenseType?: string;
    }
  ): {
    success: boolean;
    message: string;
    schedule?: DbVacationSchedule;
    period?: DbVacationPeriod;
    urgencyAlert?: boolean;
    warning?: string;
  } {
    const sch = this.schedules.get(scheduleId);
    if (!sch) {
      return { success: false, message: 'Agendamento de férias não encontrado.' };
    }

    if (sch.status !== 'Homologado' && sch.status !== 'Retificado') {
      return {
        success: false,
        message: `Apenas agendamentos homologados ou retificados podem ter remarcação solicitada. Status atual: ${sch.status}.`,
      };
    }

    const periods = Array.from(this.periods.values()).filter((p) => p.scheduleId === scheduleId);
    const targetPeriodNumber = options.periodNumber || 1;
    const targetPeriod = periods.find((p) => p.periodNumber === targetPeriodNumber) || periods[0];

    if (!targetPeriod) {
      return { success: false, message: 'Período de férias especificado não foi encontrado.' };
    }

    const isoStart = options.newStartDate.includes('/')
      ? (() => {
          const [d, m, y] = options.newStartDate.split('/');
          return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        })()
      : options.newStartDate;

    const startDateObj = new Date(isoStart + 'T00:00:00');
    if (isNaN(startDateObj.getTime())) {
      return { success: false, message: 'Data de início inválida.' };
    }

    // Trava de limite de exercício fiscal (até 31/12 do ano da escala)
    const exerciseLimit = new Date(`${sch.exerciseYear}-12-31T23:59:59`);
    if (startDateObj > exerciseLimit) {
      return {
        success: false,
        message: `Data de início (${isoStart}) ultrapassa o limite do exercício fiscal de ${sch.exerciseYear} (31/12/${sch.exerciseYear}).`,
      };
    }

    // Trava de 30 dias de antecedência (Memorando-Circular nº 20/2023 item 6.3)
    const now = new Date();
    const diffDays = Math.ceil((startDateObj.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    let isUrgent = false;
    let urgencyWarning: string | undefined;

    if (diffDays < 30) {
      isUrgent = true;
      urgencyWarning = `Atenção: A remarcação foi solicitada com ${diffDays} dias de antecedência (inferior ao prazo regulamentar de 30 dias previsto no Memorando-Circular nº 20/2023 item 6.3). A solicitação foi gravada com TAG DE URGÊNCIA/PRIORIDADE para deliberação extraordinária da DIPE / SRE Carangola.`;
    }

    // Recalcula dias úteis
    const calc = calcVacationWorkingDays(isoStart, targetPeriod.days);
    const oldStart = targetPeriod.startDate;

    targetPeriod.startDate = isoStart;
    targetPeriod.endDate = calc.endDate;
    targetPeriod.returnDate = calc.returnDate;

    sch.status = 'Retificado';
    sch.urgencyTag = isUrgent;
    sch.rescheduledFrom = oldStart;
    sch.rescheduledAt = new Date().toISOString();
    if (options.licenseType) {
      sch.licenseType = options.licenseType;
    }

    const reasonText = options.reason || 'Remarcação solicitada pela chefia imediata a bem do serviço público.';
    const licenseText = options.licenseType ? ` [Afastamento Prévio: ${options.licenseType}]` : '';
    const urgentText = isUrgent ? ' [PRIORIDADE/URGÊNCIA DIPE < 30 DIAS]' : '';

    sch.observation = sch.observation
      ? `${sch.observation} | Remarcação da fração ${targetPeriodNumber}: de ${oldStart} para ${isoStart}.${licenseText}${urgentText} Motivo: ${reasonText}`
      : `Remarcação da fração ${targetPeriodNumber}: de ${oldStart} para ${isoStart}.${licenseText}${urgentText} Motivo: ${reasonText}`;

    sch.updatedAt = new Date().toISOString();

    return {
      success: true,
      message: `Período reprogramado com sucesso (${isoStart} a ${calc.endDate}, retorno em ${calc.returnDate}).`,
      schedule: sch,
      period: targetPeriod,
      urgencyAlert: isUrgent,
      warning: urgencyWarning,
    };
  }

  /**
   * Inclusão de Escala Extemporânea com Validação de Carência de 11 Meses
   * Status inicial: 'Aguardando Homologação Ad-Hoc'
   * Gera hash SHA-256 de mutação isolado sem quebrar o lote consolidado da escola.
   */
  addExtemporaneousSchedule(data: {
    staffId: string;
    schoolId: string;
    period1StartDate: string;
    period1Days: number;
    period2StartDate?: string;
    period2Days?: number;
    reason?: string;
    exerciseYear?: number;
  }): {
    success: boolean;
    message: string;
    schedule?: DbVacationSchedule;
    adhocHash?: string;
    warning?: string;
  } {
    const targetSchoolId = this.resolveSchoolId(data.schoolId);
    const staff = this.staffMembers.get(data.staffId);
    if (!staff) {
      return { success: false, message: 'Servidor não localizado no sistema.' };
    }

    const year = data.exerciseYear || 2027;
    const isoStart1 = data.period1StartDate.includes('/')
      ? (() => {
          const [d, m, y] = data.period1StartDate.split('/');
          return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        })()
      : data.period1StartDate;

    // Validação de Carência de 11 Meses (Efetivo exercício desde a admissão ou última dispensa)
    const baseDateStr = staff.lastDischargeDate || staff.admissionDate;
    const baseDate = new Date(baseDateStr + 'T00:00:00');
    const vacationStartDate = new Date(isoStart1 + 'T00:00:00');

    const monthsDiff =
      (vacationStartDate.getFullYear() - baseDate.getFullYear()) * 12 +
      (vacationStartDate.getMonth() - baseDate.getMonth()) +
      (vacationStartDate.getDate() >= baseDate.getDate() ? 0 : -1);

    let carenciaWarning: string | undefined;
    if (monthsDiff < 11) {
      carenciaWarning = `Alerta de Carência: O servidor possui ${monthsDiff} meses de efetivo exercício até ${isoStart1} (mínimo regulamentar de 11 meses exigido pelo Memorando-Circular nº 20/2023/SEE/ALNP). A escala ad-hoc necessita de análise especial da DIPE.`;
    }

    const scheduleId = `sch-adhoc-${Date.now()}`;
    const totalDays = data.period1Days + (data.period2Days || 0);

    // Hash SHA-256 isolado de mutação para trilha de auditoria ad-hoc
    const canonicalString = `ADHOC:${scheduleId}:${staff.masp}:${targetSchoolId}:${year}:${isoStart1}:${Date.now()}`;
    const adhocHash = crypto.createHash('sha256').update(canonicalString).digest('hex');

    const fractionType =
      totalDays === 25 && data.period2Days ? 'fracionado_15_10' : 'integral_25';

    const newSchedule: DbVacationSchedule = {
      id: scheduleId,
      staffId: data.staffId,
      schoolId: targetSchoolId,
      adm: staff.adm || 1,
      acquisitionPeriod: `${year - 1}/${year}`,
      exerciseYear: year,
      fractionType,
      totalDays,
      status: 'Aguardando Homologação Ad-Hoc',
      isExtemporaneous: true,
      adhocHash,
      observation: `[INCLUSÃO EXTEMPORÂNEA AD-HOC] Motivo: ${data.reason || 'Direito adquirido no exercício superveniente à taxação anual.'} | Hash de Mutação: ${adhocHash.substring(0, 16).toUpperCase()}${carenciaWarning ? ` | ${carenciaWarning}` : ''}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Período 1
    const calc1 = calcVacationWorkingDays(isoStart1, data.period1Days);
    const p1: DbVacationPeriod = {
      id: `prd-1-${Date.now()}`,
      scheduleId,
      periodNumber: 1,
      startDate: isoStart1,
      endDate: calc1.endDate,
      returnDate: calc1.returnDate,
      days: data.period1Days,
      isSyncedGoogleCalendar: false,
      createdAt: new Date().toISOString(),
    };

    this.schedules.set(scheduleId, newSchedule);
    this.periods.set(p1.id, p1);

    // Período 2 se houver
    if (data.period2StartDate && data.period2Days && data.period2Days > 0) {
      const isoStart2 = data.period2StartDate.includes('/')
        ? (() => {
            const [d, m, y] = data.period2StartDate.split('/');
            return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
          })()
        : data.period2StartDate;

      const calc2 = calcVacationWorkingDays(isoStart2, data.period2Days);
      const p2: DbVacationPeriod = {
        id: `prd-2-${Date.now() + 1}`,
        scheduleId,
        periodNumber: 2,
        startDate: isoStart2,
        endDate: calc2.endDate,
        returnDate: calc2.returnDate,
        days: data.period2Days,
        isSyncedGoogleCalendar: false,
        createdAt: new Date().toISOString(),
      };
      this.periods.set(p2.id, p2);
    }

    return {
      success: true,
      message: `Escala extemporânea cadastrada com sucesso! Protocolo Ad-Hoc: ${adhocHash.substring(0, 16).toUpperCase()}`,
      schedule: newSchedule,
      adhocHash,
      warning: carenciaWarning,
    };
  }

  /**
   * MÓDULO DE INTERRUPÇÃO EXCEPCIONAL DE FÉRIAS REGULAMENTARES (SEE/MG)
   * Fundamentação: Orientação de Serviço SEPLAG/SCAP nº 10/2014, Item 3.1;
   * Memorando-Circular nº 20/2023/SEE/ALNP; Lei Estadual nº 869/1952.
   *
   * 1. PARTO PREMATURO (PREMATURE_BIRTH):
   *    - Interrompe IMEDIATAMENTE a fruição a contar do dia do parto.
   *    - Inicia a licença-maternidade de 180 dias.
   *    - O saldo residual de dias úteis é reprogramado para gozo logo após o término da licença.
   *
   * 2. LICENÇA SAÚDE EM CURSO (HEALTH_LEAVE):
   *    - VEDAÇÃO LEGAL EXPRESSA E ABSOLUTA!
   *    - Sickness during vacation does NOT interrupt or suspend vacation.
   *    - O afastamento médico só passa a contar a partir do primeiro dia útil após o fim das férias.
   */
  interruptVacation(
    scheduleId: string,
    options: {
      periodNumber?: number;
      interruptionDate: string; // YYYY-MM-DD
      reason: 'PREMATURE_BIRTH' | 'HEALTH_LEAVE' | 'EX_OFFICIO_CALL';
      maternityDays?: number; // Padrão 180 dias
      justification?: string;
    }
  ): {
    success: boolean;
    message: string;
    blockedByLaw?: boolean;
    legalArticle?: string;
    schedule?: DbVacationSchedule;
    period?: DbVacationPeriod;
    residualSchedule?: DbVacationSchedule;
    consumedDays?: number;
    remainingDays?: number;
    maternityStartDate?: string;
    maternityEndDate?: string;
    residualStartDate?: string;
  } {
    const sch = this.schedules.get(scheduleId);
    if (!sch) {
      return { success: false, message: 'Agendamento de férias não localizado.' };
    }

    if (sch.status === 'Interrompido por Licença' || sch.residualScheduleId) {
      return {
        success: false,
        message: 'Esta escala já foi interrompida anteriormente e já possui saldo residual gerado.',
      };
    }

    const periods = this.getPeriodsByScheduleId(scheduleId);
    if (periods.length === 0) {
      return { success: false, message: 'Nenhuma fração de férias localizada para este agendamento.' };
    }

    // Identifica o período alvo (pelo número do período ou pela data de interrupção dentro do intervalo)
    let targetPeriod: DbVacationPeriod | undefined;
    if (options.periodNumber) {
      targetPeriod = periods.find((p) => p.periodNumber === options.periodNumber);
    }
    if (!targetPeriod) {
      targetPeriod = periods.find(
        (p) => options.interruptionDate >= p.startDate && options.interruptionDate <= p.endDate
      );
    }
    if (!targetPeriod) {
      targetPeriod = periods[0];
    }

    // REGRA 1: VEDAÇÃO DE INTERRUPÇÃO POR LICENÇA SAÚDE EM CURSO (OS SEPLAG/SCAP 10/2014)
    if (options.reason === 'HEALTH_LEAVE') {
      const legalBlockMsg =
        `VEDAÇÃO LEGAL EXPRESSA (OS SEPLAG/SCAP nº 10/2014, Item 3.1 & Mem.-Circ. nº 20/2023/SEE/ALNP): ` +
        `O adoecimento do servidor durante o gozo de férias regulamentares NÃO suspende nem interrompe a fruição em curso. ` +
        `A licença para tratamento de saúde requerida somente produzirá efeitos a partir do primeiro dia útil subsequente ` +
        `ao término regular da fração (a partir de ${targetPeriod.returnDate}). O registro foi anotado no prontuário sem interrupção da escala.`;

      sch.observation = sch.observation
        ? `${sch.observation} | [AVISO LEGAL LTS] Tentativa de interrupção por LTS em ${options.interruptionDate} indeferida nos termos da OS SEPLAG/SCAP nº 10/2014. Efeitos a partir de ${targetPeriod.returnDate}.`
        : `[AVISO LEGAL LTS] Tentativa de interrupção por LTS em ${options.interruptionDate} indeferida nos termos da OS SEPLAG/SCAP nº 10/2014. Efeitos a partir de ${targetPeriod.returnDate}.`;

      return {
        success: false,
        blockedByLaw: true,
        legalArticle: 'Orientação de Serviço SEPLAG/SCAP nº 10/2014 (Item 3.1) e Memorando-Circular nº 20/2023/SEE/ALNP',
        message: legalBlockMsg,
        schedule: sch,
        period: targetPeriod,
      };
    }

    // REGRA 2: INTERRUPÇÃO POR PARTO PREMATURO (PREMATURE_BIRTH) OU CONVOCAÇÃO EX-OFFICIO
    if (options.reason === 'PREMATURE_BIRTH' || options.reason === 'EX_OFFICIO_CALL') {
      const isPremature = options.reason === 'PREMATURE_BIRTH';
      const interruptionIso = options.interruptionDate;
      const parsedInterruption = parseDateBrOrIso(interruptionIso);
      if (isNaN(parsedInterruption.getTime())) {
        return { success: false, message: 'Data de interrupção inválida.' };
      }

      // Cálculo de dias consumidos até a data da interrupção
      let consumedDays = 0;
      if (interruptionIso <= targetPeriod.startDate) {
        consumedDays = 0;
      } else {
        const dayBefore = subtractCalendarDays(interruptionIso, 1);
        consumedDays = countWorkingDaysBetween(targetPeriod.startDate, dayBefore);
      }

      const remainingDays = Math.max(0, targetPeriod.days - consumedDays);
      if (remainingDays === 0) {
        return {
          success: false,
          message: 'O período de férias já foi integralmente usufruído na data informada.',
        };
      }

      // Atualiza fração original
      targetPeriod.status = 'Interrompido';
      targetPeriod.interruptionDate = interruptionIso;
      targetPeriod.interruptedDaysConsumed = consumedDays;
      targetPeriod.interruptedDaysRemaining = remainingDays;

      // Atualiza escala
      sch.status = 'Interrompido por Licença';
      sch.interruptionDate = interruptionIso;
      sch.interruptionReason = options.reason;
      sch.interruptedDaysConsumed = consumedDays;
      sch.interruptedDaysRemaining = remainingDays;

      let maternityStartDate: string | undefined;
      let maternityEndDate: string | undefined;
      let residualStartDate = '';

      if (isPremature) {
        const mDays = options.maternityDays || 180;
        maternityStartDate = interruptionIso;
        maternityEndDate = addCalendarDays(interruptionIso, mDays - 1);
        // O primeiro dia útil subsequente ao fim dos 180 dias
        residualStartDate = getNextWorkingDay(maternityEndDate);
      } else {
        residualStartDate = getNextWorkingDay(interruptionIso);
      }

      const calcRes = calcVacationWorkingDays(residualStartDate, remainingDays);

      // Gera agendamento residual homologado para garantir fruição imediata do saldo
      const residualId = `sch-res-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const residualSchedule: DbVacationSchedule = {
        id: residualId,
        staffId: sch.staffId,
        schoolId: sch.schoolId,
        adm: sch.adm,
        acquisitionPeriod: sch.acquisitionPeriod,
        exerciseYear: sch.exerciseYear,
        fractionType: 'integral_25',
        totalDays: remainingDays,
        status: 'Homologado',
        isExtemporaneous: true,
        observation: isPremature
          ? `[RESÍDUO DE FÉRIAS APÓS LICENÇA-MATERNIDADE - PARTO PREMATURO] Interrupção legal da escala ${sch.id} em ${interruptionIso}. Dias consumidos: ${consumedDays}; Saldo a usufruir: ${remainingDays} dias úteis. Fruição programada após licença de 180 dias (término em ${maternityEndDate}): início em ${residualStartDate} e retorno em ${calcRes.returnDate}.`
          : `[RESÍDUO DE FÉRIAS - CONVOCAÇÃO EX-OFFICIO] Saldo de ${remainingDays} dias úteis remanescentes da escala ${sch.id}. Início: ${residualStartDate}, Retorno: ${calcRes.returnDate}.`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const residualPeriod: DbVacationPeriod = {
        id: `prd-res-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        scheduleId: residualId,
        periodNumber: 1,
        startDate: residualStartDate,
        endDate: calcRes.endDate,
        returnDate: calcRes.returnDate,
        days: remainingDays,
        isSyncedGoogleCalendar: false,
        createdAt: new Date().toISOString(),
      };

      sch.residualScheduleId = residualId;
      const reasonTag = isPremature
        ? `[INTERROMPIDO] Parto prematuro em ${interruptionIso}. Consumidos: ${consumedDays} dias úteis; ${remainingDays} dias úteis transferidos para protocolo residual ${residualId}.`
        : `[INTERROMPIDO - CONVOCAÇÃO EX-OFFICIO] Convocação formal em ${interruptionIso}. Consumidos: ${consumedDays} dias úteis; ${remainingDays} dias úteis transferidos para protocolo residual ${residualId}.`;
      sch.observation = sch.observation ? `${sch.observation} | ${reasonTag}` : reasonTag;
      sch.updatedAt = new Date().toISOString();

      this.schedules.set(residualId, residualSchedule);
      this.periods.set(residualPeriod.id, residualPeriod);

      return {
        success: true,
        message: isPremature
          ? `Férias interrompidas com sucesso por Parto Prematuro em ${interruptionIso}. Licença-maternidade iniciada (180 dias até ${maternityEndDate}). Saldo residual de ${remainingDays} dias úteis programado automaticamente para ${residualStartDate} a ${calcRes.endDate}.`
          : `Férias interrompidas por convocação ex-officio em ${interruptionIso}. Saldo residual de ${remainingDays} dias úteis reprogramado para ${residualStartDate} a ${calcRes.endDate}.`,
        schedule: sch,
        period: targetPeriod,
        residualSchedule,
        consumedDays,
        remainingDays,
        maternityStartDate,
        maternityEndDate,
        residualStartDate,
      };
    }

    return { success: false, message: 'Motivo de interrupção inválido.' };
  }

  /**
   * ACÚMULO EXCEPCIONAL DE FÉRIAS (TRANSPOSIÇÃO DO ANO CIVIL / VIRADA DE ANO)
   * Fundamentação: Lei nº 869/1952, art. 154 e Memorando-Circular nº 20/2023/SEE/ALNP.
   *
   * Regras:
   * 1. Trava de Exceção Legal: Afastamento contínuo (LTS ou Maternidade) que atravesse 31/12
   *    permite o transporte automático do saldo para o ano seguinte.
   * 2. Regra de Não-Interferência: O saldo acumulado é usufruído isoladamente, NÃO abatendo
   *    nem colidindo com os 25 dias úteis regulamentares do ano vigente (que continuam com
   *    direito a fracionamento regular em até 2 períodos).
   */
  carryoverVacationAcrossYears(
    scheduleId: string,
    options: {
      targetYear: number;
      reason: 'HEALTH_LEAVE' | 'MATERNITY_LEAVE';
      licenseEndDate: string; // YYYY-MM-DD
      preferredStartDate?: string;
    }
  ): {
    success: boolean;
    message: string;
    originalSchedule?: DbVacationSchedule;
    carryoverSchedule?: DbVacationSchedule;
    carriedWorkingDays?: number;
    ruleOfNonInterferenceEnforced?: boolean;
  } {
    const sch = this.schedules.get(scheduleId);
    if (!sch) {
      return { success: false, message: 'Agendamento de férias de origem não localizado.' };
    }

    if (options.targetYear <= sch.exerciseYear || options.targetYear > sch.exerciseYear + 2) {
      return {
        success: false,
        message: `O ano de destino (${options.targetYear}) deve ser estritamente posterior ao ano de exercício de origem (${sch.exerciseYear}) e dentro do limite máximo bienal.`,
      };
    }

    const parsedLicenseEnd = parseDateBrOrIso(options.licenseEndDate);
    if (isNaN(parsedLicenseEnd.getTime())) {
      return {
        success: false,
        message: 'Data de término da licença inválida para acúmulo excepcional.',
      };
    }

    // Guarda de idempotência: evita acúmulo duplicado para a mesma escala/ano
    const existingCarryover = Array.from(this.schedules.values()).find(
      (s) =>
        s.staffId === sch.staffId &&
        s.isExceptionalCarryover === true &&
        s.originalYear === sch.exerciseYear &&
        s.exerciseYear === options.targetYear &&
        s.status !== 'Cancelado'
    );
    if (existingCarryover || (sch.status === 'Concluído' && sch.observation?.includes('[ACÚMULO EXCEPCIONAL]'))) {
      return {
        success: false,
        message: 'O acúmulo excepcional para esta escala e exercício de destino já foi registrado anteriormente.',
      };
    }

    // Calcula os dias a acumular: usa saldo remanescente se interrompido ou total de dias não usufruídos
    let daysToCarry = sch.interruptedDaysRemaining || 0;
    if (!daysToCarry || daysToCarry <= 0) {
      const periods = this.getPeriodsByScheduleId(scheduleId);
      const unexercised = periods.filter((p) => p.status !== 'Concluído');
      daysToCarry = unexercised.reduce((sum, p) => sum + p.days, 0);
    }
    if (daysToCarry <= 0) {
      return {
        success: false,
        message: 'Não há saldo de dias úteis não usufruídos disponível para transporte.',
      };
    }

    // Determina a data de início no novo exercício fiscal
    let startDate = options.preferredStartDate;
    if (!startDate || !startDate.startsWith(`${options.targetYear}-`)) {
      startDate = getNextWorkingDay(options.licenseEndDate);
      // Se a data do retorno da licença ainda for do ano anterior, joga para o 1º dia útil do targetYear
      if (!startDate.startsWith(`${options.targetYear}-`)) {
        startDate = getNextWorkingDay(`${options.targetYear}-01-01`);
      }
    }

    const calc = calcVacationWorkingDays(startDate, daysToCarry);
    const carryoverId = `sch-carryover-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    const carryoverSchedule: DbVacationSchedule = {
      id: carryoverId,
      staffId: sch.staffId,
      schoolId: sch.schoolId,
      adm: sch.adm,
      acquisitionPeriod: sch.acquisitionPeriod,
      exerciseYear: options.targetYear,
      fractionType: 'integral_25',
      totalDays: daysToCarry,
      status: 'Homologado',
      isExceptionalCarryover: true,
      carryoverReason: options.reason,
      originalYear: sch.exerciseYear,
      previousYearBalanceWorkingDays: daysToCarry,
      observation:
        `[ACÚMULO EXCEPCIONAL - ART. 154 LEI 869/1952 & MEM. 20/2023] Transporte excepcional de ${daysToCarry} dias úteis ` +
        `do exercício ${sch.exerciseYear} para o ano ${options.targetYear} por motivo de ${options.reason === 'MATERNITY_LEAVE' ? 'Licença-Maternidade' : 'Licença Saúde (LTS)'} ` +
        `que ultrapassou o encerramento do ano civil (31/12). Fruição: ${startDate} a ${calc.endDate} (retorno em ${calc.returnDate}). ` +
        `REGRA DE NÃO-INTERFERÊNCIA: Este saldo não consome nem abate os 25 dias úteis regulamentares devidos no exercício ${options.targetYear}.`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const carryoverPeriod: DbVacationPeriod = {
      id: `prd-carryover-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      scheduleId: carryoverId,
      periodNumber: 1,
      startDate,
      endDate: calc.endDate,
      returnDate: calc.returnDate,
      days: daysToCarry,
      status: 'Programado',
      isCarryoverPeriod: true,
      isSyncedGoogleCalendar: false,
      createdAt: new Date().toISOString(),
    };

    sch.observation = sch.observation
      ? `${sch.observation} | [ACÚMULO EXCEPCIONAL] Saldo de ${daysToCarry} dias úteis transferido para o exercício ${options.targetYear} (Protocolo: ${carryoverId}).`
      : `[ACÚMULO EXCEPCIONAL] Saldo de ${daysToCarry} dias úteis transferido para o exercício ${options.targetYear} (Protocolo: ${carryoverId}).`;
    sch.status = 'Concluído';
    sch.updatedAt = new Date().toISOString();

    this.schedules.set(carryoverId, carryoverSchedule);
    this.periods.set(carryoverPeriod.id, carryoverPeriod);

    return {
      success: true,
      message:
        `Acúmulo excepcional aprovado nos termos do Art. 154 da Lei nº 869/1952 e Mem.-Circ. 20/2023. ` +
        `Saldo de ${daysToCarry} dias úteis transportado para ${options.targetYear} em protocolo isolado (${startDate} a ${calc.endDate}). ` +
        `O servidor mantém intacto o direito aos 25 dias úteis do exercício ${options.targetYear}.`,
      originalSchedule: sch,
      carryoverSchedule,
      carriedWorkingDays: daysToCarry,
      ruleOfNonInterferenceEnforced: true,
    };
  }

  /**
   * Auditoria de Saldo Regulamentar e Regra de Não-Interferência (SEE/MG)
   * Retorna os dias disponíveis no exercício fiscal separando cota regular de acúmulos excepcionais.
   */
  getStaffAvailableWorkingDays(
    staffId: string,
    year: number
  ): {
    regularEntitlement: number;
    regularScheduledDays: number;
    regularRemainingDays: number;
    exceptionalCarryoverDays: number;
    totalAvailableToSchedule: number;
    carryoverSchedules: DbVacationSchedule[];
  } {
    const allSchedules = Array.from(this.schedules.values()).filter(
      (s) => s.staffId === staffId && s.exerciseYear === year && s.status !== 'Cancelado'
    );

    const regularSchedules = allSchedules.filter((s) => !s.isExceptionalCarryover);
    const carryoverSchedules = allSchedules.filter((s) => s.isExceptionalCarryover === true);

    const regularScheduledDays = regularSchedules.reduce((sum, s) => sum + s.totalDays, 0);
    const regularEntitlement = 25; // Regulamentar SEE/MG
    const regularRemainingDays = Math.max(0, regularEntitlement - regularScheduledDays);

    const exceptionalCarryoverDays = carryoverSchedules.reduce((sum, s) => sum + s.totalDays, 0);

    return {
      regularEntitlement,
      regularScheduledDays,
      regularRemainingDays,
      exceptionalCarryoverDays,
      totalAvailableToSchedule: regularRemainingDays + exceptionalCarryoverDays,
      carryoverSchedules,
    };
  }
}

// Helpers delegando para a fonte única do calendário de dias úteis e feriados (fixos + móveis)
function isWorkingDayDate(d: Date): boolean {
  if (isNaN(d.getTime())) return false;
  return isWorkingDay(d, getHolidaysForYear(d.getFullYear()));
}

function formatIsoDate(dt: Date): string {
  return formatDateToIso(dt);
}

function countWorkingDaysBetween(startDateStr: string, endDateStr: string): number {
  if (startDateStr > endDateStr) return 0;
  const cur = parseDateBrOrIso(startDateStr);
  const end = parseDateBrOrIso(endDateStr);
  if (isNaN(cur.getTime()) || isNaN(end.getTime())) return 0;
  let count = 0;
  while (cur <= end) {
    if (isWorkingDayDate(cur)) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function addCalendarDays(isoDate: string, days: number): string {
  const dt = parseDateBrOrIso(isoDate);
  if (isNaN(dt.getTime())) return '';
  dt.setDate(dt.getDate() + days);
  return formatIsoDate(dt);
}

function subtractCalendarDays(isoDate: string, days: number): string {
  const dt = parseDateBrOrIso(isoDate);
  if (isNaN(dt.getTime())) return '';
  dt.setDate(dt.getDate() - days);
  return formatIsoDate(dt);
}

function getNextWorkingDay(dateStr: string): string {
  const cur = parseDateBrOrIso(dateStr);
  if (isNaN(cur.getTime())) return '';
  cur.setDate(cur.getDate() + 1);
  while (!isWorkingDayDate(cur)) {
    cur.setDate(cur.getDate() + 1);
  }
  return formatIsoDate(cur);
}

function calcVacationWorkingDays(startDateStr: string, workingDays: number): { endDate: string; returnDate: string } {
  const start = parseDateBrOrIso(startDateStr);
  if (isNaN(start.getTime())) return { endDate: '', returnDate: '' };
  const res = calculateVacationPeriod(startDateStr, workingDays, getHolidaysForYear(start.getFullYear()));
  return { endDate: res.endDate, returnDate: res.returnDate };
}

export const dbStore = new RelationalDatabaseStore();


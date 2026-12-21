/**
 * ESQUEMA DE BANCO DE DADOS RELACIONAL TIPADO (TypeScript)
 * SGEF - Sistema de Gestão de Escala de Férias Regulamentares
 * SRE Carangola / DIPE - SEE/MG
 *
 * Embasamento: Lei Estadual nº 869/1952, Lei nº 23.750/2020 e Mem.-Circ. nº 20/2023/SEE/ALNP
 */

export type ContractType = 'Efetivo' | 'Designado/Convocado Temporário';

export type VacationScheduleStatus = 
  | 'Rascunho' 
  | 'Aguardando Homologação' 
  | 'Homologado' 
  | 'Em Gozo' 
  | 'Concluído' 
  | 'Cancelado'
  | 'Retificado'
  | 'Aguardando Homologação Ad-Hoc'
  | 'Interrompido por Licença';

export type VacationFractionType = 
  | 'integral_25' 
  | 'fracionado_10_15' 
  | 'fracionado_15_10' 
  | 'fracionado_12_13';

// 1. Tabela: schools
export interface DbSchool {
  id: string; // PK
  name: string;
  code: string; // INEP / SEE (Unique)
  sre: string;
  municipality: string;
  director: string;
  email: string;
  createdAt?: string;
  updatedAt?: string;
}

// 2. Tabela: staff_members
export interface DbStaffMember {
  id: string; // PK
  masp: string; // Indexed
  name: string;
  adm: number;
  email: string;
  role: string;
  cargoFormal: string; // Ex: ATBD1/A, ASBD1/A, SEC-ESC, ANE-SRE
  roleCategory: 'Administrativo' | 'Apoio' | 'Gestão' | 'SRE Regional' | string;
  department: string;
  schoolId: string; // FK -> schools.id (ON DELETE RESTRICT)
  admissionDate: string; // YYYY-MM-DD
  lastDischargeDate?: string; // YYYY-MM-DD (Última exoneração/dispensa funcional)
  contractType: ContractType;
  phone?: string;
  exerciseYear?: number;
  sourceStaffId?: string;
  createdAt?: string;
  updatedAt?: string;
}

// 3. Tabela: vacation_schedules
export interface DbVacationSchedule {
  id: string; // PK
  staffId: string; // FK -> staff_members.id (ON DELETE RESTRICT)
  schoolId: string; // FK -> schools.id (ON DELETE RESTRICT)
  adm: number;
  acquisitionPeriod: string; // Ex: '2026/2027'
  exerciseYear: number; // Ex: 2027
  fractionType: VacationFractionType;
  totalDays: number; // 25 dias úteis padrão
  status: VacationScheduleStatus; // Indexed
  observation?: string;
  auditHash?: string; // SHA-256 seal
  directorSignature?: string;
  isExtemporaneous?: boolean;
  urgencyTag?: boolean;
  rescheduledFrom?: string;
  rescheduledAt?: string;
  licenseType?: string;
  adhocHash?: string;
  // Módulo de Interrupção e Acúmulo Excepcional
  isExceptionalCarryover?: boolean;
  carryoverReason?: 'HEALTH_LEAVE' | 'MATERNITY_LEAVE';
  originalYear?: number;
  previousYearBalanceWorkingDays?: number;
  interruptionDate?: string;
  interruptionReason?: 'PREMATURE_BIRTH' | 'HEALTH_LEAVE_BLOCKED' | 'EX_OFFICIO_CALL';
  interruptedDaysConsumed?: number;
  interruptedDaysRemaining?: number;
  residualScheduleId?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

// 4. Tabela: vacation_periods
export interface DbVacationPeriod {
  id: string; // PK
  scheduleId: string; // FK -> vacation_schedules.id (ON DELETE CASCADE)
  periodNumber: 1 | 2;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  returnDate: string; // YYYY-MM-DD
  days: number; // 10 a 25 dias
  status?: 'Programado' | 'Em Gozo' | 'Concluído' | 'Cancelado' | 'Interrompido';
  isSyncedGoogleCalendar: boolean;
  interruptionDate?: string;
  interruptedDaysConsumed?: number;
  interruptedDaysRemaining?: number;
  isCarryoverPeriod?: boolean;
  createdAt?: string;
}

// 5. Tabela: homologation_audits
export interface DbHomologationAudit {
  id: string; // PK
  schoolId: string; // FK -> schools.id
  exerciseYear: number;
  directorName: string;
  directorMasp: string;
  auditHash: string; // SHA-256 unique
  schedulesCount: number;
  homologatedAt: string;
}

// --------------------------------------------------------------------------
// DTOs e Tipos para a API do Painel Regional da DIPE (Passo 2)
// --------------------------------------------------------------------------

export type SchoolConformityStatus = 
  | '100% Homologado' 
  | 'Pendente de Homologação' 
  | 'Em Elaboração' 
  | 'Sem Lançamentos';

export interface SchoolOverviewMatrixItem {
  schoolId: string;
  name: string;
  code: string;
  municipality: string;
  director: string;
  email: string;
  totalStaff: number;
  homologados: number;
  aguardandoHomologacao: number;
  rascunho: number;
  emGozo: number;
  percentHomologado: number;
  statusGeral: SchoolConformityStatus;
  lastAuditHash?: string;
  lastHomologatedAt?: string;
}

export interface DipeMacroSummary {
  totalSchools: number;
  totalMunicipalities: number;
  totalStaff: number;
  homologados: number;
  aguardandoHomologacao: number;
  rascunho: number;
  emGozo: number;
  globalHomologationRate: number; // % global de homologação regional
  fullyHomologatedSchoolsCount: number;
  pendingSchoolsCount: number;
}

export interface DipeOverviewResponse {
  success: boolean;
  exerciseYear: number;
  regionalSre: string;
  timestamp: string;
  summary: DipeMacroSummary;
  schoolsMatrix: SchoolOverviewMatrixItem[];
  municipalities: string[];
}

export interface FractionationTermResponse {
  schoolName: string;
  municipality: string;
  staffName: string;
  masp: string;
  cargoFormal: string;
  exerciseYear: number;
  fractions: {
    order: number;
    days: number;
    startDate: string; // DD/MM/AAAA
    endDate: string; // DD/MM/AAAA
  }[];
}

export interface DbPayrollClosure {
  id: string; // PK
  schoolId: string; // FK -> schools.id
  exerciseYear: number;
  auditHash: string; // SHA-256
  directorMasp: string;
  createdAt: string;
}

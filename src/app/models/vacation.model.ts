export interface School {
  id: string; // Identificador interno slug/código (ex: esc-97012)
  name: string; // Nome oficial da Escola Estadual com prefixo "EE"
  code: string; // Código oficial SEE/INEP
  sre: string; // "SRE Carangola"
  municipality: string; // Município sede na circunscrição da SRE Carangola
  director: string; // Nome completo do(a) Diretor(a) titular
  email: string; // E-mail institucional da escola (escola.codigo@educacao.mg.gov.br)
}

export type AdministrativeRoleType =
  | 'ATB' // Assistente Técnico de Educação Básica
  | 'ASB' // Auxiliar de Serviços de Educação Básica
  | 'Secretário de Escola' // Gestão da Secretaria Escolar
  | 'ANE' // Analista Educacional (SRE / DIPE)
  | 'ASE' // Assistente da Educação (SRE / DIPE)
  | 'TDE' // Técnico da Educação (SRE / DIPE)
  | 'DIPE - Gestão Regional';

export type AdministrativeCategory = 'Administrativo' | 'Apoio' | 'Gestão';

export interface StaffMember {
  id: string;
  masp: string; // Ex: 1.234.567-8
  name: string;
  adm?: string; // Ex: '01', '02', '03'
  email: string;
  role: string; // ATB, ASB, Secretário de Escola, ANE, ASE, TDE
  cargoFormal?: string; // Ex: ATBD1/A, ASBD1/A, SEC-ESC, ANE-SRE
  roleCategory: AdministrativeCategory;
  department: 'Secretaria Escolar' | 'Apoio Operacional' | 'Diretoria / Gestão' | 'DIPE / SRE' | string;
  schoolId: string;
  admissionDate: string; // Data de admissão/início de exercício no cargo administrativo
  contractStartDate?: string; // Data de início do contrato vigência (Designados)
  contractEndDate?: string;   // Data de término previsto do contrato (Lei 23.750/2020)
  contractNumber?: string;    // Número do contrato administrativo
  lastDischargeDate?: string; // Data de exoneração/dispensa (para contagem de lapso temporal)
  contractType: 'Efetivo' | 'Designado / Convocado'; // Efetivo ou Lei 23.750/2020
  isProrogation?: boolean; // Contrato de prorrogação (permite gozo no ano subsequente até contractEndDate)
  phone?: string;
  exerciseYear?: number; // Exercício fiscal ao qual este registro cadastral pertence (isolamento por ano)
  sourceStaffId?: string; // Referência opcional ao cadastro de origem na Virada de Ano
}

/**
 * Fracionamento de Férias Regulamentares do Quadro Administrativo (SEE-MG)
 * Embasamento: Memorando-Circular nº 20/2023/SEE/ALNP e OS SCAP nº 10/2014
 * - Regra Geral: 25 dias úteis regulamentares (TOTAL_WORKING_DAYS = 25)
 * - Trava: Máximo de 2 períodos; nenhuma fração inferior a 10 dias úteis.
 */
export type VacationFractionType =
  | 'integral_25' // 25 dias úteis contínuos
  | 'fracionado_10_15' // 1º período: 10 dias úteis | 2º período: 15 dias úteis
  | 'fracionado_15_10' // 1º período: 15 dias úteis | 2º período: 10 dias úteis
  | 'fracionado_12_13' // 1º período: 12 dias úteis | 2º período: 13 dias úteis
  | 'personalizado' // Acúmulo excepcional / fracionamento customizado (p1 + p2 = 25) / resíduo de interrupção
  | 'saldo_remanescente';

export interface VacationPeriod {
  id: string;
  order: number; // 1, 2, 3
  days: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  returnDate: string; // YYYY-MM-DD
  status: 'Programado' | 'Em Gozo' | 'Concluído' | 'Cancelado' | 'Interrompido';
  calendarSynced?: boolean;
  interruptionDate?: string;
  interruptedDaysConsumed?: number;
  interruptedDaysRemaining?: number;
  isCarryoverPeriod?: boolean;
}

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

export interface VacationSchedule {
  id: string;
  staffId: string;
  schoolId: string;
  adm?: string; // Ex: '01', '02'
  acquisitionPeriod: string; // Ex: 2025/2026 ou 2026/2027
  exerciseYear: number; // Ex: 2026, 2027
  fractionType: VacationFractionType;
  totalDays: number;
  periods: VacationPeriod[];
  legalSubstitute?: string; // Substituto eventual
  substituteMasp?: string;
  observation?: string;
  statusMessage?: string; // Ex: 'REGULAR' ou 'SOBREPOSIÇÃO DETECTADA'
  status: VacationScheduleStatus;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  auditHash?: string; // SHA-256 de auditoria gerado na homologação escolar
  directorSignature?: string; // Assinatura digital/eletrônica do Diretor Escolar
  calendarSyncedAll?: boolean;
  isExtemporaneous?: boolean;
  urgencyTag?: boolean;
  rescheduledFrom?: string;
  rescheduledAt?: string;
  licenseType?: string;
  adhocHash?: string;
  sisapImplementedDate?: string; // Data de implementação no SISAP registrada pelo Taxador
  sisapObservation?: string;     // Observação do Taxador sobre o SISAP
  // Módulo de Interrupção e Acúmulo Excepcional (SEE/MG)
  isExceptionalCarryover?: boolean;
  carryoverReason?: 'HEALTH_LEAVE' | 'MATERNITY_LEAVE';
  originalYear?: number;
  previousYearBalanceWorkingDays?: number;
  interruptionDate?: string;
  interruptionReason?: 'PREMATURE_BIRTH' | 'HEALTH_LEAVE_BLOCKED' | 'EX_OFFICIO_CALL';
  interruptedDaysConsumed?: number;
  interruptedDaysRemaining?: number;
  residualScheduleId?: string;
  previousPeriodsSnapshot?: VacationPeriod[];
  adjustmentJustification?: string;
  changeLog?: VacationHistoryEntry[];
}

export interface VacationHistoryEntry {
  id: string;
  action: 'CRIACAO' | 'ALTERACAO_SOLICITADA' | 'HOMOLOGADA_DIPE' | 'REJEITADA' | 'EXCECAO_LICENCA';
  timestamp: string; // ISO string
  operatorEmail: string;
  previousSchedule?: string;
  newSchedule: string;
  justification: string;
}

export const TOTAL_WORKING_DAYS = 25;

export interface VacationConflict {
  id: string;
  staffA: StaffMember;
  staffB: StaffMember;
  department: string;
  overlapStart: string;
  overlapEnd: string;
  schoolId: string;
  description: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'alert' | 'success';
  category: 'proximidade' | 'conflito' | 'homologacao' | 'google_calendar';
  date: string;
  read: boolean;
  staffId?: string;
  scheduleId?: string;
  actionText?: string;
  actionType?: 'view_schedule' | 'sync_calendar' | 'homologate';
}

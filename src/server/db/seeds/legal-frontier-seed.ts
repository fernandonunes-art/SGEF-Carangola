/**
 * SCRIPT DE SEED DE DADOS DE FRONTEIRA LEGAL (MOCK DATA FACTORIES)
 * SGEF - Sistema de Gestão de Escala de Férias Regulamentares
 * SRE Carangola / DIPE - SEE/MG
 * 
 * Legislação e Atos Normativos Aplicados:
 * - Lei Estadual nº 869/1952 (Estatuto dos Servidores Públicos Civis de MG)
 * - Lei Estadual nº 23.750/2020 (Contratação por Tempo Determinado no Estado de MG)
 * - Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis, até 2 frações e piso de 10 dias úteis)
 * - Orientação de Serviço SEPLAG/SCAP nº 10/2014 (Quebra de vínculo por lapso de 1 dia e reinício da carência de 11 meses)
 * 
 * Escola Alvo: EE Emília Esteves Marques (Carangola - Código 97012)
 */

import { pathToFileURL } from 'node:url';
import { dbStore } from '../store.js';
import {
  DbSchool,
  DbStaffMember,
  DbVacationSchedule,
  DbVacationPeriod,
} from '../schema.js';

export const TARGET_SCHOOL_97012: DbSchool = {
  id: 'esc-97012',
  name: 'EE Emília Esteves Marques',
  code: '97012',
  email: 'escola.97012@educacao.mg.gov.br',
  sre: 'SRE Carangola - DIPE',
  municipality: 'Carangola',
  director: 'Profª. Vânia Maria Faria',
};

/**
 * SERVIDOR A (Caso Feliz - Efetivo):
 * MASP válido, cargo ATBD1/A, admissão antiga (2018-02-01),
 * Escala de 25 dias úteis dividida perfeitamente em 15 dias (1ª fração) e 10 dias (2ª fração).
 */
export const SERVIDOR_A_HAPPY_PATH: DbStaffMember = {
  id: 'stf-97012-servidor-a',
  masp: '1048293-1',
  name: 'Carlos Alberto Fagundes (Servidor A - Efetivo)',
  adm: 1,
  email: 'carlos.fagundes@educacao.mg.gov.br',
  role: 'Assistente Técnico de Educação Básica (ATB)',
  cargoFormal: 'ATBD1/A',
  roleCategory: 'Administrativo',
  department: 'Secretaria Escolar',
  schoolId: TARGET_SCHOOL_97012.id,
  admissionDate: '2018-02-01',
  contractType: 'Efetivo',
  phone: '(32) 98844-3321',
};

export const SCHEDULE_SERVIDOR_A: DbVacationSchedule = {
  id: 'sch-97012-servidor-a',
  staffId: SERVIDOR_A_HAPPY_PATH.id,
  schoolId: TARGET_SCHOOL_97012.id,
  adm: 1,
  acquisitionPeriod: '2026/2027',
  exerciseYear: 2027,
  fractionType: 'fracionado_15_10',
  totalDays: 25,
  status: 'Rascunho', // Pronto para validação via token ou formulário
  observation: 'Opção por fracionamento nos termos do Decreto 44.693/2007 e Mem.-Circ. 20/2023.',
  createdAt: '2026-10-01T08:00:00Z',
  updatedAt: '2026-10-01T08:00:00Z',
};

export const PERIODS_SERVIDOR_A: DbVacationPeriod[] = [
  {
    id: 'prd-97012-a-1',
    scheduleId: SCHEDULE_SERVIDOR_A.id,
    periodNumber: 1,
    startDate: '2027-06-01',
    endDate: '2027-06-19',
    returnDate: '2027-06-21',
    days: 15,
    isSyncedGoogleCalendar: false,
    createdAt: '2026-10-01T08:00:00Z',
  },
  {
    id: 'prd-97012-a-2',
    scheduleId: SCHEDULE_SERVIDOR_A.id,
    periodNumber: 2,
    startDate: '2027-10-01',
    endDate: '2027-10-15',
    returnDate: '2027-10-18',
    days: 10,
    isSyncedGoogleCalendar: false,
    createdAt: '2026-10-01T08:00:00Z',
  },
];

/**
 * SERVIDOR B (Quebra de Vínculo - Contratado Lei 23.750):
 * MASP válido, cargo ASBD1/A, dispensa em 31/12/2025 e nova admissão em 02/01/2026 (lapso de 1 dia).
 * O lapso de 1 dia acarreta a perda do histórico prévio e reset da carência para 11 meses (SEPLAG 10/2014).
 * Tentativa de gozo em Outubro/2026 (<11 meses de exercício) deve ser BLOQUEADA.
 */
export const SERVIDOR_B_BOND_BREAK: DbStaffMember = {
  id: 'stf-97012-servidor-b',
  masp: '1394821-4',
  name: 'Mariana Silva Ferreira (Servidor B - Contratada Lei 23.750)',
  adm: 1,
  email: 'mariana.ferreira@educacao.mg.gov.br',
  role: 'Auxiliar de Serviços de Educação Básica (ASB)',
  cargoFormal: 'ASBD1/A',
  roleCategory: 'Administrativo',
  department: 'Serviços Gerais e Apoio',
  schoolId: TARGET_SCHOOL_97012.id,
  admissionDate: '2026-01-02',
  lastDischargeDate: '2025-12-31', // Lapso de 1 dia configurado (01/01 sem vínculo)
  contractType: 'Designado/Convocado Temporário',
  phone: '(32) 99123-4567',
};

export const SCHEDULE_SERVIDOR_B_INVALID_GRACE: DbVacationSchedule = {
  id: 'sch-97012-servidor-b',
  staffId: SERVIDOR_B_BOND_BREAK.id,
  schoolId: TARGET_SCHOOL_97012.id,
  adm: 1,
  acquisitionPeriod: '2026/2026',
  exerciseYear: 2026,
  fractionType: 'integral_25',
  totalDays: 25,
  status: 'Rascunho',
  observation: 'BLOQUEIO PREVISTO: Servidora com readmissão em 02/01/2026 após lapso de 1 dia. Carência incompleta.',
  createdAt: '2026-10-01T09:00:00Z',
  updatedAt: '2026-10-01T09:00:00Z',
};

export const PERIODS_SERVIDOR_B: DbVacationPeriod[] = [
  {
    id: 'prd-97012-b-1',
    scheduleId: SCHEDULE_SERVIDOR_B_INVALID_GRACE.id,
    periodNumber: 1,
    startDate: '2026-10-15', // Menos de 11 meses (apenas 9 meses e 13 dias)
    endDate: '2026-11-19',
    returnDate: '2026-11-20',
    days: 25,
    isSyncedGoogleCalendar: false,
    createdAt: '2026-10-01T09:00:00Z',
  },
];

/**
 * SERVIDOR C (Início Inválido):
 * MASP válido, cargo ATBD1/A (Quadro Administrativo), agendado para o ano de exercício corrente (2026),
 * mas iniciando erroneamente em 02/01 do ano civil seguinte (2027),
 * violando a regra de início obrigatório até 31 de dezembro (Art. 2º Mem. 20/2023).
 */
export const SERVIDOR_C_INVALID_START: DbStaffMember = {
  id: 'stf-97012-servidor-c',
  masp: '1182734-8',
  name: 'Roberto Silveira Santos (Servidor C - Início Inválido)',
  adm: 1,
  email: 'roberto.santos@educacao.mg.gov.br',
  role: 'Assistente Técnico de Educação Básica (ATB)',
  cargoFormal: 'ATBD1/A',
  roleCategory: 'Administrativo',
  department: 'Secretaria Escolar',
  schoolId: TARGET_SCHOOL_97012.id,
  admissionDate: '2015-03-01',
  contractType: 'Efetivo',
  phone: '(32) 98765-4321',
};

export const SCHEDULE_SERVIDOR_C_INVALID_YEAR: DbVacationSchedule = {
  id: 'sch-97012-servidor-c',
  staffId: SERVIDOR_C_INVALID_START.id,
  schoolId: TARGET_SCHOOL_97012.id,
  adm: 1,
  acquisitionPeriod: '2025/2026',
  exerciseYear: 2026,
  fractionType: 'fracionado_10_15',
  totalDays: 25,
  status: 'Rascunho',
  observation: 'BLOQUEIO PREVISTO: Escala de 2026 iniciando erroneamente em 02/01/2027.',
  createdAt: '2026-10-01T10:00:00Z',
  updatedAt: '2026-10-01T10:00:00Z',
};

export const PERIODS_SERVIDOR_C: DbVacationPeriod[] = [
  {
    id: 'prd-97012-c-1',
    scheduleId: SCHEDULE_SERVIDOR_C_INVALID_YEAR.id,
    periodNumber: 1,
    startDate: '2027-01-02', // Erro legal: ano civil subsequente para exercício de 2026
    endDate: '2027-01-15',
    returnDate: '2027-01-18',
    days: 10,
    isSyncedGoogleCalendar: false,
    createdAt: '2026-10-01T10:00:00Z',
  },
  {
    id: 'prd-97012-c-2',
    scheduleId: SCHEDULE_SERVIDOR_C_INVALID_YEAR.id,
    periodNumber: 2,
    startDate: '2027-07-05',
    endDate: '2027-07-23',
    returnDate: '2027-07-26',
    days: 15,
    isSyncedGoogleCalendar: false,
    createdAt: '2026-10-01T10:00:00Z',
  },
];

export interface LegalFrontierSeedSummary {
  school: DbSchool;
  staff: DbStaffMember[];
  schedules: DbVacationSchedule[];
  periods: DbVacationPeriod[];
  timestamp: string;
}

/**
 * Função executável de semeadura na base de dados relacional
 */
export function seedLegalFrontierData(store = dbStore): LegalFrontierSeedSummary {
  // Garante que a escola alvo existe no banco
  store.addSchool(TARGET_SCHOOL_97012);

  // Limpa lançamentos prévios da escola para garantir idempotência dos testes
  store.clearSchoolData(TARGET_SCHOOL_97012.id);

  // 1. Cadastra os 3 Servidores
  store.addStaffMember(SERVIDOR_A_HAPPY_PATH);
  store.addStaffMember(SERVIDOR_B_BOND_BREAK);
  store.addStaffMember(SERVIDOR_C_INVALID_START);

  // 2. Cadastra as Escalas e Frações
  store.addSchedule(SCHEDULE_SERVIDOR_A, PERIODS_SERVIDOR_A);
  store.addSchedule(SCHEDULE_SERVIDOR_B_INVALID_GRACE, PERIODS_SERVIDOR_B);
  store.addSchedule(SCHEDULE_SERVIDOR_C_INVALID_YEAR, PERIODS_SERVIDOR_C);

  const summary: LegalFrontierSeedSummary = {
    school: TARGET_SCHOOL_97012,
    staff: [SERVIDOR_A_HAPPY_PATH, SERVIDOR_B_BOND_BREAK, SERVIDOR_C_INVALID_START],
    schedules: [SCHEDULE_SERVIDOR_A, SCHEDULE_SERVIDOR_B_INVALID_GRACE, SCHEDULE_SERVIDOR_C_INVALID_YEAR],
    periods: [...PERIODS_SERVIDOR_A, ...PERIODS_SERVIDOR_B, ...PERIODS_SERVIDOR_C],
    timestamp: new Date().toISOString(),
  };

  return summary;
}

// Execução direta via CLI (Ex: npx tsx src/server/db/seeds/legal-frontier-seed.ts)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = seedLegalFrontierData(dbStore);
  console.log('------------------------------------------------------------');
  console.log('✓ SEED DE FRONTEIRA LEGAL EXECUTADO COM SUCESSO (SRE CARANGOLA)');
  console.log(`Unidade Escolar: ${result.school.name} (Código: ${result.school.code})`);
  console.log(`Servidores Cadastrados: ${result.staff.length}`);
  console.log(`Escalas Injetadas: ${result.schedules.length}`);
  console.log(`Frações Registradas: ${result.periods.length}`);
  console.log('------------------------------------------------------------');
}

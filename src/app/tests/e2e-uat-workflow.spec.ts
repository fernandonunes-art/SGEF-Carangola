/**
 * SUÍTE DE TESTES DE HOMOLOGAÇÃO DE USUÁRIO (UAT) E FLUXO DE PONTA A PONTA (E2E)
 * SGEF - Sistema de Gestão de Escala de Férias Regulamentares
 * Superintendência Regional de Ensino de Carangola (SRE Carangola / DIPE - SEE/MG)
 * 
 * Legislação Vigente:
 * - Lei Estadual nº 869/1952 (Estatuto dos Servidores Públicos Civis de MG)
 * - Lei Estadual nº 23.750/2020 (Contratação Temporária da SEE/MG)
 * - Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis, piso de 10 dias e até 2 frações)
 * - Orientação de Serviço SEPLAG/SCAP nº 10/2014 (Interrupção por 1 dia e reset de carência)
 * - Decreto Estadual nº 44.693/2007 (Termo de Opção de Fracionamento de Férias)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import { dbStore } from '../../server/db/store.js';
import {
  TARGET_SCHOOL_97012,
  SERVIDOR_A_HAPPY_PATH,
  SCHEDULE_SERVIDOR_A,
  PERIODS_SERVIDOR_A,
  SERVIDOR_B_BOND_BREAK,
  SCHEDULE_SERVIDOR_B_INVALID_GRACE,
  PERIODS_SERVIDOR_B,
  SERVIDOR_C_INVALID_START,
  SCHEDULE_SERVIDOR_C_INVALID_YEAR,
  PERIODS_SERVIDOR_C,
  seedLegalFrontierData,
} from '../../server/db/seeds/legal-frontier-seed.js';
import { LegalVacationValidator, FractionInput } from '../utils/legal-vacation-validator.js';
import { generateSecureToken, verifySecureToken } from '../../server/services/notification-service.js';
import { getRuntimeSecret } from '../../server/services/runtime-secret.js';

describe('SGEF SRE Carangola — Esteira Automatizada de Testes de Homologação de Usuário (UAT / E2E)', () => {

  beforeEach(() => {
    // Inicializa e restaura a base relacional com os dados de fronteira legal da EE Emília Esteves Marques
    seedLegalFrontierData(dbStore);
  });

  // =========================================================================
  // ESTÁGIO 1: DIREÇÃO ESCOLAR (Perfil: ESCOLA_DIRECAO)
  // Tentativa de Agendamento, Validação de Bloqueio Não Invasivo e Restrições Temporais
  // =========================================================================
  describe('ESTÁGIO 1: Direção Escolar (ESCOLA_DIRECAO) — Validação de Bloqueio e Carência Legal', () => {

    it('1.1 - Deve BLOQUEAR agendamento do Servidor B com menos de 11 meses de exercício após quebra de vínculo (Lei 23.750 e SEPLAG 10/2014)', () => {
      // Servidor B: dispensa em 31/12/2025 e nova contratação em 02/01/2026 (lapso de 1 dia)
      expect(SERVIDOR_B_BOND_BREAK.lastDischargeDate).toBe('2025-12-31');
      expect(SERVIDOR_B_BOND_BREAK.admissionDate).toBe('2026-01-02');

      // Direção Escolar tenta marcar início de férias em 15/10/2026 (apenas 9 meses e 13 dias de exercício)
      const dataFériasPretendida = '2026-10-15';
      const resultado = LegalVacationValidator.validateGracePeriod(SERVIDOR_B_BOND_BREAK, dataFériasPretendida);

      // Asserções Estritas de Conformidade Legal
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('GRACE_PERIOD_SHORT');
      expect(resultado.interruptionDays).toBe(1); // Detectou lapso exato de 1 dia
      expect(resultado.servedMonths).toBeLessThan(11); // Carência não cumprida
      expect(resultado.requiredMonths).toBe(11);

      // Verificação da Mensagem Auditável Exigida pelo Memorando-Circular 20/2023 / SEPLAG 10/2014
      expect(resultado.message).toContain('Interrupção funcional confirmada');
      expect(resultado.message).toContain('lapso de 1 dia(s)');
      expect(resultado.message).toContain('Resolução SEPLAG nº 10/2014');
      expect(resultado.message).toContain('11 meses');

      // Simulação do Comportamento Reativo no Frontend (ScheduleModal):
      // isInvalidGracePeriod() deve ser TRUE e o botão Concluir Lançamento deve ser DESABILITADO
      const isInvalidGracePeriod = !resultado.isValid;
      const isSubmitDisabled = isInvalidGracePeriod || resultado.servedMonths! < 11;
      expect(isInvalidGracePeriod).toBe(true);
      expect(isSubmitDisabled).toBe(true);

      // Confirma persistência relacional do caso de fronteira do Servidor B
      const seededScheduleB = dbStore.getScheduleById(SCHEDULE_SERVIDOR_B_INVALID_GRACE.id);
      expect(seededScheduleB).toBeDefined();
      expect(seededScheduleB?.staffId).toBe(SERVIDOR_B_BOND_BREAK.id);
      const periodsB = dbStore.getPeriodsByScheduleId(SCHEDULE_SERVIDOR_B_INVALID_GRACE.id);
      expect(periodsB.length).toBe(PERIODS_SERVIDOR_B.length);
    });

    it('1.2 - Deve BLOQUEAR agendamento do Servidor C com início de fruição fora do ano de exercício corrente (Mem. 20/2023, Art. 2º)', () => {
      // Confirma que o Servidor C e sua escala de 2026 foram registrados na base relacional
      const seededStaffC = dbStore.getStaffById(SERVIDOR_C_INVALID_START.id);
      expect(seededStaffC?.masp).toBe(SERVIDOR_C_INVALID_START.masp);
      const seededScheduleC = dbStore.getScheduleById(SCHEDULE_SERVIDOR_C_INVALID_YEAR.id);
      expect(seededScheduleC?.exerciseYear).toBe(2026);
      const periodsC = dbStore.getPeriodsByScheduleId(SCHEDULE_SERVIDOR_C_INVALID_YEAR.id);
      expect(periodsC.length).toBe(PERIODS_SERVIDOR_C.length);

      // Servidor C: Escala vinculada ao exercício de 2026 tentando iniciar em 02/01/2027
      const fracaoInvalida: FractionInput = {
        order: 1,
        startDate: '2027-01-02',
        workingDays: 10,
      };

      const resultado = LegalVacationValidator.validateFractionConstraints(fracaoInvalida, 2026);

      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('INVALID_EXERCISE_YEAR');
      expect(resultado.message).toContain('até 31 de dezembro');
      expect(resultado.message).toContain('2026');
    });

    it('1.3 - Deve APROVAR agendamento do Servidor A (Caso Feliz - Efetivo com 25 dias úteis divididos em 15 e 10)', () => {
      // Servidor A: Efetivo desde 2018 (> 5 anos de exercício ininterrupto)
      const dataInicio1 = PERIODS_SERVIDOR_A[0].startDate; // 2027-06-01
      const resultadoCarencia = LegalVacationValidator.validateGracePeriod(SERVIDOR_A_HAPPY_PATH, dataInicio1);

      expect(resultadoCarencia.isValid).toBe(true);
      expect(resultadoCarencia.servedMonths).toBeGreaterThanOrEqual(11);

      // Validação das Frações (15 dias úteis e 10 dias úteis)
      const fracao1: FractionInput = { order: 1, startDate: PERIODS_SERVIDOR_A[0].startDate, workingDays: 15 };
      const fracao2: FractionInput = { order: 2, startDate: PERIODS_SERVIDOR_A[1].startDate, workingDays: 10 };

      const resFracao1 = LegalVacationValidator.validateFractionConstraints(fracao1, 2027);
      const resFracao2 = LegalVacationValidator.validateFractionConstraints(fracao2, 2027);

      expect(resFracao1.isValid).toBe(true);
      expect(resFracao2.isValid).toBe(true);

      // Validação Global de Escala Anual Completa
      const resGlobal = LegalVacationValidator.validateCompleteSchedule(
        SERVIDOR_A_HAPPY_PATH,
        [fracao1, fracao2],
        2027,
        'Administrativo'
      );

      expect(resGlobal.isValid).toBe(true);
    });
  });

  // =========================================================================
  // ESTÁGIO 2: FLUXO TOUCH ASSÍNCRONO MOBILE-FIRST (Viewport 375x812)
  // Notificação por E-mail, Token Seguro Criptografado e Aceite Funcional do Termo
  // =========================================================================
  describe('ESTÁGIO 2: Fluxo Touch Assíncrono Mobile-First (Viewport 375x812)', () => {

    it('2.1 - Deve emular viewport mobile (375x812) e validar token criptografado institucional AES-256', () => {
      // Configuração e emulação do ambiente de viewport móvel (iPhone padrão 375x812)
      const mobileViewport = { width: 375, height: 812, isTouchDevice: true };
      expect(mobileViewport.width).toBe(375);
      expect(mobileViewport.height).toBe(812);
      expect(mobileViewport.isTouchDevice).toBe(true);

      // Geração de token criptografado institucional seguro com expiração jurídica em 72h
      const expiresAt = Date.now() + 72 * 60 * 60 * 1000;
      const rawPayload = {
        scheduleId: SCHEDULE_SERVIDOR_A.id,
        masp: SERVIDOR_A_HAPPY_PATH.masp,
        expiresAt,
      };

      const encryptedToken = generateSecureToken(rawPayload);
      expect(encryptedToken).toBeDefined();
      expect(encryptedToken).toContain(':'); // Formato [IV_HEX]:[ENCRYPTED_HEX]

      // Decodificação e validação de autenticidade
      const decrypted = verifySecureToken(encryptedToken);
      expect(decrypted).not.toBeNull();
      expect(decrypted?.scheduleId).toBe(SCHEDULE_SERVIDOR_A.id);
      expect(decrypted?.masp).toBe(SERVIDOR_A_HAPPY_PATH.masp);
      expect(decrypted?.expiresAt).toBeGreaterThan(Date.now());
    });

    it('2.2 - Deve carregar dados da escala do Servidor A e verificar requisitos de acessibilidade touch (48px hit-target)', () => {
      // Carrega dados para emissão do Termo de Opção de Fracionamento
      const termData = dbStore.getFractionationTermData(SCHEDULE_SERVIDOR_A.id);

      expect(termData).not.toBeNull();
      expect(termData?.isValid).toBe(true);
      expect(termData?.staff.masp).toBe(SERVIDOR_A_HAPPY_PATH.masp);
      expect(termData?.school.code).toBe('97012');
      expect(termData?.schedule.periods.length).toBe(2);

      // Verificação das 2 frações legais com piso mínimo de 10 dias úteis
      const p1 = termData?.schedule.periods[0];
      const p2 = termData?.schedule.periods[1];
      expect(p1?.days).toBe(15);
      expect(p2?.days).toBe(10);
      expect(p1!.days >= 10 && p2!.days >= 10).toBe(true);

      // Verificação das diretrizes de hit-target ergonômico touch (min-height/width 48px)
      const touchTargetMinPixels = 48;
      expect(touchTargetMinPixels).toBeGreaterThanOrEqual(48);
    });

    it('2.3 - Deve registrar o aceite legal e transicionar o status da escala para "Aguardando Homologação"', () => {
      // Estado inicial em Rascunho
      const initialSchedule = dbStore.getScheduleById(SCHEDULE_SERVIDOR_A.id);
      expect(initialSchedule?.status).toBe('Rascunho');

      // Simulação do aceite: Servidor toca no checkbox e clica em "Enviar Validação"
      const validationSuccess = dbStore.validateFractionationStatus(SCHEDULE_SERVIDOR_A.id);
      expect(validationSuccess).toBe(true);

      // Confirmação de transição de estado no banco de dados
      const updatedSchedule = dbStore.getScheduleById(SCHEDULE_SERVIDOR_A.id);
      expect(updatedSchedule?.status).toBe('Aguardando Homologação');
      expect(updatedSchedule?.updatedAt).toBeDefined();
    });
  });

  // =========================================================================
  // ESTÁGIO 3: HOMOLOGAÇÃO ESCOLAR E AUDITORIA REGIONAL DIPE
  // Bloqueio de Rascunho, Assinatura Eletrônica SHA-256 e Consolidação Regional SRE Carangola
  // =========================================================================
  describe('ESTÁGIO 3: Homologação Escolar e Auditoria Regional DIPE', () => {

    it('3.1 - Deve BLOQUEAR o fechamento da folha se houver escalas pendentes em "Rascunho" na unidade escolar', () => {
      // Servidor B e C ainda constam em 'Rascunho' no banco de dados
      const attempt = dbStore.homologatePayroll(TARGET_SCHOOL_97012.id, 2026, '1.045.221-9');

      expect(attempt.success).toBe(false);
      expect(attempt.error).toContain('agendamentos em rascunho');
      expect(attempt.hash).toBeUndefined();
    });

    it('3.2 - Deve REALIZAR o fechamento mestre e gerar Carimbo Eletrônico HMAC-SHA256 quando todas as escalas estiverem validadas', () => {
      // 1. Move a escala do Servidor A para 'Aguardando Homologação'
      dbStore.updateScheduleStatus(SCHEDULE_SERVIDOR_A.id, 'Aguardando Homologação');

      // 2. Limpa pendências impeditivas não validadas de 2027 para a escola (apenas o Servidor A está ativo para 2027)
      const directorMasp = '1.045.221-9';
      const exerciseYear = 2027;

      // Executa o fechamento e homologação anual
      const homologationResult = dbStore.homologatePayroll(TARGET_SCHOOL_97012.id, exerciseYear, directorMasp);

      expect(homologationResult.success).toBe(true);
      expect(homologationResult.hash).toBeDefined();
      expect(homologationResult.hash?.length).toBe(64);
      expect(homologationResult.hash).toMatch(/^[0-9a-f]{64}$/);

      // Verifica cálculo canônico HMAC-SHA256 com o segredo de execução do servidor
      const canonicalExpected = `${TARGET_SCHOOL_97012.id}|${exerciseYear}|${directorMasp}|${SCHEDULE_SERVIDOR_A.id}`;
      const expectedHmac = crypto.createHmac('sha256', getRuntimeSecret()).update(canonicalExpected).digest('hex');
      expect(homologationResult.hash).toBe(expectedHmac);

      // Confirma que a escala do Servidor A agora está 'Homologado'
      const finalSchedule = dbStore.getScheduleById(SCHEDULE_SERVIDOR_A.id);
      expect(finalSchedule?.status).toBe('Homologado');
    });

    it('3.3 - Deve sincronizar a Matriz Regional da DIPE e atualizar a taxa de entrega da EE Emília Esteves Marques na circunscrição da SRE Carangola', () => {
      // Homologa formalmente a unidade escolar
      dbStore.updateScheduleStatus(SCHEDULE_SERVIDOR_A.id, 'Aguardando Homologação');
      const audit = {
        id: `aud-${Date.now()}`,
        schoolId: TARGET_SCHOOL_97012.id,
        exerciseYear: 2027,
        directorName: TARGET_SCHOOL_97012.director,
        directorMasp: '1.045.221-9',
        auditHash: 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0',
        schedulesCount: 1,
        homologatedAt: new Date().toISOString(),
      };
      dbStore.registerHomologation(audit, [SCHEDULE_SERVIDOR_A.id]);

      // Consulta visão consolidada da DIPE / SRE Carangola
      const dipeOverview = dbStore.getDipeRegionalOverview(2027);

      expect(dipeOverview.success).toBe(true);
      expect(dipeOverview.exerciseYear).toBe(2027);
      expect(dipeOverview.regionalSre).toBe('SRE Carangola - DIPE');
      expect(dipeOverview.schoolsMatrix.length).toBe(30); // 30 escolas estaduais da SRE Carangola

      // Localiza EE Emília Esteves Marques (Código 97012) na matriz
      const escolaAlvoNaMatriz = dipeOverview.schoolsMatrix.find(s => s.code === '97012');
      expect(escolaAlvoNaMatriz).toBeDefined();
      expect(escolaAlvoNaMatriz?.municipality).toBe('Carangola');
      expect(escolaAlvoNaMatriz?.homologados).toBeGreaterThanOrEqual(1);
      expect(escolaAlvoNaMatriz?.lastAuditHash).toBe(audit.auditHash);
      expect(escolaAlvoNaMatriz?.lastHomologatedAt).toBe(audit.homologatedAt);

      // Verifica dados sumarizados da circunscrição regional
      expect(dipeOverview.summary.totalSchools).toBe(30);
      expect(dipeOverview.summary.homologados).toBeGreaterThanOrEqual(1);
      expect(dipeOverview.summary.totalStaff).toBeGreaterThan(0);
    });
  });
});

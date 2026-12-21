import { describe, it, expect, beforeEach } from 'vitest';
import { dbStore } from '../../server/db/store';
import { seedLegalFrontierData } from '../../server/db/seeds/legal-frontier-seed';

describe('SGEF - Gestão do Ciclo de Vida de Férias & Módulo de Consulta Digital', () => {
  beforeEach(() => {
    seedLegalFrontierData(dbStore);
  });

  describe('PATCH /api/vacations/:scheduleId/reschedule - Reprogramações Homologadas', () => {
    it('deve reprogramar período homologado recalculando dias úteis e alterando status para Retificado', () => {
      // 1. Localiza a escala do Servidor A e coloca como Homologado
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      expect(schedules.length).toBeGreaterThan(0);
      const target = schedules[0];
      target.status = 'Homologado';

      const scheduleId = target.id;

      // 2. Reprograma com mais de 30 dias de antecedência (ex: 2027-06-07)
      const res = dbStore.rescheduleVacation(scheduleId, {
        periodNumber: 1,
        newStartDate: '2027-06-07', // Segunda-feira
        reason: 'Ajuste no cronograma de atendimento da secretaria escolar',
      });

      expect(res.success).toBe(true);
      expect(res.schedule?.status).toBe('Retificado');
      expect(res.period?.startDate).toBe('2027-06-07');
      // 15 dias úteis a partir de 07/06/2027 (segunda-feira):
      // Sem feriados nacionais em junho:
      // Semana 1: 07, 08, 09, 10, 11 (5 dias)
      // Semana 2: 14, 15, 16, 17, 18 (5 dias)
      // Semana 3: 21, 22, 23, 24, 25 (5 dias) -> Término em 25/06/2027
      expect(res.period?.endDate).toBe('2027-06-25');
      // Retorno: próximo dia útil -> Segunda-feira 28/06/2027
      expect(res.period?.returnDate).toBe('2027-06-28');
      expect(res.schedule?.observation).toContain('Ajuste no cronograma');
    });

    it('deve acionar Trava de Antecedência Legal de 30 dias com Tag de Urgência para DIPE se data < 30 dias', () => {
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      const target = schedules[0];
      target.status = 'Homologado';

      // Data de amanhã ou nos próximos 5 dias (< 30 dias)
      const nearFuture = new Date();
      nearFuture.setDate(nearFuture.getDate() + 5);
      const nearIso = `${nearFuture.getFullYear()}-${String(nearFuture.getMonth() + 1).padStart(2, '0')}-${String(nearFuture.getDate()).padStart(2, '0')}`;

      const res = dbStore.rescheduleVacation(target.id, {
        periodNumber: 1,
        newStartDate: nearIso,
        reason: 'Emergência de saúde familiar imediata',
      });

      expect(res.success).toBe(true);
      expect(res.urgencyAlert).toBe(true);
      expect(res.schedule?.urgencyTag).toBe(true);
      expect(res.warning).toContain('inferior ao prazo regulamentar de 30 dias');
      expect(res.schedule?.observation).toContain('PRIORIDADE/URGÊNCIA DIPE < 30 DIAS');
    });

    it('deve barrar reprogramações que ultrapassem o exercício fiscal (limite 31/12)', () => {
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      const target = schedules[0];
      target.status = 'Homologado';

      // Tentativa de agendar em 2028 para escala de 2027
      const res = dbStore.rescheduleVacation(target.id, {
        periodNumber: 1,
        newStartDate: '2028-01-10',
        reason: 'Tentativa de transposição fiscal indevida',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('ultrapassa o limite do exercício fiscal');
    });

    it('deve suportar injeção de afastamento legal prévio (LTS Art. 158 / Maternidade)', () => {
      const schedules = dbStore.getSchedulesBySchool('esc-97012', 2027);
      const target = schedules[0];
      target.status = 'Homologado';

      const res = dbStore.rescheduleVacation(target.id, {
        periodNumber: 1,
        newStartDate: '2027-08-02',
        reason: 'Realocação de férias após alta da licença maternidade de 180 dias',
        licenseType: 'Licença Maternidade (180 dias - Lei nº 869/1952)',
      });

      expect(res.success).toBe(true);
      expect(res.schedule?.licenseType).toContain('Licença Maternidade');
      expect(res.schedule?.observation).toContain('Afastamento Prévio: Licença Maternidade');
    });
  });

  describe('POST /api/vacations/extemporaneous - Inclusões Ad-Hoc Fora da Taxação Anual', () => {
    it('deve registrar escala extemporânea com status Aguardando Homologação Ad-Hoc e Hash SHA-256 isolado', () => {
      const staffList = dbStore.getStaffBySchool('esc-97012');
      const staff = staffList[0];
      expect(staff).toBeDefined();

      const res = dbStore.addExtemporaneousSchedule({
        staffId: staff.id,
        schoolId: 'esc-97012',
        period1StartDate: '2027-04-05',
        period1Days: 15,
        period2StartDate: '2027-10-04',
        period2Days: 10,
        reason: 'Servidor admitido após fechamento da taxação ordinária anual',
        exerciseYear: 2027,
      });

      expect(res.success).toBe(true);
      expect(res.adhocHash).toBeDefined();
      expect(res.adhocHash?.length).toBe(64); // SHA-256
      expect(res.schedule?.status).toBe('Aguardando Homologação Ad-Hoc');
      expect(res.schedule?.isExtemporaneous).toBe(true);
      expect(res.schedule?.adhocHash).toBe(res.adhocHash);

      // Verifica que o período foi calculado corretamente
      const periods = dbStore.getPeriodsByScheduleId(res.schedule!.id);
      expect(periods.length).toBe(2);
      expect(periods[0].days).toBe(15);
      expect(periods[1].days).toBe(10);
    });

    it('deve emitir alerta regulamentar se a admissão tiver menos de 11 meses de efetivo exercício', () => {
      // Cria um servidor temporário com admissão recente
      const staffId = `stf-recent-${Date.now()}`;
      dbStore.addStaffMember({
        id: staffId,
        masp: '1.999.888-7',
        name: 'SERVIDOR RECENTE TESTE',
        adm: 1,
        email: 'recente@educacao.mg.gov.br',
        role: 'ATBD1/A',
        cargoFormal: 'ATBD1/A',
        roleCategory: 'Administrativo',
        department: 'Secretaria',
        schoolId: 'esc-97012',
        admissionDate: '2027-01-01', // Admissão em janeiro/2027
        contractType: 'Designado/Convocado Temporário',
      });

      // Tentativa de marcar férias em março/2027 (apenas 2 meses após admissão)
      const res = dbStore.addExtemporaneousSchedule({
        staffId,
        schoolId: 'esc-97012',
        period1StartDate: '2027-03-01',
        period1Days: 25,
        reason: 'Teste de carência',
        exerciseYear: 2027,
      });

      expect(res.success).toBe(true);
      expect(res.warning).toContain('Alerta de Carência');
      expect(res.warning).toContain('mínimo regulamentar de 11 meses');
      expect(res.schedule?.observation).toContain('Alerta de Carência');
    });
  });
});

import { describe, it, expect } from 'vitest';
import { LegalVacationValidator, ServerVessel, FractionInput } from '../services/legal-vacation.validator';

describe('SGEF — Suíte de Testes de Fronteira Legal (SEE/MG - SRE Carangola)', () => {

  describe('Cenário A: Validação Reativa de Carência (11 Meses)', () => {
    
    it('Deve REJEITAR agendamento com menos de 11 meses completos de exercício', () => {
      const servidorNovo: ServerVessel = {
        masp: '123456-7',
        contractType: 'Efetivo',
        admissionDate: new Date('2026-02-01') // Admissão em Fevereiro de 2026
      };
      const dataFérias = new Date('2026-11-10'); // Apenas 9 meses depois

      const resultado = LegalVacationValidator.validateGracePeriod(servidorNovo, dataFérias);
      
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('GRACE_PERIOD_SHORT');
    });

    it('Deve APROVAR agendamento exatamente no limite de 11 meses completos de exercício', () => {
      const servidorConforme: ServerVessel = {
        masp: '765432-1',
        contractType: 'Designado/Convocado Temporário',
        admissionDate: new Date('2026-01-15')
      };
      const dataFérias = new Date('2026-12-15'); // 11 meses exatos

      const resultado = LegalVacationValidator.validateGracePeriod(servidorConforme, dataFérias);
      
      expect(resultado.isValid).toBe(true);
    });
  });

  describe('Cenário B: Interrupção de Vínculo por 1 Dia ou Mais (Regra União/Estado)', () => {
    
    it('Deve REINICIAR a carência se houver interrupção de vínculo de exatamente 1 dia entre contratos', () => {
      const contratadoQuebraVínculo: ServerVessel = {
        masp: '999888-2',
        contractType: 'Designado/Convocado Temporário',
        lastDischargeDate: new Date('2025-12-31'), // Fim do contrato anterior
        admissionDate: new Date('2026-01-02') // Novo contrato com 1 dia de lapso (01/01 vago)
      };
      
      // Tentativa de tirar férias em Outubro do novo contrato usando o histórico antigo
      const dataFérias = new Date('2026-10-15'); 

      const resultado = LegalVacationValidator.validateGracePeriod(contratadoQuebraVínculo, dataFérias);
      
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('GRACE_PERIOD_SHORT'); // Bloqueado, relógio resetou devido ao lapso de 1 dia!
    });
  });

  describe('Cenário C: Regras de Fracionamento e Limites Temporais de Encerramento de Exercício', () => {
    
    it('Deve REJEITAR frações inferiores ao piso legal de 10 dias úteis', () => {
      const fraçãoInválida: FractionInput = {
        order: 1,
        startDate: new Date('2026-06-10'),
        workingDays: 9 // Viola o piso mínimo de 10 dias úteis
      };

      const resultado = LegalVacationValidator.validateFractionConstraints(fraçãoInválida, 2026);
      
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('BELOW_PISO_FRACTION');
    });

    it('Deve REJEITAR início de férias lançado no ano civil subsequente', () => {
      const fraçãoAnoErrado: FractionInput = {
        order: 2,
        startDate: new Date('2027-01-02'), // Escala de 2026 tentando iniciar em 2027
        workingDays: 10
      };

      const resultado = LegalVacationValidator.validateFractionConstraints(fraçãoAnoErrado, 2026);
      
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('INVALID_EXERCISE_YEAR');
    });

    it('Deve APROVAR se o início for até 31 de dezembro, mesmo que o término ocorra no ano seguinte', () => {
      const fraçãoFronteiraAno: FractionInput = {
        order: 2,
        startDate: new Date('2026-12-28'), // Começa dentro do ano de exercício regulamentar (2026)
        workingDays: 12
      };

      const resultado = LegalVacationValidator.validateFractionConstraints(fraçãoFronteiraAno, 2026);
      
      expect(resultado.isValid).toBe(true); // Permitido por lei: iniciar até 31/12 e findar em janeiro
    });
  });

  describe('Cenário D: Suporte ao Padrão Brasileiro (DD/MM/AAAA) e Mensagens Auditáveis', () => {

    it('Deve aceitar strings de data em formato "DD/MM/AAAA" com split reverso correto', () => {
      const servidorBr: ServerVessel = {
        masp: '555444-3',
        contractType: 'Efetivo',
        admissionDate: '15/01/2026'
      };
      const dataFériasBr = '15/12/2026';

      const resultado = LegalVacationValidator.validateGracePeriod(servidorBr, dataFériasBr);
      expect(resultado.isValid).toBe(true);
      expect(resultado.servedMonths).toBe(11);
    });

    it('Deve formatar as datas estritamente no padrão DD/MM/AAAA na mensagem de erro do banner impeditivo', () => {
      const servidorNovo: ServerVessel = {
        masp: '111222-3',
        contractType: 'Designado/Convocado Temporário',
        admissionDate: '01/02/2026'
      };
      const dataFérias = '10/11/2026';

      const resultado = LegalVacationValidator.validateGracePeriod(servidorNovo, dataFérias);
      expect(resultado.isValid).toBe(false);
      expect(resultado.errorCode).toBe('GRACE_PERIOD_SHORT');
      expect(resultado.message).toContain('01/02/2026');
      expect(resultado.message).toContain('10/11/2026');
      expect(resultado.message).toContain('Admissão em 01/02/2026 contra início em 10/11/2026');
    });

    it('Deve validar fração configurada com data brasileira "DD/MM/AAAA"', () => {
      const fraçãoBr: FractionInput = {
        order: 1,
        startDate: '28/12/2026',
        workingDays: 12
      };

      const resultado = LegalVacationValidator.validateFractionConstraints(fraçãoBr, 2026);
      expect(resultado.isValid).toBe(true);
    });
  });
});


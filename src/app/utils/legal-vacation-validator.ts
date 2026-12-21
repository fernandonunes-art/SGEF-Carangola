/**
 * VALIDADOR JURÍDICO DE FÉRIAS REGULAMENTARES (SEE/MG)
 * 
 * Legislação e Atos Normativos Aplicados:
 * - Lei Estadual nº 869/1952 (Estatuto dos Funcionários Públicos Civis do Estado de Minas Gerais)
 * - Lei Estadual nº 23.750/2020 (Contratação Temporária no Estado de MG)
 * - Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis, fracionamento em até 2 períodos e piso de 10 dias úteis)
 * - Resolução SEPLAG nº 10/2014 (Regras de contagem de tempo de serviço e quebra de vínculo funcional)
 */

export interface ServerVessel {
  masp: string;
  contractType: 'Efetivo' | 'Designado/Convocado Temporário' | string;
  admissionDate: Date | string;
  lastDischargeDate?: Date | string; // Data da última exoneração/dispensa se houver
}

export interface FractionInput {
  order: 1 | 2;
  startDate: Date | string;
  workingDays: number;
  endDate?: Date | string;
}

export type ValidationErrorCode = 
  | 'GRACE_PERIOD_SHORT' 
  | 'BREAK_OF_BOND' 
  | 'BELOW_PISO_FRACTION' 
  | 'INVALID_EXERCISE_YEAR' 
  | 'EXCEEDS_ANNUAL_LIMIT' 
  | 'EXCEEDS_FRACTION_LIMIT'
  | 'INVALID_DATE_SEQUENCE';

export interface ValidationResult {
  isValid: boolean;
  errorCode?: ValidationErrorCode;
  message?: string;
  servedMonths?: number;
  servedDays?: number;
  requiredMonths?: number;
  interruptionDays?: number;
}

import { formatDateBr, parseDateBrOrIso } from './date-utils';
import { TOTAL_WORKING_DAYS } from '../models/vacation.model';

/**
 * Converte com segurança Date ou string YYYY-MM-DD ou DD/MM/AAAA para objeto Date local (evitando distorção de fuso UTC)
 */
function toLocalDate(input: Date | string): Date {
  return parseDateBrOrIso(input);
}

export class LegalVacationValidator {
  
  /**
   * REGRA 1 e 2: Valida os 11 meses de carência e a quebra de vínculo por 1 dia ou mais (SEPLAG 10/2014 & Lei nº 23.750/2020)
   * 
   * @param server Dados do servidor com data de admissão e eventual data de exoneração prévia
   * @param requestedStartDate Data pretendida para o início do usufruto das férias
   */
  public static validateGracePeriod(server: ServerVessel & { isProrogation?: boolean }, requestedStartDate: Date | string): ValidationResult {
    if (server.isProrogation) {
      return {
        isValid: true,
        servedMonths: 12,
        servedDays: 0,
        requiredMonths: 11,
      };
    }
    const admission = toLocalDate(server.admissionDate);
    const vacationStart = toLocalDate(requestedStartDate);
    if (isNaN(admission.getTime()) || isNaN(vacationStart.getTime())) {
      return {
        isValid: false,
        errorCode: 'INVALID_DATE_SEQUENCE',
        message: 'Data de admissão ou data pretendida de início inválida para validação de carência.',
      };
    }

    let effectiveAdmission = admission;
    let interruptionDetected = false;
    let interruptionDays = 0;

    // Se houve exoneração/dispensa anterior, verifica se existiu quebra de continuidade funcional
    if (server.lastDischargeDate) {
      const discharge = toLocalDate(server.lastDischargeDate);
      if (isNaN(discharge.getTime())) {
        return {
          isValid: false,
          errorCode: 'INVALID_DATE_SEQUENCE',
          message: 'Data da última dispensa/exoneração inválida.',
        };
      }
      const diffTime = admission.getTime() - discharge.getTime();
      const calendarDiffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      // Se a admissão for no dia imediatamente seguinte (ex: 31/12 -> 01/01), o lapso é 0 dias (sem interrupção).
      // Se houver dia desprovido de contrato (ex: 31/12 -> 02/01, dia 01/01 deserto), o lapso é de exatamente 1 dia.
      interruptionDays = Math.max(0, calendarDiffDays - 1);
      
      // Lapso de 1 dia ou mais entre contratos configura quebra de vínculo (Resolução SEPLAG 10/2014)
      if (interruptionDays >= 1) {
        interruptionDetected = true;
        effectiveAdmission = admission;
      }
    }

    // Cálculo exato de meses e dias corridos de efetivo exercício
    let years = vacationStart.getFullYear() - effectiveAdmission.getFullYear();
    let months = vacationStart.getMonth() - effectiveAdmission.getMonth();
    let days = vacationStart.getDate() - effectiveAdmission.getDate();

    if (days < 0) {
      months -= 1;
      // Dias no mês anterior à data de início das férias
      const previousMonth = new Date(vacationStart.getFullYear(), vacationStart.getMonth(), 0);
      days += previousMonth.getDate();
    }

    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalServedMonths = years * 12 + months;
    const admBr = formatDateBr(effectiveAdmission);
    const startBr = formatDateBr(vacationStart);

    // Regra estrita: O servidor deve ter no mínimo 11 meses completos de efetivo exercício
    if (totalServedMonths < 11) {
      const message = interruptionDetected 
        ? `Interrupção funcional confirmada (lapso de ${interruptionDays} dia(s) após dispensa anterior). Pela Resolução SEPLAG nº 10/2014 e Lei nº 869/1952, o período aquisitivo reiniciou em ${admBr} contra início das férias em ${startBr}, contando com apenas ${totalServedMonths} mês(es) de efetivo exercício (exigido: 11 meses).`
        : `O servidor possui apenas ${totalServedMonths} mês(es) e ${days} dia(s) de efetivo exercício (Admissão em ${admBr} contra início em ${startBr}). A Lei Estadual nº 869/1952 e o Memorando-Circular nº 20/2023/SEE/ALNP exigem o cumprimento de 11 meses para gozo de férias regulamentares.`;

      return { 
        isValid: false, 
        errorCode: 'GRACE_PERIOD_SHORT', 
        message,
        servedMonths: totalServedMonths,
        servedDays: days,
        requiredMonths: 11,
        interruptionDays: interruptionDetected ? interruptionDays : 0,
      };
    }

    return { 
      isValid: true,
      servedMonths: totalServedMonths,
      servedDays: days,
      requiredMonths: 11,
    };
  }

  /**
   * REGRA 3: Valida se a fração respeita o piso de 10 dias úteis e o ano civil vigente (Fim em 31/12)
   * 
   * @param fraction Dados da fração (ordem, data de início e quantidade de dias úteis)
   * @param exerciseYear Ano civil de referência da escala (Ex: 2027)
   */
  public static validateFractionConstraints(
    fraction: FractionInput,
    exerciseYear: number,
    isProrogation?: boolean,
    contractEndDate?: Date | string
  ): ValidationResult {
    const startDate = toLocalDate(fraction.startDate);
    if (isNaN(startDate.getTime())) {
      return {
        isValid: false,
        errorCode: 'INVALID_DATE_SEQUENCE',
        message: 'Data de início da fração inválida.',
      };
    }

    // Validação do piso mínimo por fração (Memorando-Circular nº 20/2023/SEE/ALNP)
    if (fraction.workingDays < 10) {
      return {
        isValid: false,
        errorCode: 'BELOW_PISO_FRACTION',
        message: `A fração programada (${fraction.workingDays} dias úteis) é inferior ao piso legal. Nenhum período fracionado pode ser inferior a 10 dias úteis.`
      };
    }

    // Validação do início no ano de exercício ou no ano subsequente se for contrato de prorrogação
    const allowedYears = [exerciseYear];
    if (isProrogation) {
      allowedYears.push(exerciseYear + 1);
    }

    if (!allowedYears.includes(startDate.getFullYear())) {
      return {
        isValid: false,
        errorCode: 'INVALID_EXERCISE_YEAR',
        message: isProrogation
          ? `Para contrato de prorrogação, as férias podem iniciar no ano de ${exerciseYear} ou no ano subsequente (${exerciseYear + 1}) até o final do contrato.`
          : `As férias correspondentes ao exercício de ${exerciseYear} devem ter início obrigatoriamente dentro do ano civil de referência (até 31 de dezembro).`
      };
    }

    if (contractEndDate) {
      const endContract = toLocalDate(contractEndDate);
      if (isNaN(endContract.getTime())) {
        return {
          isValid: false,
          errorCode: 'INVALID_DATE_SEQUENCE',
          message: 'Data de término do contrato inválida.',
        };
      }
      if (startDate.getTime() > endContract.getTime()) {
        return {
          isValid: false,
          errorCode: 'INVALID_DATE_SEQUENCE',
          message: `A data de início das férias não pode ser posterior ao término do contrato (${formatDateBr(endContract)}).`
        };
      }
      if (fraction.endDate) {
        const fracEnd = toLocalDate(fraction.endDate);
        if (!isNaN(fracEnd.getTime()) && fracEnd.getTime() > endContract.getTime()) {
          return {
            isValid: false,
            errorCode: 'INVALID_DATE_SEQUENCE',
            message: `O término da fração (${formatDateBr(fracEnd)}) não pode ultrapassar o término do contrato (${formatDateBr(endContract)}).`
          };
        }
      }
    }

    return { isValid: true };
  }

  /**
   * REGRA 4: Validação Global de Escala Anual Fracionada do Quadro Administrativo
   * 
   * Assegura que o conjunto de frações totalize no máximo os 25 dias úteis regulamentares
   * do Quadro Administrativo (Mem.-Circ. nº 20/2023/SEE/ALNP), fracionado em no máximo 2 períodos,
   * com piso de 10 dias úteis e ordem cronológica consistente.
   */
  public static validateCompleteSchedule(
    server: ServerVessel & { isProrogation?: boolean; contractEndDate?: Date | string },
    fractions: FractionInput[],
    exerciseYear: number,
    _roleCategory?: string
  ): ValidationResult {
    void _roleCategory;
    if (!fractions || fractions.length === 0) {
      return {
        isValid: false,
        message: 'Nenhum período de férias informado na escala do servidor administrativo.'
      };
    }

    // Trava de fracionamento máximo em 2 períodos (Mem.-Circ. nº 20/2023/SEE/ALNP)
    if (fractions.length > 2) {
      return {
        isValid: false,
        errorCode: 'EXCEEDS_FRACTION_LIMIT',
        message: 'O parcelamento das férias regulamentares do Quadro Administrativo é admitido em no máximo 2 (dois) períodos (Memorando-Circular nº 20/2023/SEE/ALNP).'
      };
    }

    const sortedFractions = [...fractions].sort((a, b) => {
      const da = toLocalDate(a.startDate).getTime();
      const db = toLocalDate(b.startDate).getTime();
      if (isNaN(da) || isNaN(db)) return a.order - b.order;
      return da - db;
    });

    // 1. Validação de Carência para a primeira fração (11 meses de efetivo exercício)
    const graceValidation = this.validateGracePeriod(server, sortedFractions[0].startDate);
    if (!graceValidation.isValid) {
      return graceValidation;
    }

    // 2. Validação individual de cada fração
    let totalDays = 0;
    for (const f of sortedFractions) {
      const fractionValidation = this.validateFractionConstraints(
        f,
        exerciseYear,
        server.isProrogation,
        server.contractEndDate
      );
      if (!fractionValidation.isValid) {
        return fractionValidation;
      }
      totalDays += f.workingDays;
    }

    // 3. Validação do total anual estrito do Quadro Administrativo (25 dias úteis mandatórios)
    if (totalDays !== TOTAL_WORKING_DAYS) {
      return {
        isValid: false,
        errorCode: 'EXCEEDS_ANNUAL_LIMIT',
        message: `O somatório dos períodos (${totalDays} dias úteis) deve ser obrigatoriamente igual a ${TOTAL_WORKING_DAYS} dias úteis regulamentares do Quadro Administrativo (Memorando-Circular nº 20/2023/SEE/ALNP).`
      };
    }

    // 4. Validação de Cronologia entre períodos (2º período após término do 1º período)
    if (sortedFractions.length === 2) {
      const start1 = toLocalDate(sortedFractions[0].startDate);
      const end1 = sortedFractions[0].endDate ? toLocalDate(sortedFractions[0].endDate) : null;
      const start2 = toLocalDate(sortedFractions[1].startDate);
      if (isNaN(start1.getTime()) || isNaN(start2.getTime()) || (end1 && isNaN(end1.getTime()))) {
        return {
          isValid: false,
          errorCode: 'INVALID_DATE_SEQUENCE',
          message: 'Datas inválidas informadas para os períodos fracionados.'
        };
      }
      if (end1 ? start2.getTime() <= end1.getTime() : start2.getTime() <= start1.getTime()) {
        return {
          isValid: false,
          errorCode: 'INVALID_DATE_SEQUENCE',
          message: 'O segundo período de férias deve ter início estritamente posterior ao término do primeiro período.'
        };
      }
    }

    return { isValid: true };
  }
}

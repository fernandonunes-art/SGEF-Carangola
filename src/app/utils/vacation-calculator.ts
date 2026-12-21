/**
 * Módulo de Cálculo de Férias Regulamentares (SEE/MG)
 * Fundamentado no Memorando-Circular nº 20/2023/SEE/ALNP, Lei Estadual nº 869/1952 e Lei nº 23.750/2020.
 * 
 * Correções e melhorias arquiteturais:
 * 1. Prevenção de bugs de fuso horário / timezone UTC na conversão de strings 'YYYY-MM-DD'.
 * 2. Suporte à tabela injetável de feriados customizada (feriados municipais de Carangola/MG, etc.).
 * 3. Contagem estrita de dias úteis (desconsidera sábados, domingos e feriados).
 * 4. Determinação determinística da data de retorno ao trabalho no próximo dia útil subsequente.
 */

// Tabela padrão de feriados nacionais e estaduais oficiais de Minas Gerais (Formato MM-DD)
export const DEFAULT_NATIONAL_HOLIDAYS: readonly string[] = [
  '01-01', // Confraternização Universal / Ano Novo
  '04-21', // Tiradentes
  '05-01', // Dia do Trabalho
  '09-07', // Independência do Brasil
  '10-12', // Nossa Senhora Aparecida
  '11-02', // Finados
  '11-15', // Proclamação da República
  '11-20', // Dia Nacional de Zumbi e da Consciência Negra
  '12-25', // Natal
];

export interface VacationResult {
  endDate: string;
  returnDate: string;
  totalWorkingDays: number;
}

import { formatDateBr, parseDateBrOrIso } from './date-utils';

export { formatDateBr, parseDateBrOrIso, BrDatePipe, getLocalTodayIso } from './date-utils';

/**
 * Converte data local para string ISO segura no formato YYYY-MM-DD
 */
export function formatDateToIso(date: Date): string {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converte data local ou string para o formato brasileiro DD/MM/AAAA
 */
export function formatDateToBr(input: Date | string | null | undefined): string {
  return formatDateBr(input);
}

/**
 * Faz o parse seguro de uma data string 'DD/MM/AAAA' ou 'YYYY-MM-DD' sem distorção por fuso horário UTC
 */
export function parseLocalDate(dateStr: string): Date {
  return parseDateBrOrIso(dateStr);
}

/**
 * Calcula a data do Domingo de Páscoa para o ano informado (Algoritmo de Meeus/Jones/Butcher)
 */
export function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDaysToLocalDate(base: Date, offsetDays: number): Date {
  const res = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  res.setDate(res.getDate() + offsetDays);
  return res;
}

/**
 * Retorna os feriados móveis nacionais/estaduais (Carnaval, Sexta-feira Santa, Corpus Christi) para o ano.
 */
export function getMoveableBrazilianHolidays(year: number): string[] {
  const easter = getEasterSunday(year);
  return [
    formatDateToIso(addDaysToLocalDate(easter, -48)), // Segunda-feira de Carnaval
    formatDateToIso(addDaysToLocalDate(easter, -47)), // Terça-feira de Carnaval
    formatDateToIso(addDaysToLocalDate(easter, -2)),  // Sexta-feira Santa (Paixão de Cristo)
    formatDateToIso(addDaysToLocalDate(easter, 60)),  // Corpus Christi
  ];
}

/**
 * Retorna a tabela consolidada de feriados (fixos + móveis + customizados) para o ano informado.
 */
export function getHolidaysForYear(
  year: number,
  customHolidays: readonly string[] = DEFAULT_NATIONAL_HOLIDAYS
): string[] {
  const set = new Set<string>([...DEFAULT_NATIONAL_HOLIDAYS, ...customHolidays]);
  for (const moveable of getMoveableBrazilianHolidays(year)) {
    set.add(moveable);
  }
  return Array.from(set);
}

/**
 * Verifica se uma data coincide com a lista de feriados cadastrados (fixos, móveis ou municipais)
 */
export function isHoliday(date: Date, holidays: readonly string[] = DEFAULT_NATIONAL_HOLIDAYS): boolean {
  if (!(date instanceof Date) || isNaN(date.getTime())) return false;
  const monthDay = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const fullDate = formatDateToIso(date);
  if (holidays.includes(monthDay) || holidays.includes(fullDate)) {
    return true;
  }
  const moveable = getMoveableBrazilianHolidays(date.getFullYear());
  return moveable.includes(fullDate);
}

/**
 * Verifica se a data é fim de semana (Sábado ou Domingo)
 */
export function isWeekend(date: Date): boolean {
  if (!(date instanceof Date) || isNaN(date.getTime())) return false;
  const day = date.getDay();
  return day === 0 || day === 6; // 0 = Domingo, 6 = Sábado
}

/**
 * Verifica se a data é um dia útil de trabalho
 */
export function isWorkingDay(date: Date, holidays: readonly string[] = DEFAULT_NATIONAL_HOLIDAYS): boolean {
  if (!(date instanceof Date) || isNaN(date.getTime())) return false;
  return !isWeekend(date) && !isHoliday(date, holidays);
}

/**
 * Calcula o período de férias regulamentares com base em dias úteis
 * @param startDateStr Data de início no formato 'YYYY-MM-DD' ou 'DD/MM/AAAA'
 * @param totalWorkingDays Quantidade de dias úteis (Ex: 25, 15, 10, 12, 13)
 * @param customHolidays Tabela injetável de feriados (opcional)
 */
export function calculateVacationPeriod(
  startDateStr: string,
  totalWorkingDays: number,
  customHolidays: readonly string[] = DEFAULT_NATIONAL_HOLIDAYS
): VacationResult {
  if (!startDateStr || totalWorkingDays <= 0 || !Number.isFinite(totalWorkingDays)) {
    return { endDate: '', returnDate: '', totalWorkingDays: 0 };
  }

  const currentDate = parseLocalDate(startDateStr);
  if (isNaN(currentDate.getTime())) {
    return { endDate: '', returnDate: '', totalWorkingDays: 0 };
  }

  let countedDays = 0;

  // 1. Encontra a data de término consumindo estritamente os dias úteis exigidos
  while (countedDays < totalWorkingDays) {
    if (isWorkingDay(currentDate, customHolidays)) {
      countedDays++;
    }

    if (countedDays < totalWorkingDays) {
      currentDate.setDate(currentDate.getDate() + 1);
    }
  }

  const endDate = new Date(currentDate);

  // 2. Encontra o próximo dia útil subsequente para o retorno ao trabalho
  const returnDate = new Date(currentDate);
  let foundReturnDay = false;

  while (!foundReturnDay) {
    returnDate.setDate(returnDate.getDate() + 1);
    if (isWorkingDay(returnDate, customHolidays)) {
      foundReturnDay = true;
    }
  }

  return {
    endDate: formatDateToIso(endDate),
    returnDate: formatDateToIso(returnDate),
    totalWorkingDays
  };
}

export * from './legal-vacation-validator';


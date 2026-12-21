import { Pipe, PipeTransform } from '@angular/core';

/**
 * Utilitários de Padronização Cronológica Brasileira (DD/MM/AAAA)
 * SGEF - SEE/MG - SRE Carangola
 */

/**
 * Converte qualquer data (Date, string ISO 'YYYY-MM-DD' ou string brasileira) para o padrão estrito "DD/MM/AAAA".
 */
export function formatDateBr(input: Date | string | null | undefined): string {
  if (!input) return '';

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return '';

    // Se já estiver no padrão DD/MM/AAAA (ex: "15/01/2026")
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
      const parts = trimmed.split('/');
      const d = parts[0].padStart(2, '0');
      const m = parts[1].padStart(2, '0');
      const y = parts[2];
      return `${d}/${m}/${y}`;
    }

    // Se estiver no padrão ISO YYYY-MM-DD (ex: "2026-01-15" ou "2026-01-15T00:00:00Z")
    if (/^\d{4}-\d{1,2}-\d{1,2}(?:T.*)?$/.test(trimmed)) {
      const cleanDate = trimmed.split('T')[0];
      const parts = cleanDate.split('-');
      const y = parts[0];
      const m = parts[1].padStart(2, '0');
      const d = parts[2].padStart(2, '0');
      return `${d}/${m}/${y}`;
    }

    const parsed = parseDateBrOrIso(trimmed);
    if (!isNaN(parsed.getTime())) {
      return formatObjectToBr(parsed);
    }
    return '';
  }

  if (input instanceof Date && !isNaN(input.getTime())) {
    // Trata datas criadas com UTC meia-noite
    if (input.getUTCHours() === 0 && input.getUTCMinutes() === 0 && input.getUTCSeconds() === 0 && input.getTimezoneOffset() !== 0) {
      const d = String(input.getUTCDate()).padStart(2, '0');
      const m = String(input.getUTCMonth() + 1).padStart(2, '0');
      const y = String(input.getUTCFullYear());
      return `${d}/${m}/${y}`;
    }
    return formatObjectToBr(input);
  }

  return '';
}

function formatObjectToBr(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = String(date.getFullYear());
  return `${d}/${m}/${y}`;
}

/**
 * Retorna a data local atual (sem deslocamento UTC) no formato ISO YYYY-MM-DD
 */
export function getLocalTodayIso(referenceDate: Date = new Date()): string {
  const d = String(referenceDate.getDate()).padStart(2, '0');
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const y = String(referenceDate.getFullYear());
  return `${y}-${m}-${d}`;
}

/**
 * Converte data string (DD/MM/AAAA ou YYYY-MM-DD) para string ISO (YYYY-MM-DD)
 * Utilizada para alimentar inputs do tipo date do HTML5 no FormBuilder.
 */
export function formatBrToIso(input: string | null | undefined): string {
  if (!input) return '';
  const trimmed = input.trim();

  // Se já for YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}(?:T.*)?$/.test(trimmed)) {
    const clean = trimmed.split('T')[0];
    const parts = clean.split('-');
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }

  // Se for DD/MM/AAAA -> YYYY-MM-DD
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [dia, mes, ano] = trimmed.split('/');
    return `${ano.trim()}-${mes.trim().padStart(2, '0')}-${dia.trim().padStart(2, '0')}`;
  }

  return '';
}

function buildStrictLocalDate(year: number, month: number, day: number): Date {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return new Date(NaN);
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return new Date(NaN);
  }
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return new Date(NaN);
  }
  return dt;
}

/**
 * Faz o parse estrito e seguro de uma data string brasileira 'DD/MM/AAAA' ou ISO 'YYYY-MM-DD'
 * sem sofrer desvios de fuso horário UTC e rejeitando datas inválidas (ex: 31/02/2026) ou vazias com Invalid Date.
 */
export function parseDateBrOrIso(dateStr: string | Date | null | undefined): Date {
  if (!dateStr) return new Date(NaN);

  if (dateStr instanceof Date) {
    if (isNaN(dateStr.getTime())) return new Date(NaN);
    if (dateStr.getUTCHours() === 0 && dateStr.getUTCMinutes() === 0 && dateStr.getUTCSeconds() === 0 && dateStr.getTimezoneOffset() !== 0) {
      return new Date(dateStr.getUTCFullYear(), dateStr.getUTCMonth(), dateStr.getUTCDate());
    }
    return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
  }

  const trimmed = String(dateStr).trim();
  if (!trimmed) return new Date(NaN);

  // Caso 1: Padrão Brasileiro estrito DD/MM/AAAA (ex: 15/01/2026)
  const brMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const dia = parseInt(brMatch[1], 10);
    const mes = parseInt(brMatch[2], 10);
    const ano = parseInt(brMatch[3], 10);
    return buildStrictLocalDate(ano, mes, dia);
  }

  // Caso 2: Padrão ISO estrito YYYY-MM-DD (ex: 2026-01-15 ou 2026-01-15T...)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(trimmed);
  if (isoMatch) {
    const ano = parseInt(isoMatch[1], 10);
    const mes = parseInt(isoMatch[2], 10);
    const dia = parseInt(isoMatch[3], 10);
    return buildStrictLocalDate(ano, mes, dia);
  }

  return new Date(NaN);
}

/**
 * Pipe nativo standalone do Angular 21 para formatação visual de datas em 'DD/MM/AAAA'
 */
@Pipe({
  name: 'brDate',
})
export class BrDatePipe implements PipeTransform {
  transform(value: Date | string | null | undefined): string {
    return formatDateBr(value);
  }
}

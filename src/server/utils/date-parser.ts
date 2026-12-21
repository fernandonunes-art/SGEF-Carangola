/**
 * Utilitário de Normalização e Parsing Reverso de Datas Brasileiras no Backend (Node.js/Express)
 * SGEF - SEE/MG - SRE Carangola
 */

export function parseBrOrIsoDate(dateStr: string | Date | null | undefined): Date {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;

  const trimmed = String(dateStr).trim();

  // Se estiver no formato brasileiro DD/MM/AAAA
  if (trimmed.includes('/')) {
    const [diaStr, mesStr, anoStr] = trimmed.split('/');
    const dia = parseInt(diaStr, 10);
    const mes = parseInt(mesStr, 10);
    const ano = parseInt(anoStr, 10);
    if (!isNaN(dia) && !isNaN(mes) && !isNaN(ano)) {
      return new Date(ano, mes - 1, dia);
    }
  }

  // Se estiver no formato ISO YYYY-MM-DD
  if (trimmed.includes('-')) {
    const clean = trimmed.split('T')[0];
    const [anoStr, mesStr, diaStr] = clean.split('-');
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const dia = parseInt(diaStr, 10);
    if (!isNaN(ano) && !isNaN(mes) && !isNaN(dia)) {
      return new Date(ano, mes - 1, dia);
    }
  }

  return new Date(dateStr);
}

export function formatBrDate(date: Date | string | null | undefined): string {
  if (!date) return '';
  if (typeof date === 'string') {
    if (date.includes('/')) return date;
    const clean = date.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
    }
  }
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  return `${day}/${month}/${year}`;
}

import { Injectable } from '@angular/core';
import { School, StaffMember, VacationPeriod, VacationSchedule } from '../models/vacation.model';

@Injectable({
  providedIn: 'root'
})
export class GoogleCalendar {
  /**
   * Builds direct Google Calendar Web URL for adding a vacation event.
   * Format: https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...&location=...
   */
  getCalendarEventUrl(
    staff: StaffMember,
    period: VacationPeriod,
    school: School,
    statusLabel?: string
  ): string {
    const title = `Férias Regulamentares - ${staff.name} (${staff.role})`;

    // Dates formatted as YYYYMMDD for all-day events
    // In Google Calendar TEMPLATE, the end date for all-day events is exclusive, so we add 1 day to period.endDate
    const startStr = this.formatDateForGoogle(period.startDate);
    const endStr = this.formatDateForGoogleExclusive(period.endDate);
    const dates = `${startStr}/${endStr}`;

    const details = [
      'SGEF - ESCALA DE FÉRIAS REGULAMENTARES (SEE/MG)',
      '--------------------------------------------------',
      `Servidor(a): ${staff.name}`,
      `Cargo / Função: ${staff.role} (${staff.department})`,
      `Unidade Escolar: ${school.name} (Cód: ${school.code})`,
      `SRE: ${school.sre}`,
      `Período de Gozo: ${period.order}º Período (${period.days} dias úteis)`,
      `Início das Férias: ${this.formatDisplayDate(period.startDate)}`,
      `Término das Férias: ${this.formatDisplayDate(period.endDate)}`,
      `Retorno ao Trabalho: ${this.formatDisplayDate(period.returnDate)}`,
      `Situação no SGEF: ${statusLabel || period.status || 'Programado'}`,
      '--------------------------------------------------',
      'Notificações Recomendadas: 15 dias antes, 7 dias antes e na véspera do início.',
    ].join('\n');

    const location = `${school.name}, ${school.municipality} - MG`;

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      dates: dates,
      details: details,
      location: location,
      sf: 'true',
      output: 'xml',
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  /**
   * Generates a standard RFC 5545 iCalendar (.ics) string for a single schedule or an entire school batch.
   * Includes VALARM triggers for proactive reminders (15 days, 7 days, 1 day before).
   */
  generateIcs(schedules: VacationSchedule[], staffMap: Map<string, StaffMember>, school: School): string {
    const nowIso = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const rawLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SGEF SEE-MG//Escala de Ferias Escolares//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${this.escapeIcs(`Escala de Férias - ${school.name}`)}`,
      'X-WR-CALDESC:Escala de Férias Regulamentares - SGEF',
      'X-WR-TIMEZONE:America/Sao_Paulo',
    ];

    for (const schedule of schedules) {
      const staff = staffMap.get(schedule.staffId);
      if (!staff) continue;

      const stamp = schedule.approvedAt || schedule.createdAt;
      const dtStamp = stamp ? stamp.replace(/[-:]/g, '').split('.')[0] + 'Z' : nowIso;

      for (const period of schedule.periods) {
        const uid = `vacation-${schedule.id}-${period.id}@sgef.educacao.mg.gov.br`;
        const dtStart = this.formatDateForGoogle(period.startDate);
        const dtEnd = this.formatDateForGoogleExclusive(period.endDate);
        const summary = `Férias - ${staff.name} (${staff.role})`;
        const description = `Férias Regulamentares do servidor ${staff.name} (MASP: ${staff.masp}) na escola ${school.name}. Situação: ${schedule.status}. Período: ${period.order}º (${period.days} dias úteis). Retorno em: ${this.formatDisplayDate(period.returnDate)}. Substituto eventual: ${schedule.legalSubstitute || 'Não informado'}.`;
        const location = `${school.name}, ${school.municipality} - MG`;

        rawLines.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART;VALUE=DATE:${dtStart}`,
          `DTEND;VALUE=DATE:${dtEnd}`,
          `SUMMARY:${this.escapeIcs(summary)}`,
          `DESCRIPTION:${this.escapeIcs(description)}`,
          `LOCATION:${this.escapeIcs(location)}`,
          schedule.status === 'Cancelado' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED',
          'TRANSP:OPAQUE',
          'BEGIN:VALARM',
          'TRIGGER:-P15D',
          'ACTION:DISPLAY',
          `DESCRIPTION:${this.escapeIcs(`Lembrete: Férias de ${staff.name} iniciam em 15 dias`)}`,
          'END:VALARM',
          'BEGIN:VALARM',
          'TRIGGER:-P7D',
          'ACTION:DISPLAY',
          `DESCRIPTION:${this.escapeIcs(`Lembrete: Férias de ${staff.name} iniciam em 7 dias`)}`,
          'END:VALARM',
          'BEGIN:VALARM',
          'TRIGGER:-P1D',
          'ACTION:DISPLAY',
          `DESCRIPTION:${this.escapeIcs(`Amanhã iniciam as férias de ${staff.name} (${staff.role})`)}`,
          'END:VALARM',
          'END:VEVENT'
        );
      }
    }

    rawLines.push('END:VCALENDAR');
    return rawLines.map((line) => this.foldIcsLine(line)).join('\r\n');
  }

  /**
   * Downloads .ics file directly in the browser
   */
  downloadIcs(fileName: string, content: string): void {
    if (typeof window === 'undefined') return;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(link.href);
  }

  private formatDateForGoogle(dateStr: string): string {
    return dateStr.replace(/-/g, '');
  }

  private formatDateForGoogleExclusive(dateStr: string): string {
    const parts = dateStr.split('-');
    const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    date.setDate(date.getDate() + 1);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  }

  private formatDisplayDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  }

  private escapeIcs(str: string): string {
    return str
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  private foldIcsLine(line: string): string {
    const encoder = new TextEncoder();
    if (encoder.encode(line).length <= 75) {
      return line;
    }
    const chunks: string[] = [];
    let current = '';
    let currentBytes = 0;
    const maxFirst = 75;
    const maxCont = 74;

    for (const ch of line) {
      const chBytes = encoder.encode(ch).length;
      const limit = chunks.length === 0 ? maxFirst : maxCont;
      if (currentBytes + chBytes > limit && current.length > 0) {
        chunks.push(current);
        current = ch;
        currentBytes = chBytes;
      } else {
        current += ch;
        currentBytes += chBytes;
      }
    }
    if (current.length > 0) {
      chunks.push(current);
    }
    return chunks.join('\r\n ');
  }
}

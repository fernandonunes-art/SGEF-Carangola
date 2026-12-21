import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppNotification, StaffMember, VacationPeriod, VacationSchedule } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { GoogleCalendar } from '../../services/google-calendar';

@Component({
  selector: 'app-calendar-sync-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-6">
      <!-- Top Integration Banner -->
      <div class="bg-gradient-to-r from-[#007a4d] to-[#015838] text-white p-6 rounded-2xl shadow-md border border-emerald-600/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div class="space-y-2 max-w-2xl">
          <div class="flex items-center gap-2">
            <span class="bg-white/20 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Google Workspace & Calendar
            </span>
            <span class="text-xs text-emerald-200">Sincronização Direta</span>
          </div>
          <h2 class="text-xl font-bold leading-tight">
            Integração com Google Calendar & Sistema de Notificações
          </h2>
          <p class="text-xs text-emerald-100/90 leading-relaxed">
            Sincronize as férias homologadas dos servidores da escola diretamente na sua agenda do Google. Todos os eventos contêm os dados funcionais, período de afastamento, substituto legal e alertas de lembrete com 15 dias, 7 dias e na véspera do início.
          </p>
        </div>

        <div class="flex flex-col sm:flex-row gap-2.5 shrink-0 w-full md:w-auto">
          <button
            type="button"
            (click)="exportWholeSchoolIcs()"
            class="px-4 py-2.5 bg-white text-[#007a4d] hover:bg-emerald-50 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <mat-icon class="text-base">download</mat-icon>
            <span>Baixar Agenda (.ics) da Escola</span>
          </button>
        </div>
      </div>

      <!-- Notification Rules Info Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-2">
            <mat-icon class="text-base">schedule</mat-icon>
          </div>
          <h4 class="font-bold text-xs text-slate-800">Alerta de 30 Dias</h4>
          <p class="text-[11px] text-slate-500 mt-1">
            Notificação para a Direção e Secretaria confirmarem a designação do substituto legal e prepararem o expediente.
          </p>
        </div>

        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center mb-2">
            <mat-icon class="text-base">notifications</mat-icon>
          </div>
          <h4 class="font-bold text-xs text-slate-800">Alerta de 15 Dias</h4>
          <p class="text-[11px] text-slate-500 mt-1">
            Lembrete no Google Calendar e e-mail institucional para o servidor conferir seus prazos e fechar notas/diários.
          </p>
        </div>

        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="w-8 h-8 rounded-lg bg-emerald-100 text-[#007a4d] flex items-center justify-center mb-2">
            <mat-icon class="text-base">alarm</mat-icon>
          </div>
          <h4 class="font-bold text-xs text-slate-800">Alerta de 7 Dias & Véspera</h4>
          <p class="text-[11px] text-slate-500 mt-1">
            Confirmação de assinatura da escala regulamentar e repasse de chaves/documentos ao substituto.
          </p>
        </div>

        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div class="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center mb-2">
            <mat-icon class="text-base">check_circle</mat-icon>
          </div>
          <h4 class="font-bold text-xs text-slate-800">Aviso de Retorno</h4>
          <p class="text-[11px] text-slate-500 mt-1">
            Aviso no dia do retorno ao exercício regular de funções para registro no livro de ponto da unidade escolar.
          </p>
        </div>
      </div>

      <!-- Quick Individual Sync Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 class="font-bold text-sm text-slate-800 flex items-center gap-2">
              <mat-icon class="text-[#007a4d]">sync</mat-icon>
              <span>Lançamentos Prontos para Sincronização no Google Calendar</span>
            </h3>
            <p class="text-xs text-slate-500">
              Clique em "Sincronizar no Google Calendar" em qualquer período para abrir o evento pré-preenchido com 1 clique.
            </p>
          </div>
          <span class="text-xs bg-emerald-50 text-[#007a4d] font-bold px-2.5 py-1 rounded-full border border-emerald-200">
            {{ totalPeriodsCount() }} Períodos Cadastrados
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="text-slate-400 font-semibold border-b border-slate-100 text-[11px]">
                <th class="pb-2">Servidor(a)</th>
                <th class="pb-2">Setor / Cargo</th>
                <th class="pb-2">Período de Férias</th>
                <th class="pb-2">Duração</th>
                <th class="pb-2">Retorno</th>
                <th class="pb-2">Substituto</th>
                <th class="pb-2 text-right">Ação Google Calendar</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (item of periodSyncRows(); track item.key) {
                <tr class="hover:bg-slate-50/70">
                  <td class="py-2.5 font-bold text-slate-900">
                    {{ item.staff.name }}
                    <span class="block text-[10px] text-slate-400 font-mono font-normal">MASP {{ item.staff.masp }}</span>
                  </td>
                  <td class="py-2.5 text-slate-600">
                    <div>{{ item.staff.role }}</div>
                    <span class="text-[10px] text-slate-400">{{ item.staff.department }}</span>
                  </td>
                  <td class="py-2.5 font-medium text-slate-800">
                    {{ formatDisplayDate(item.period.startDate) }} a {{ formatDisplayDate(item.period.endDate) }}
                    <span class="text-[10px] text-[#007a4d] block font-bold">({{ item.period.order }}º Período)</span>
                  </td>
                  <td class="py-2.5 font-semibold text-slate-700">
                    {{ item.period.days }} dias
                  </td>
                  <td class="py-2.5 text-slate-700 font-medium">
                    {{ formatDisplayDate(item.period.returnDate) }}
                  </td>
                  <td class="py-2.5 text-slate-500 text-[11px]">
                    {{ item.schedule.legalSubstitute || 'Sem substituição' }}
                  </td>
                  <td class="py-2.5 text-right">
                    <button
                      type="button"
                      (click)="syncToGoogleCalendar(item.schedule, item.period, item.staff)"
                      class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#007a4d] hover:bg-[#00633e] text-white font-semibold rounded-lg text-[11px] shadow-2xs transition-all cursor-pointer"
                    >
                      <mat-icon class="text-xs">calendar_today</mat-icon>
                      <span>Adicionar na Agenda</span>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="py-8 text-center text-slate-400">
                    Nenhum período de férias cadastrado para sincronizar.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Central de Notificações Completa -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2">
            <mat-icon class="text-[#007a4d]">notifications_active</mat-icon>
            <div>
              <h3 class="font-bold text-sm text-slate-800">Central de Notificações do Sistema</h3>
              <p class="text-xs text-slate-500">Histórico de alertas de proximidade, conflitos e homologações.</p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <!-- Filter by category -->
            <select
              [value]="selectedNotifCategory()"
              (change)="onCategoryChange($event)"
              class="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1 text-xs text-slate-700 font-medium focus:outline-none"
            >
              <option value="ALL">Todas as Categorias</option>
              <option value="conflito">Conflitos de Escala</option>
              <option value="proximidade">Proximidade de Férias</option>
              <option value="homologacao">Homologação Pendente</option>
            </select>

            <button
              type="button"
              (click)="vacationService.markAllNotificationsAsRead()"
              class="px-2.5 py-1 text-xs font-semibold text-[#007a4d] hover:bg-emerald-50 rounded-lg cursor-pointer"
            >
              Marcar todas como lidas
            </button>

            <button
              type="button"
              (click)="vacationService.clearNotifications()"
              class="px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-rose-600 rounded-lg cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>

        <div class="space-y-2">
          @for (notif of filteredNotifications(); track notif.id) {
            <div
              [class]="notif.read ? 'bg-slate-50/70 border-slate-200' : 'bg-emerald-50/40 border-l-4 border-l-[#007a4d] border-slate-200'"
              class="p-3.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors"
            >
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-slate-800">{{ notif.title }}</span>
                  <span class="text-[10px] text-slate-400">• {{ formatDisplayDate(notif.date) }}</span>
                </div>
                <p class="text-slate-600 leading-relaxed text-[11px]">{{ notif.message }}</p>
              </div>

              <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                @if (notif.actionText) {
                  <button
                    type="button"
                    (click)="handleAction(notif)"
                    class="px-3 py-1 bg-white hover:bg-emerald-50 border border-[#007a4d] text-[#007a4d] font-bold rounded-lg text-[11px] cursor-pointer"
                  >
                    {{ notif.actionText }}
                  </button>
                }
                @if (!notif.read) {
                  <button
                    type="button"
                    (click)="vacationService.markNotificationAsRead(notif.id)"
                    class="text-slate-400 hover:text-slate-600 text-[10px] underline cursor-pointer"
                  >
                    Lida
                  </button>
                }
              </div>
            </div>
          } @empty {
            <div class="p-8 text-center text-slate-400 text-xs">
              Nenhuma notificação encontrada no filtro atual.
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class CalendarSyncView {
  readonly vacationService = inject(VacationService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly selectedNotifCategory = signal<string>('ALL');

  readonly periodSyncRows = computed(() => {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const rows: { key: string; schedule: VacationSchedule; period: VacationPeriod; staff: StaffMember }[] = [];

    for (const sch of schedules) {
      const staff = staffMap.get(sch.staffId);
      if (!staff) continue;

      for (const p of sch.periods) {
        rows.push({
          key: `${sch.id}-${p.id}`,
          schedule: sch,
          period: p,
          staff,
        });
      }
    }
    return rows;
  });

  readonly totalPeriodsCount = computed(() => this.periodSyncRows().length);

  readonly filteredNotifications = computed(() => {
    const cat = this.selectedNotifCategory();
    const all = this.vacationService.notifications();
    if (cat === 'ALL') return all;
    return all.filter((n) => n.category === cat);
  });

  onCategoryChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target) {
      this.selectedNotifCategory.set(target.value);
    }
  }

  syncToGoogleCalendar(schedule: VacationSchedule, period: VacationPeriod, staff: StaffMember): void {
    const school = this.vacationService.currentSchool();
    const url = this.calendarService.getCalendarEventUrl(staff, period, school, schedule.status);
    if (typeof window !== 'undefined') {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (popup) {
        this.vacationService.markPeriodSynced(schedule.id, period.id);
      }
    }
  }

  exportWholeSchoolIcs(): void {
    const schs = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const school = this.vacationService.currentSchool();

    if (schs.length === 0) {
      this.vacationService.showToast('Nenhuma escala cadastrada para exportar.', 'info');
      return;
    }

    const icsContent = this.calendarService.generateIcs(schs, staffMap, school);
    const fileName = `escala_ferias_${school.code}_${this.vacationService.selectedExerciseYear()}.ics`;
    this.calendarService.downloadIcs(fileName, icsContent);
    this.vacationService.showToast(`Arquivo baixado (${fileName}). Pronto para importação no Google Calendar!`, 'success');
  }

  handleAction(notif: AppNotification): void {
    this.vacationService.markNotificationAsRead(notif.id);
    if (notif.actionType === 'homologate' && notif.scheduleId) {
      this.vacationService.homologateSchedule(notif.scheduleId);
    }
  }

  formatDisplayDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  StaffMember,
  VacationHistoryEntry,
  VacationPeriod,
  VacationSchedule,
  VacationScheduleStatus,
} from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { GoogleCalendar } from '../../services/google-calendar';
import { SchedulesMaintenanceView, MaintenanceMode } from '../schedules-maintenance-view/schedules-maintenance-view';
import { VacationAdjustmentReportComponent } from '../vacation-adjustment-report/vacation-adjustment-report';

@Component({
  selector: 'app-schedules-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, SchedulesMaintenanceView, VacationAdjustmentReportComponent],
  template: `
    <div class="space-y-4">
      <!-- Controls Bar -->
      <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-800 flex items-center gap-2">
            <mat-icon class="text-[#007a4d]">event_note</mat-icon>
            <span>Escalas de Férias Regulamentares Cadastradas</span>
          </h3>
          <p class="text-xs text-slate-500">
            {{ vacationService.currentSchool().name }} — Exercício {{ vacationService.selectedExerciseYear() }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <!-- Search input -->
          <div class="relative">
            <input
              type="text"
              [value]="searchQuery()"
              (input)="onSearchInput($event)"
              placeholder="Filtrar servidor..."
              class="bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#007a4d] w-40 sm:w-52"
            />
            <mat-icon class="text-slate-400 text-sm absolute left-2.5 top-2">search</mat-icon>
          </div>

          <!-- Status Filter -->
          <select
            [value]="selectedStatus()"
            (change)="onStatusFilterChange($event)"
            class="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none"
          >
            <option value="ALL">Todos os Status</option>
            <option value="Homologado">Homologados</option>
            <option value="Retificado">Retificados</option>
            <option value="Aguardando Homologação">Aguardando Homologação</option>
            <option value="Aguardando Homologação Ad-Hoc">Homologação Ad-Hoc</option>
            <option value="Em Gozo">Em Gozo Atual</option>
            <option value="Rascunho">Rascunho</option>
          </select>

          <!-- Add Schedule Button -->
          <button
            type="button"
            (click)="newSchedule.emit()"
            class="px-3 py-1.5 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
          >
            <mat-icon class="text-base">add</mat-icon>
            <span>Nova Escala</span>
          </button>

          <!-- Extemporaneous Button -->
          <button
            type="button"
            (click)="openExtemporaneousModal()"
            class="px-3 py-1.5 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            title="Inclusão fora da taxação anual com validação de carência de 11 meses"
          >
            <mat-icon class="text-base">person_add_alt</mat-icon>
            <span>+ Extemporâneo</span>
          </button>
        </div>
      </div>

      <!-- Schedules Cards / Table -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="bg-slate-50/90 text-slate-600 font-bold border-b border-slate-200/80 text-[11px] tracking-wide">
                <th class="py-3 px-4">Servidor(a)</th>
                <th class="py-3 px-3">Cargo / Setor</th>
                <th class="py-3 px-3">Período Aquisitivo</th>
                <th class="py-3 px-3">Períodos de Férias & Retorno</th>
                <th class="py-3 px-3">Substituto Eventual</th>
                <th class="py-3 px-3 text-center">Status</th>
                <th class="py-3 px-4 text-right">Ações & Google Calendar</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (item of filteredSchedules(); track item.schedule.id) {
                <tr class="hover:bg-slate-50/80 transition-colors">
                  <!-- Staff Info -->
                  <td class="py-3 px-4">
                    <div class="font-bold text-slate-900">{{ item.staff?.name }}</div>
                    <div class="text-[10px] text-slate-500 font-mono">MASP: {{ item.staff?.masp }}</div>
                  </td>

                  <!-- Role / Dept -->
                  <td class="py-3 px-3">
                    <div class="text-slate-800 font-medium">{{ item.staff?.role }}</div>
                    <span class="text-[10px] text-slate-400">{{ item.staff?.department }}</span>
                  </td>

                  <!-- Acquisition Period -->
                  <td class="py-3 px-3 text-slate-700 font-medium">
                    {{ item.schedule.acquisitionPeriod }}
                    <span class="block text-[10px] text-slate-400">Total: {{ item.schedule.totalDays }} dias</span>
                  </td>

                  <!-- Vacation Periods -->
                  <td class="py-3 px-3">
                    <div class="space-y-1.5">
                      @for (p of item.schedule.periods; track p.id) {
                        <div class="flex items-center gap-1.5 text-[11px]">
                          <span class="w-4 h-4 rounded-full bg-emerald-100 text-[#007a4d] flex items-center justify-center text-[9px] font-bold">
                            {{ p.order }}
                          </span>
                          <span class="font-semibold text-slate-800">
                            {{ formatDisplayDate(p.startDate) }} a {{ formatDisplayDate(p.endDate) }}
                          </span>
                          <span class="text-slate-500 text-[10px]">({{ p.days }}d)</span>
                          <button
                            type="button"
                            (click)="syncSinglePeriod(item.schedule, p)"
                            class="text-[#007a4d] hover:text-[#00633e] p-0.5 rounded hover:bg-emerald-50 transition-colors cursor-pointer"
                            title="Sincronizar este período no Google Calendar"
                          >
                            <mat-icon class="text-xs">calendar_today</mat-icon>
                          </button>
                        </div>
                        <div class="text-[10px] text-emerald-800 pl-5.5 font-medium">
                          ↳ Retorno: <strong>{{ formatDisplayDate(p.returnDate) }}</strong>
                        </div>
                      }
                    </div>
                  </td>

                  <!-- Legal Substitute -->
                  <td class="py-3 px-3 text-slate-600 text-[11px]">
                    <div>{{ item.schedule.legalSubstitute || 'Sem substituto' }}</div>
                    @if (item.schedule.observation) {
                      <div class="text-[10px] text-slate-400 italic mt-0.5 line-clamp-1" [title]="item.schedule.observation">
                        Obs: {{ item.schedule.observation }}
                      </div>
                    }
                  </td>

                  <!-- Status -->
                  <td class="py-3 px-3 text-center">
                    <div class="flex flex-col items-center gap-1">
                      <span
                        [class]="getStatusBadgeClass(item.schedule.status)"
                        class="text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap inline-flex items-center gap-1"
                      >
                        @if (item.schedule.status === 'Homologado') {
                          <mat-icon class="text-xs">verified</mat-icon>
                        } @else if (item.schedule.status === 'Retificado') {
                          <mat-icon class="text-xs">change_circle</mat-icon>
                        } @else if (item.schedule.status === 'Aguardando Homologação Ad-Hoc') {
                          <mat-icon class="text-xs">assignment_late</mat-icon>
                        } @else if (item.schedule.status === 'Aguardando Homologação') {
                          <mat-icon class="text-xs">hourglass_empty</mat-icon>
                        } @else if (item.schedule.status === 'Em Gozo') {
                          <mat-icon class="text-xs">beach_access</mat-icon>
                        }
                        <span>{{ item.schedule.status }}</span>
                      </span>

                      @if (item.schedule.urgencyTag) {
                        <span class="text-[9px] bg-amber-100 text-amber-900 border border-amber-300 font-bold px-1.5 py-0.2 rounded-md">
                          EXCEÇÃO &lt; 30D
                        </span>
                      }

                      @if (item.schedule.isExtemporaneous) {
                        <span class="text-[9px] bg-purple-100 text-purple-900 border border-purple-300 font-bold px-1.5 py-0.2 rounded-md">
                          EXTEMPORÂNEO
                        </span>
                      }
                    </div>
                  </td>

                  <!-- Actions -->
                  <td class="py-3 px-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                      <!-- Remarcação e Afastamento (se homologado ou retificado) -->
                      @if (item.schedule.status === 'Homologado' || item.schedule.status === 'Retificado') {
                        <button
                          type="button"
                          (click)="openRescheduleModal(item.schedule)"
                          class="p-1.5 text-blue-900 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Solicitar Remarcação de Período (com recálculo em dias úteis)"
                        >
                          <mat-icon class="text-sm">update</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="openLicenseModal(item.schedule)"
                          class="p-1.5 text-purple-800 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                          title="Injetar Afastamento Legal Prévio (LTS Art. 158 / Maternidade)"
                        >
                          <mat-icon class="text-sm">health_and_safety</mat-icon>
                        </button>
                      }

                      <!-- Quick Homologate -->
                      @if (item.schedule.status === 'Aguardando Homologação') {
                        <button
                          type="button"
                          (click)="vacationService.homologateSchedule(item.schedule.id)"
                          class="px-2.5 py-1 bg-emerald-50 text-[#007a4d] hover:bg-[#007a4d] hover:text-white font-bold rounded-lg text-[10px] border border-emerald-300 transition-colors flex items-center gap-1 cursor-pointer"
                          title="Homologar escala pela Direção"
                        >
                          <mat-icon class="text-xs">done_all</mat-icon>
                          <span>Homologar</span>
                        </button>
                      }

                      <!-- Termo Oficial A4 de Alteração / Inclusão Extemporânea -->
                      @if (canPrintAdjustmentReport(item.schedule)) {
                        <button
                          type="button"
                          (click)="openAdjustmentReport(item.schedule, item.staff || null)"
                          class="p-1.5 text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                          title="Termo de Alteração / Retificação / Inclusão Extemporânea (A4)"
                        >
                          <mat-icon class="text-sm">description</mat-icon>
                        </button>
                      }

                      <!-- Histórico de Alterações (Timeline Audit Trail) -->
                      <button
                        type="button"
                        (click)="toggleHistory(item.schedule.id)"
                        [class]="expandedHistoryScheduleId() === item.schedule.id ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-100'"
                        class="p-1.5 rounded-lg transition-colors cursor-pointer"
                        title="Histórico de Alterações"
                      >
                        <mat-icon class="text-sm">history</mat-icon>
                      </button>

                      <!-- Google Calendar Sync Button -->
                      <button
                        type="button"
                        (click)="syncAllPeriods(item.schedule)"
                        class="p-1.5 text-slate-500 hover:text-[#007a4d] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="Abrir no Google Calendar"
                      >
                        <mat-icon class="text-sm">event</mat-icon>
                      </button>

                      <!-- Edit Button -->
                      <button
                        type="button"
                        (click)="editSchedule.emit(item.schedule)"
                        class="p-1.5 text-slate-400 hover:text-[#007a4d] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="Editar Escala"
                      >
                        <mat-icon class="text-sm">edit</mat-icon>
                      </button>

                      <!-- Delete Button -->
                      <button
                        type="button"
                        (click)="deleteSchedule(item.schedule)"
                        class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Excluir Escala"
                      >
                        <mat-icon class="text-sm">delete</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>

                <!-- Linha Expansível: Histórico de Alterações -->
                @if (expandedHistoryScheduleId() === item.schedule.id) {
                  <tr class="bg-slate-50/90">
                    <td colspan="7" class="px-5 py-3.5 border-t border-slate-200">
                      <div class="space-y-2">
                        <div class="flex items-center justify-between">
                          <span class="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <mat-icon class="text-sm text-[#007a4d]">history</mat-icon>
                            <span>Histórico de Alterações (Audit Trail)</span>
                          </span>
                          <span class="text-[10px] text-slate-500 font-mono">
                            ID: {{ item.schedule.id }}
                          </span>
                        </div>

                        @if (item.schedule.changeLog && item.schedule.changeLog.length > 0) {
                          <div class="space-y-2 border-l-2 border-slate-300 pl-3 ml-1.5">
                            @for (log of item.schedule.changeLog; track log.id) {
                              <div class="bg-white border border-slate-200 rounded-xl p-2.5 text-[11px] space-y-1">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                  <span [class]="getHistoryBadgeClass(log.action)" class="px-2 py-0.5 rounded-md text-[10px] font-bold">
                                    {{ formatHistoryAction(log.action) }}
                                  </span>
                                  <span class="text-[10px] text-slate-500 font-mono tabular-nums">
                                    {{ formatIsoTimestamp(log.timestamp) }} · {{ log.operatorEmail }}
                                  </span>
                                </div>
                                @if (log.previousSchedule || log.newSchedule) {
                                  <div class="text-slate-700">
                                    @if (log.previousSchedule) {
                                      <span class="text-slate-500">De: {{ log.previousSchedule }}</span>
                                      <span class="mx-1.5 text-slate-400">→</span>
                                    }
                                    @if (log.newSchedule) {
                                      <span class="font-semibold text-slate-900">Para: {{ log.newSchedule }}</span>
                                    }
                                  </div>
                                }
                                <div class="text-slate-600">
                                  <strong>Justificativa:</strong> {{ log.justification }}
                                </div>
                              </div>
                            }
                          </div>
                        } @else {
                          <div class="text-[11px] text-slate-500 italic">
                            Lançamento original registrado em {{ formatIsoTimestamp(item.schedule.createdAt) }} sem retificações posteriores.
                          </div>
                        }
                      </div>
                    </td>
                  </tr>
                }
              } @empty {
                <tr>
                  <td colspan="7" class="py-10 text-center text-slate-400">
                    Nenhuma escala encontrada com os filtros atuais.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal de Gestão do Ciclo de Vida -->
      @if (maintenanceMode()) {
        <app-schedules-maintenance-view
          [mode]="maintenanceMode()"
          [targetSchedule]="maintenanceSchedule()"
          (closeModal)="closeMaintenanceModal()"
          (updated)="closeMaintenanceModal()"
        />
      }

      <!-- Termo Oficial A4 de Alteração / Inclusão Extemporânea -->
      @if (adjustmentReportItem(); as reportItem) {
        <app-vacation-adjustment-report
          [schedule]="reportItem.schedule"
          [staff]="reportItem.staff"
          (closed)="adjustmentReportItem.set(null)"
        />
      }

      <!-- Modal de Confirmação de Exclusão -->
      @if (confirmDeleteSchedule(); as target) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div class="bg-rose-700 text-white px-5 py-4 flex items-center gap-2.5">
              <mat-icon>delete</mat-icon>
              <h3 class="text-sm font-bold">Confirmar Exclusão de Escala</h3>
            </div>
            <div class="p-5 text-xs text-slate-700 leading-relaxed">
              Deseja realmente excluir a escala de férias de <strong>{{ target.staffName }}</strong>?
            </div>
            <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="confirmDeleteSchedule.set(null)"
                class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="executeDeleteSchedule()"
                class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <mat-icon class="text-sm">delete</mat-icon>
                <span>Excluir</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class SchedulesList {
  readonly vacationService = inject(VacationService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly newSchedule = output<void>();
  readonly editSchedule = output<VacationSchedule>();

  readonly searchQuery = signal<string>('');
  readonly selectedStatus = signal<string>('ALL');

  readonly maintenanceMode = signal<MaintenanceMode>(null);
  readonly maintenanceSchedule = signal<VacationSchedule | null>(null);
  readonly expandedHistoryScheduleId = signal<string | null>(null);
  readonly adjustmentReportItem = signal<{ schedule: VacationSchedule; staff: StaffMember | null } | null>(null);
  readonly confirmDeleteSchedule = signal<{ schedule: VacationSchedule; staffName: string } | null>(null);

  openRescheduleModal(schedule: VacationSchedule): void {
    this.maintenanceSchedule.set(schedule);
    this.maintenanceMode.set('reschedule');
  }

  openLicenseModal(schedule: VacationSchedule): void {
    this.maintenanceSchedule.set(schedule);
    this.maintenanceMode.set('license');
  }

  openExtemporaneousModal(): void {
    this.maintenanceSchedule.set(null);
    this.maintenanceMode.set('extemporaneous');
  }

  closeMaintenanceModal(): void {
    this.maintenanceMode.set(null);
    this.maintenanceSchedule.set(null);
  }

  toggleHistory(scheduleId: string): void {
    this.expandedHistoryScheduleId.update((cur) => (cur === scheduleId ? null : scheduleId));
  }

  canPrintAdjustmentReport(schedule: VacationSchedule): boolean {
    return (
      schedule.status === 'Retificado' ||
      schedule.status === 'Aguardando Homologação Ad-Hoc' ||
      Boolean(schedule.isExtemporaneous) ||
      Boolean(schedule.previousPeriodsSnapshot && schedule.previousPeriodsSnapshot.length > 0)
    );
  }

  openAdjustmentReport(schedule: VacationSchedule, staff: StaffMember | null): void {
    this.adjustmentReportItem.set({ schedule, staff });
  }

  formatHistoryAction(action: VacationHistoryEntry['action']): string {
    switch (action) {
      case 'CRIACAO':
        return 'Criação da Escala';
      case 'ALTERACAO_SOLICITADA':
        return 'Alteração / Remarcação';
      case 'HOMOLOGADA_DIPE':
        return 'Homologada';
      case 'REJEITADA':
        return 'Rejeitada';
      case 'EXCECAO_LICENCA':
        return 'Exceção por Licença Médica';
      default:
        return action;
    }
  }

  getHistoryBadgeClass(action: VacationHistoryEntry['action']): string {
    switch (action) {
      case 'CRIACAO':
        return 'bg-slate-100 text-slate-700 border border-slate-200';
      case 'ALTERACAO_SOLICITADA':
        return 'bg-indigo-50 text-indigo-800 border border-indigo-200';
      case 'HOMOLOGADA_DIPE':
        return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
      case 'REJEITADA':
        return 'bg-rose-50 text-rose-800 border border-rose-200';
      case 'EXCECAO_LICENCA':
        return 'bg-amber-50 text-amber-900 border border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  formatIsoTimestamp(iso: string): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  readonly filteredSchedules = computed(() => {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const q = this.searchQuery().toLowerCase().trim();
    const st = this.selectedStatus();

    return schedules
      .map((sch) => ({
        schedule: sch,
        staff: staffMap.get(sch.staffId),
      }))
      .filter((item) => {
        if (!item.staff) return false;
        if (st !== 'ALL' && item.schedule.status !== st) return false;
        if (q) {
          const matchName = item.staff.name.toLowerCase().includes(q);
          const matchMasp = item.staff.masp.toLowerCase().includes(q);
          const matchRole = item.staff.role.toLowerCase().includes(q);
          return matchName || matchMasp || matchRole;
        }
        return true;
      });
  });

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  onStatusFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target) {
      this.selectedStatus.set(target.value);
    }
  }

  getStatusBadgeClass(status: VacationScheduleStatus): string {
    switch (status) {
      case 'Homologado':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200/80';
      case 'Aguardando Homologação':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200/80';
      case 'Aguardando Homologação Ad-Hoc':
        return 'bg-purple-50 text-purple-700 border border-purple-200/80';
      case 'Rascunho':
        return 'bg-blue-50 text-blue-700 border border-blue-200/80';
      case 'Retificado':
        return 'bg-indigo-50 text-indigo-700 border border-indigo-200/80';
      case 'Em Gozo':
        return 'bg-blue-50 text-blue-700 border border-blue-200/80';
      case 'Concluído':
        return 'bg-slate-100 text-slate-700 border border-slate-200';
      default:
        return 'bg-slate-100 text-slate-600 border border-slate-200';
    }
  }

  syncSinglePeriod(schedule: VacationSchedule, period: VacationPeriod): void {
    const staff = this.vacationService.staffMap().get(schedule.staffId);
    if (!staff) return;

    const school = this.vacationService.currentSchool();
    const url = this.calendarService.getCalendarEventUrl(staff, period, school, schedule.status);
    if (typeof window !== 'undefined') {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (popup) {
        this.vacationService.markPeriodSynced(schedule.id, period.id);
      }
    }
  }

  syncAllPeriods(schedule: VacationSchedule): void {
    if (schedule.periods.length === 0) return;
    for (const period of schedule.periods) {
      this.syncSinglePeriod(schedule, period);
    }
  }

  deleteSchedule(schedule: VacationSchedule): void {
    const staff = this.vacationService.staffMap().get(schedule.staffId);
    this.confirmDeleteSchedule.set({
      schedule,
      staffName: staff?.name || 'servidor',
    });
  }

  executeDeleteSchedule(): void {
    const target = this.confirmDeleteSchedule();
    if (!target) return;
    this.vacationService.deleteSchedule(target.schedule.id);
    this.confirmDeleteSchedule.set(null);
  }

  formatDisplayDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  }
}

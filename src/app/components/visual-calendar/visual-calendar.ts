import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StaffMember, VacationPeriod, VacationSchedule } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { GoogleCalendar } from '../../services/google-calendar';

interface MonthMeta {
  index: number;
  name: string;
  shortName: string;
}

const MONTHS: MonthMeta[] = [
  { index: 1, name: 'Janeiro', shortName: 'Jan' },
  { index: 2, name: 'Fevereiro', shortName: 'Fev' },
  { index: 3, name: 'Março', shortName: 'Mar' },
  { index: 4, name: 'Abril', shortName: 'Abr' },
  { index: 5, name: 'Maio', shortName: 'Mai' },
  { index: 6, name: 'Junho', shortName: 'Jun' },
  { index: 7, name: 'Julho', shortName: 'Jul' },
  { index: 8, name: 'Agosto', shortName: 'Ago' },
  { index: 9, name: 'Setembro', shortName: 'Set' },
  { index: 10, name: 'Outubro', shortName: 'Out' },
  { index: 11, name: 'Novembro', shortName: 'Nov' },
  { index: 12, name: 'Dezembro', shortName: 'Dez' },
];

@Component({
  selector: 'app-visual-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-4">
      <!-- Controls Bar -->
      <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <mat-icon class="text-[#007a4d]">calendar_view_month</mat-icon>
            <span>Cronograma Anual de Afastamentos — {{ vacationService.selectedExerciseYear() }}</span>
          </h3>
          <p class="text-xs text-slate-500">
            Visão gráfica de cobertura mensal da equipe para prevenção de desfalques no expediente.
          </p>
        </div>

        <!-- Filter by Department -->
        <div class="flex items-center gap-2">
          <label for="deptFilter" class="text-xs font-semibold text-slate-600">Setor:</label>
          <select
            id="deptFilter"
            [value]="selectedDepartment()"
            (change)="onDepartmentChange($event)"
            class="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-[#007a4d]"
          >
            <option value="ALL">Todos os Setores Administrativos</option>
            <option value="Secretaria Escolar">Secretaria Escolar (ATB / Secretário)</option>
            <option value="Serviços Gerais e Limpeza">Apoio e Serviços Gerais (ASB)</option>
          </select>
        </div>
      </div>

      <!-- Yearly Timeline Grid -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <div class="min-w-[840px]">
            <!-- Header Row with 12 Months -->
            <div class="grid grid-cols-13 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700 text-center py-2.5">
              <div class="col-span-3 text-left pl-4 font-bold text-slate-900">
                Servidor & Cargo
              </div>
              @for (m of months; track m.index) {
                <div class="col-span-1 border-l border-slate-200">
                  <span class="block text-[11px] uppercase">{{ m.shortName }}</span>
                </div>
              }
            </div>

            <!-- Staff Rows -->
            <div class="divide-y divide-slate-100">
              @for (row of filteredRows(); track row.staff.id) {
                <div class="grid grid-cols-13 items-center py-2 hover:bg-slate-50/80 transition-colors">
                  <!-- Staff Info Column -->
                  <div class="col-span-3 pl-4 pr-2">
                    <div class="font-bold text-xs text-slate-900 truncate">
                      {{ row.staff.name }}
                    </div>
                    <div class="text-[10px] text-slate-500 flex items-center gap-1 truncate">
                      <span>{{ row.staff.role }}</span>
                      <span>•</span>
                      <span class="font-mono">{{ row.staff.masp }}</span>
                    </div>
                  </div>

                  <!-- 12 Months Track Cells -->
                  @for (m of months; track m.index) {
                    <div class="col-span-1 h-12 border-l border-slate-100 p-1 flex flex-col justify-center relative">
                      @for (p of getPeriodsForMonth(row.schedule, m.index); track p.id) {
                        <button
                          type="button"
                          (click)="openGoogleCalendar(row.staff, p)"
                          [title]="'Férias: ' + p.days + ' dias (' + formatDisplayDate(p.startDate) + ' a ' + formatDisplayDate(p.endDate) + '). Clique para abrir no Google Calendar!'"
                          class="w-full bg-[#007a4d] hover:bg-[#00633e] text-white text-[9px] font-bold py-1 px-1.5 rounded-lg truncate shadow-xs flex items-center justify-between gap-0.5 cursor-pointer transition-transform active:scale-95 text-left"
                        >
                          <span class="truncate">{{ p.days }}d</span>
                          <mat-icon class="text-[10px] w-2.5 h-2.5">event</mat-icon>
                        </button>
                      }
                    </div>
                  }
                </div>
              } @empty {
                <div class="p-8 text-center text-xs text-slate-400">
                  Nenhum servidor encontrado para o filtro selecionado.
                </div>
              }
            </div>
          </div>
        </div>

        <!-- Legend Footer -->
        <div class="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div class="flex items-center gap-4">
            <span class="flex items-center gap-1.5">
              <span class="w-3 h-3 rounded bg-[#007a4d]"></span>
              <span>Período de Férias Regulamentares (Clique no bloco para abrir no Google Calendar)</span>
            </span>
          </div>
          <span class="text-[11px] text-slate-500">
            Ano Letivo / Exercício {{ vacationService.selectedExerciseYear() }}
          </span>
        </div>
      </div>

      <!-- Monthly Summary Cards -->
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        @for (m of months; track m.index) {
          @let awayStaff = getAwayStaffInMonth(m.index);
          <div class="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-shadow">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-bold text-slate-800">{{ m.name }}</span>
              <span
                [class]="awayStaff.length > 0 ? 'bg-emerald-100 text-[#007a4d]' : 'bg-slate-100 text-slate-500'"
                class="font-black text-[10px] px-1.5 py-0.5 rounded-md"
              >
                {{ awayStaff.length }} em férias
              </span>
            </div>

            @if (awayStaff.length > 0) {
              <div class="space-y-1 mt-2">
                @for (s of awayStaff; track s.name) {
                  <div class="text-[10px] text-slate-600 truncate flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#007a4d] shrink-0"></span>
                    <span class="truncate">{{ s.name }}</span>
                  </div>
                }
              </div>
            } @else {
              <p class="text-[10px] text-slate-400 mt-2 italic">Expediente regular</p>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class VisualCalendar {
  readonly vacationService = inject(VacationService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly months = MONTHS;
  readonly selectedDepartment = signal<string>('ALL');

  readonly filteredRows = computed(() => {
    const staffList = this.vacationService.currentSchoolStaff();
    const schedules = this.vacationService.currentSchoolSchedules();
    const dept = this.selectedDepartment();

    const scheduleMap = new Map<string, VacationSchedule>();
    for (const sch of schedules) {
      scheduleMap.set(sch.staffId, sch);
    }

    return staffList
      .filter((s) => dept === 'ALL' || s.department === dept)
      .map((staff) => ({
        staff,
        schedule: scheduleMap.get(staff.id) || null,
      }));
  });

  onDepartmentChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target) {
      this.selectedDepartment.set(target.value);
    }
  }

  private periodOverlapsMonth(p: VacationPeriod, monthIndex: number): boolean {
    if (!p.startDate || !p.endDate) return false;
    const sParts = p.startDate.split('-');
    const eParts = p.endDate.split('-');
    if (sParts.length !== 3 || eParts.length !== 3) return false;

    const startY = parseInt(sParts[0], 10);
    const startM = parseInt(sParts[1], 10);
    const endY = parseInt(eParts[0], 10);
    const endM = parseInt(eParts[1], 10);
    if (isNaN(startY) || isNaN(startM) || isNaN(endY) || isNaN(endM)) return false;

    const targetYear = this.vacationService.selectedExerciseYear();
    const targetYm = targetYear * 12 + monthIndex;
    const startYm = startY * 12 + startM;
    const endYm = endY * 12 + endM;

    return targetYm >= startYm && targetYm <= endYm;
  }

  getPeriodsForMonth(schedule: VacationSchedule | null, monthIndex: number): VacationPeriod[] {
    if (!schedule) return [];
    return schedule.periods.filter((p) => this.periodOverlapsMonth(p, monthIndex));
  }

  getAwayStaffInMonth(monthIndex: number): { name: string; role: string }[] {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const list: { name: string; role: string }[] = [];

    for (const sch of schedules) {
      const staff = staffMap.get(sch.staffId);
      if (!staff) continue;

      const hasPeriodInMonth = sch.periods.some((p) => this.periodOverlapsMonth(p, monthIndex));
      if (hasPeriodInMonth) {
        list.push({ name: staff.name, role: staff.role });
      }
    }
    return list;
  }

  openGoogleCalendar(staff: StaffMember, period: VacationPeriod): void {
    const school = this.vacationService.currentSchool();
    const url = this.calendarService.getCalendarEventUrl(staff, period, school);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  formatDisplayDate(dateStr: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  }
}

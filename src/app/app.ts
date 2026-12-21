import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Header } from './components/header/header';
import { DashboardOverview } from './components/dashboard-overview/dashboard-overview';
import { SchedulesList } from './components/schedules-list/schedules-list';
import { VisualCalendar } from './components/visual-calendar/visual-calendar';
import { StaffView } from './components/staff-view/staff-view';
import { VacationReport } from './components/vacation-report/vacation-report';
import { CalendarSyncView } from './components/calendar-sync-view/calendar-sync-view';
import { CarangolaScaleView } from './components/carangola-scale-view/carangola-scale-view';
import { ScheduleModal } from './components/schedule-modal/schedule-modal';
import { StaffModal } from './components/staff-modal/staff-modal';
import { LoginView } from './components/login-view/login-view';
import { ManualsView } from './components/manuals-view/manuals-view';
import { AdminTaxadoresView } from './components/admin-taxadores-view/admin-taxadores-view';
import { ViradaAnoView } from './components/virada-ano-view/virada-ano-view';
import { StaffMember, VacationSchedule } from './models/vacation.model';
import { VacationService } from './services/vacation';
import { AuthService } from './services/auth';
import { ThemeService } from './services/theme';

export type ActiveTab = 'staff' | 'virada_ano' | 'schedules' | 'timeline' | 'report' | 'carangola' | 'overview' | 'admin_taxadores' | 'calendar_sync' | 'manuals';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    Header,
    LoginView,
    CarangolaScaleView,
    DashboardOverview,
    SchedulesList,
    VisualCalendar,
    StaffView,
    VacationReport,
    CalendarSyncView,
    ManualsView,
    AdminTaxadoresView,
    ViradaAnoView,
    ScheduleModal,
    StaffModal,
    RouterOutlet,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly vacationService = inject(VacationService);
  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);

  readonly currentTab = signal<ActiveTab>('staff');

  private previousAuth = false;

  constructor() {
    effect(() => {
      const isAuth = this.authService.isAuthenticated();
      if (isAuth && !this.previousAuth) {
        if (this.authService.isAdmin()) {
          this.currentTab.set('admin_taxadores');
          void this.authService.loadTaxadores();
        } else if (this.authService.isTaxador()) {
          this.currentTab.set('overview');
        } else {
          this.currentTab.set('staff'); // Perfil Escola inicia por Quadro de Servidores (1ª aba)
        }
      }
      this.previousAuth = isAuth;
    });
  }

  // Modals state
  readonly isScheduleModalOpen = signal(false);
  readonly editingSchedule = signal<VacationSchedule | null>(null);

  readonly isStaffModalOpen = signal(false);
  readonly editingStaff = signal<StaffMember | null>(null);
  readonly staffModalTargetYear = signal<number | null>(null);

  setTab(tab: ActiveTab): void {
    if (tab === 'admin_taxadores' && !this.authService.isAdmin()) {
      this.vacationService.showToast(
        'Acesso negado: área restrita à Administração Geral SGEF.',
        'error'
      );
      return;
    }
    if (tab === 'overview' && !this.authService.isTaxador()) {
      this.vacationService.showToast(
        'Acesso negado: painel regional exclusivo para Taxadores DIPE e Admin.',
        'error'
      );
      return;
    }
    this.currentTab.set(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  openNewScheduleModal(): void {
    this.editingSchedule.set(null);
    this.isScheduleModalOpen.set(true);
  }

  openEditScheduleModal(schedule: VacationSchedule): void {
    this.editingSchedule.set(schedule);
    this.isScheduleModalOpen.set(true);
  }

  closeScheduleModal(): void {
    this.isScheduleModalOpen.set(false);
    this.editingSchedule.set(null);
  }

  onScheduleSaved(): void {
    this.closeScheduleModal();
  }

  openNewStaffModal(): void {
    this.editingStaff.set(null);
    this.staffModalTargetYear.set(null);
    this.isStaffModalOpen.set(true);
  }

  openNewStaffModalForYear(year: number): void {
    this.editingStaff.set(null);
    this.staffModalTargetYear.set(year);
    this.isStaffModalOpen.set(true);
  }

  openEditStaffModal(staff: StaffMember): void {
    this.editingStaff.set(staff);
    this.staffModalTargetYear.set(staff.exerciseYear ?? null);
    this.isStaffModalOpen.set(true);
  }

  closeStaffModal(): void {
    this.isStaffModalOpen.set(false);
    this.editingStaff.set(null);
    this.staffModalTargetYear.set(null);
  }

  onStaffSaved(): void {
    this.closeStaffModal();
  }

  onStaffSavedAndSchedule(staff: StaffMember): void {
    const year = staff.exerciseYear ?? this.vacationService.selectedExerciseYear();
    this.closeStaffModal();
    this.handleScheduleForStaff(staff.id, year);
  }

  handleScheduleForStaff(staffId: string, exerciseYear?: number): void {
    const targetYear = exerciseYear ?? this.vacationService.selectedExerciseYear();
    if (exerciseYear !== undefined && this.vacationService.selectedExerciseYear() !== exerciseYear) {
      this.vacationService.setExerciseYear(exerciseYear);
    }

    const preselectedSchedule: VacationSchedule = {
      id: '',
      staffId,
      schoolId: this.vacationService.selectedSchoolId(),
      acquisitionPeriod: `${targetYear - 1}/${targetYear}`,
      exerciseYear: targetYear,
      fractionType: 'integral_25',
      totalDays: 25,
      periods: [
        {
          id: 'prd-temp-1',
          order: 1,
          days: 25,
          startDate: '',
          endDate: '',
          returnDate: '',
          status: 'Programado',
        },
      ],
      status: 'Aguardando Homologação',
      createdAt: new Date().toISOString(),
    };
    this.editingSchedule.set(preselectedSchedule);
    this.isScheduleModalOpen.set(true);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StaffMember } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';

@Component({
  selector: 'app-staff-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-4">
      <!-- Toolbar -->
      <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-800 flex items-center gap-2">
            <mat-icon class="text-[#007a4d]">badge</mat-icon>
            <span>Quadro de Servidores da Unidade Escolar — Exercício {{ vacationService.selectedExerciseYear() }}</span>
          </h3>
          <p class="text-xs text-slate-500">
            {{ vacationService.currentSchool().name }} — Total de {{ vacationService.currentSchoolStaff().length }} servidores registrados no exercício {{ vacationService.selectedExerciseYear() }}.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <!-- Search input -->
          <div class="relative">
            <input
              type="text"
              [value]="searchQuery()"
              (input)="onSearchInput($event)"
              placeholder="Buscar por nome ou MASP..."
              class="bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#007a4d] w-48 sm:w-64"
            />
            <mat-icon class="text-slate-400 text-sm absolute left-2.5 top-2">search</mat-icon>
          </div>



          <!-- Add Staff Button -->
          <button
            type="button"
            (click)="addStaff.emit()"
            class="px-3.5 py-1.5 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
          >
            <mat-icon class="text-base">person_add</mat-icon>
            <span>Novo Servidor</span>
          </button>
        </div>
      </div>

      <!-- Staff Grid Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 text-[11px]">
                <th class="py-3 px-4">Nome & MASP</th>
                <th class="py-3 px-3">Cargo / Função</th>
                <th class="py-3 px-3">Setor</th>
                <th class="py-3 px-3">Vínculo</th>
                <th class="py-3 px-3">Status de Férias {{ vacationService.selectedExerciseYear() }}</th>
                <th class="py-3 px-3">Contato</th>
                <th class="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (staff of filteredStaff(); track staff.id) {
                @let hasSchedule = hasVacationSchedule(staff.id);
                <tr class="hover:bg-slate-50/70 transition-colors">
                  <td class="py-3 px-4">
                    <div class="font-bold text-slate-900">{{ staff.name }}</div>
                    <div class="text-[10px] text-slate-500 font-mono">MASP: {{ staff.masp }}</div>
                  </td>
                  <td class="py-3 px-3">
                    <div class="text-slate-800 font-medium">{{ staff.role }}</div>
                    <span class="text-[10px] text-slate-400">{{ staff.roleCategory }}</span>
                  </td>
                  <td class="py-3 px-3 text-slate-700">
                    {{ staff.department }}
                  </td>
                  <td class="py-3 px-3">
                    <span
                      [class]="staff.contractType === 'Efetivo' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'"
                      class="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    >
                      {{ staff.contractType }}
                    </span>
                  </td>
                  <td class="py-3 px-3">
                    @if (hasSchedule) {
                      <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        <mat-icon class="text-xs">check_circle</mat-icon>
                        <span>Escala Lançada</span>
                      </span>
                    } @else {
                      <button
                        type="button"
                        (click)="scheduleForStaff.emit(staff.id)"
                        class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 transition-colors cursor-pointer"
                      >
                        <mat-icon class="text-xs">add_alarm</mat-icon>
                        <span>Pendente (Lançar)</span>
                      </button>
                    }
                  </td>
                  <td class="py-3 px-3 text-slate-500 text-[11px]">
                    <div>{{ staff.email }}</div>
                    <div class="text-[10px] text-slate-400">{{ staff.phone || '—' }}</div>
                  </td>
                  <td class="py-3 px-4 text-right">
                    <div class="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        (click)="editStaff.emit(staff)"
                        class="p-1.5 text-slate-400 hover:text-[#007a4d] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="Editar Servidor"
                      >
                        <mat-icon class="text-sm">edit</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="confirmDeleteStaff.set(staff)"
                        class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Excluir Servidor"
                      >
                        <mat-icon class="text-sm">delete</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="py-8 text-center text-slate-400">
                    Nenhum servidor encontrado com o termo pesquisado.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      @if (confirmDeleteStaff(); as staffToDelete) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div class="bg-rose-700 text-white px-5 py-4 flex items-center gap-2.5">
              <mat-icon>person_remove</mat-icon>
              <h3 class="text-sm font-bold">Remover Servidor do Exercício {{ vacationService.selectedExerciseYear() }}</h3>
            </div>
            <div class="p-5 space-y-2 text-xs text-slate-700 leading-relaxed">
              <p>
                Deseja realmente remover <strong>{{ staffToDelete.name }}</strong> (MASP: {{ staffToDelete.masp }}) do exercício <strong>{{ vacationService.selectedExerciseYear() }}</strong>?
              </p>
              <p class="text-[11px] text-slate-500">
                Esta ação remove apenas o vínculo deste exercício e suas respectivas escalas de {{ vacationService.selectedExerciseYear() }}, preservando registros de anos anteriores.
              </p>
            </div>
            <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="confirmDeleteStaff.set(null)"
                class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="executeDeleteStaff()"
                class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <mat-icon class="text-sm">delete</mat-icon>
                <span>Confirmar Exclusão</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class StaffView {
  readonly vacationService = inject(VacationService);

  readonly addStaff = output<void>();
  readonly editStaff = output<StaffMember>();
  readonly scheduleForStaff = output<string>();


  readonly searchQuery = signal<string>('');
  readonly confirmDeleteStaff = signal<StaffMember | null>(null);

  readonly filteredStaff = computed(() => {
    const list = this.vacationService.currentSchoolStaff();
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.masp.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  });

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  hasVacationSchedule(staffId: string): boolean {
    const schedules = this.vacationService.currentSchoolSchedules();
    return schedules.some((s) => s.staffId === staffId);
  }

  executeDeleteStaff(): void {
    const staff = this.confirmDeleteStaff();
    if (!staff) return;
    this.vacationService.deleteStaff(staff.id);
    this.confirmDeleteStaff.set(null);
  }
}

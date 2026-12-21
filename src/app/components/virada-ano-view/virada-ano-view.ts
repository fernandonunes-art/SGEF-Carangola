import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VacationService } from '../../services/vacation';
import { StaffMember } from '../../models/vacation.model';

@Component({
  selector: 'app-virada-ano-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-6">
      <!-- Top Banner / Exercise Configuration -->
      <div class="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="inline-flex items-center gap-2 bg-emerald-50 text-[#007a4d] px-3 py-1 rounded-full text-xs font-bold mb-2">
            <mat-icon class="text-sm">autorenew</mat-icon>
            <span>Módulo Oficial SEE/MG — Virada de Exercício</span>
          </div>
          <h2 class="text-lg font-black text-slate-900 tracking-tight">
            Virada de Ano / Nova Escala de Férias
          </h2>
          <p class="text-xs text-slate-500 mt-0.5">
            {{ vacationService.currentSchool().name }} (Cód. {{ vacationService.currentSchool().code }})
          </p>
        </div>

        <!-- Exercise Year Configuration Bar -->
        <div class="flex flex-wrap items-end gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div>
            <label for="originYear" class="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Ano de Origem (Anterior)
            </label>
            <select
              id="originYear"
              [value]="originYear()"
              (change)="onOriginYearChange($event)"
              class="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d] cursor-pointer"
            >
              @for (yr of originYearOptions; track yr) {
                <option [value]="yr">{{ yr }}</option>
              }
            </select>
          </div>

          <div class="flex items-center justify-center pb-2 text-slate-400">
            <mat-icon>arrow_forward</mat-icon>
          </div>

          <div>
            <label for="targetYear" class="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Ano de Destino (Novo)
            </label>
            <select
              id="targetYear"
              [value]="targetYear()"
              (change)="onTargetYearChange($event)"
              class="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-[#007a4d] focus:outline-none focus:ring-2 focus:ring-[#007a4d] cursor-pointer"
            >
              @for (yr of targetYearOptions; track yr) {
                <option [value]="yr">{{ yr }}</option>
              }
            </select>
          </div>

          <button
            type="button"
            (click)="openCopyConfirmation()"
            [disabled]="selectedCopyableOriginStaff().length === 0 || originYear() >= targetYear()"
            class="px-4 py-2 bg-[#007a4d] hover:bg-[#00633e] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            title="Copiar cadastros selecionados do ano de origem para o novo exercício"
          >
            <mat-icon class="text-base">content_copy</mat-icon>
            <span>COPIAR CADASTROS PARA NOVA ESCALA ({{ selectedCopyableOriginStaff().length }})</span>
          </button>
        </div>
      </div>

      <!-- Info Card about Historical Preservation -->
      <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
        <mat-icon class="text-blue-700 mt-0.5 shrink-0">info</mat-icon>
        <div class="text-xs text-blue-950 leading-relaxed space-y-1">
          <p class="font-bold">Regras de Preservação Histórica e Independência Anual:</p>
          <p>
            A cópia aproveita os dados cadastrais de <strong>{{ originYear() }}</strong> para criar uma nova base independente em <strong>{{ targetYear() }}</strong>, sem apagar ou alterar os registros e relatórios de anos anteriores, sem gerar cadastros duplicados (verificação por MASP) e sem lançar períodos de férias automaticamente.
          </p>
        </div>
      </div>

      <!-- STEP 1: Selection of Origin Year Staff -->
      <div class="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span class="w-6 h-6 rounded-lg bg-slate-800 text-white flex items-center justify-center text-xs font-black">1</span>
              <span>Selecionar Servidores do Exercício de Origem ({{ originYear() }})</span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">
              {{ originStaff().length }} servidor(es) em {{ originYear() }} · {{ selectedCopyableOriginStaff().length }} selecionado(s) para copiar para {{ targetYear() }}.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                [checked]="isAllCopyableSelected()"
                [disabled]="copyableOriginStaff().length === 0"
                (change)="toggleSelectAllOrigin($event)"
                class="w-4 h-4 rounded text-[#007a4d] focus:ring-[#007a4d] border-slate-300 cursor-pointer"
              />
              <span>Selecionar todos os disponíveis ({{ copyableOriginStaff().length }})</span>
            </label>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200 text-[11px]">
                <th class="py-3 px-4 w-12 text-center">Copiar</th>
                <th class="py-3 px-4">Nome & MASP</th>
                <th class="py-3 px-3">Cargo / Função</th>
                <th class="py-3 px-3">Setor</th>
                <th class="py-3 px-3">Vínculo</th>
                <th class="py-3 px-4 text-right">Situação em {{ targetYear() }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (staff of originStaff(); track staff.id) {
                @let alreadyExists = isMaspInTargetYear(staff.masp);
                @let isChecked = !alreadyExists && !deselectedOriginIds().has(staff.id);
                <tr [class]="alreadyExists ? 'bg-slate-50/60 opacity-75' : 'hover:bg-emerald-50/30'" class="transition-colors">
                  <td class="py-3 px-4 text-center">
                    <input
                      type="checkbox"
                      [checked]="isChecked"
                      [disabled]="alreadyExists"
                      (change)="toggleOriginStaff(staff.id, $event)"
                      class="w-4 h-4 rounded text-[#007a4d] focus:ring-[#007a4d] border-slate-300 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </td>
                  <td class="py-3 px-4">
                    <div class="font-bold text-slate-900">{{ staff.name }}</div>
                    <div class="text-[10px] text-slate-500 font-mono">MASP: {{ staff.masp }}</div>
                  </td>
                  <td class="py-3 px-3">
                    <div class="text-slate-800 font-medium">{{ staff.role }}</div>
                    <span class="text-[10px] text-slate-400">{{ staff.roleCategory }}</span>
                  </td>
                  <td class="py-3 px-3 text-slate-700">{{ staff.department }}</td>
                  <td class="py-3 px-3">
                    <span
                      [class]="staff.contractType === 'Efetivo' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'"
                      class="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    >
                      {{ staff.contractType }}
                    </span>
                  </td>
                  <td class="py-3 px-4 text-right">
                    @if (alreadyExists) {
                      <span class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        <mat-icon class="text-xs">verified</mat-icon>
                        <span>Já cadastrado em {{ targetYear() }}</span>
                      </span>
                    } @else if (isChecked) {
                      <span class="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                        Pronto para copiar
                      </span>
                    } @else {
                      <span class="text-[10px] text-slate-400">Não selecionado</span>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="py-10 text-center text-slate-400">
                    Nenhum servidor cadastrado no exercício de origem ({{ originYear() }}) para esta escola.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- STEP 2: Target Year Preparation & Scale Generation -->
      <div class="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span class="w-6 h-6 rounded-lg bg-[#007a4d] text-white flex items-center justify-center text-xs font-black">2</span>
              <span>Preparação do Quadro e Nova Escala — Exercício {{ targetYear() }}</span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">
              Servidores na base de {{ targetYear() }}: <strong>{{ targetStaff().length }}</strong> · Escalas lançadas em {{ targetYear() }}: <strong>{{ targetSchedules().length }}</strong>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Search in Target Year -->
            <div class="relative">
              <input
                type="text"
                [value]="targetSearchQuery()"
                (input)="onTargetSearchInput($event)"
                placeholder="Filtrar em {{ targetYear() }}..."
                class="bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#007a4d] w-44"
              />
              <mat-icon class="text-slate-400 text-sm absolute left-2.5 top-1.5">search</mat-icon>
            </div>

            <!-- Include New Staff directly in Target Year -->
            <button
              type="button"
              (click)="addStaffForYear.emit(targetYear())"
              class="px-3.5 py-2 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <mat-icon class="text-base">person_add</mat-icon>
              <span>Incluir Novo Servidor ({{ targetYear() }})</span>
            </button>

            <!-- Generate Annual Timeline for Target Year -->
            <button
              type="button"
              (click)="openTimelineForTargetYear()"
              class="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <mat-icon class="text-base">calendar_view_month</mat-icon>
              <span>Gerar Cronograma Anual</span>
            </button>

            <!-- Official PDF Report for Target Year -->
            <button
              type="button"
              (click)="openReportForTargetYear()"
              class="px-3.5 py-2 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <mat-icon class="text-base">picture_as_pdf</mat-icon>
              <span>Emitir Relatório Oficial (PDF)</span>
            </button>
          </div>
        </div>

        <!-- Target Year Staff Table -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200 text-[11px]">
                <th class="py-3 px-4">Nome & MASP</th>
                <th class="py-3 px-3">Cargo / Função</th>
                <th class="py-3 px-3">Setor</th>
                <th class="py-3 px-3">Vínculo</th>
                <th class="py-3 px-3">Exercício</th>
                <th class="py-3 px-3">Escala {{ targetYear() }}</th>
                <th class="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (staff of filteredTargetStaff(); track staff.id) {
                @let hasSchedule = hasTargetYearSchedule(staff.id);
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
                  <td class="py-3 px-3 font-bold text-emerald-700 tabular-nums">
                    {{ staff.exerciseYear ?? targetYear() }}
                  </td>
                  <td class="py-3 px-3">
                    @if (hasSchedule) {
                      <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        <mat-icon class="text-xs">check_circle</mat-icon>
                        <span>Escala Lançada</span>
                      </span>
                    } @else {
                      <button
                        type="button"
                        (click)="launchScheduleForTargetYear(staff.id)"
                        class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-full border border-amber-200 transition-colors cursor-pointer"
                      >
                        <mat-icon class="text-xs">add_alarm</mat-icon>
                        <span>Lançar Escala {{ targetYear() }}</span>
                      </button>
                    }
                  </td>
                  <td class="py-3 px-4 text-right">
                    <div class="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        (click)="editStaff.emit(staff)"
                        class="p-1.5 text-slate-400 hover:text-[#007a4d] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="Atualizar Dados Cadastrais (apenas {{ targetYear() }})"
                      >
                        <mat-icon class="text-sm">edit</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="confirmRemoveStaff.set(staff)"
                        class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Retirar do Quadro de {{ targetYear() }}"
                      >
                        <mat-icon class="text-sm">delete</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="py-12 text-center text-slate-400">
                    Nenhum servidor na base do exercício {{ targetYear() }}. Selecione os servidores acima e clique em <strong>"COPIAR CADASTROS PARA NOVA ESCALA"</strong> ou inclua um novo servidor.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- In-App Confirmation Modal: Copy Staff -->
      @if (showCopyConfirmModal()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div class="bg-[#007a4d] text-white px-5 py-4 flex items-center gap-2.5">
              <mat-icon>content_copy</mat-icon>
              <h3 class="text-sm font-bold">Confirmar Cópia de Cadastros (Virada de Ano)</h3>
            </div>
            <div class="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
              <p>
                Você está prestes a copiar <strong>{{ selectedCopyableOriginStaff().length }} cadastro(s)</strong> do exercício <strong>{{ originYear() }}</strong> para preparar a nova escala de <strong>{{ targetYear() }}</strong>.
              </p>
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-[11px] text-slate-600">
                <div>• Os registros originais de {{ originYear() }} serão mantidos intactos.</div>
                <div>• Servidores já existentes em {{ targetYear() }} (mesmo MASP) não serão duplicados.</div>
                <div>• Nenhuma escala de férias será gerada automaticamente sem conferência.</div>
              </div>
            </div>
            <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="showCopyConfirmModal.set(false)"
                class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="executeRolloverCopy()"
                class="px-4 py-2 bg-[#007a4d] hover:bg-[#00633e] text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <mat-icon class="text-sm">check</mat-icon>
                <span>Confirmar Cópia</span>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- In-App Confirmation Modal: Remove Staff from Target Year -->
      @if (confirmRemoveStaff(); as staffToRemove) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div class="bg-rose-700 text-white px-5 py-4 flex items-center gap-2.5">
              <mat-icon>person_remove</mat-icon>
              <h3 class="text-sm font-bold">Retirar Servidor do Exercício {{ targetYear() }}</h3>
            </div>
            <div class="p-5 space-y-2 text-xs text-slate-700 leading-relaxed">
              <p>
                Deseja retirar <strong>{{ staffToRemove.name }}</strong> (MASP: {{ staffToRemove.masp }}) apenas da base do exercício <strong>{{ targetYear() }}</strong>?
              </p>
              <p class="text-[11px] text-slate-500">
                Os dados históricos deste servidor em exercícios anteriores permanecerão preservados.
              </p>
            </div>
            <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="confirmRemoveStaff.set(null)"
                class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="executeRemoveStaff()"
                class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <mat-icon class="text-sm">delete</mat-icon>
                <span>Retirar de {{ targetYear() }}</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class ViradaAnoView {
  readonly vacationService = inject(VacationService);

  readonly navigateToTab = output<string>();
  readonly addStaffForYear = output<number>();
  readonly editStaff = output<StaffMember>();
  readonly scheduleForStaffInYear = output<{ staffId: string; year: number }>();

  readonly originYearOptions = [2026, 2027, 2028, 2029];
  readonly targetYearOptions = [2027, 2028, 2029, 2030];

  readonly originYear = signal<number>(2027);
  readonly targetYear = signal<number>(2028);
  readonly deselectedOriginIds = signal<Set<string>>(new Set());
  readonly targetSearchQuery = signal<string>('');
  readonly showCopyConfirmModal = signal<boolean>(false);
  readonly confirmRemoveStaff = signal<StaffMember | null>(null);

  private readonly normalizeMasp = (masp: string) =>
    masp.replace(/\D/g, '') || masp.trim().toLowerCase();

  readonly originStaff = computed(() => {
    const schoolId = this.vacationService.selectedSchoolId();
    const yr = this.originYear();
    this.vacationService.staffMembers();
    return this.vacationService.getStaffBySchoolAndYear(schoolId, yr);
  });

  readonly targetStaff = computed(() => {
    const schoolId = this.vacationService.selectedSchoolId();
    const yr = this.targetYear();
    this.vacationService.staffMembers();
    return this.vacationService.getStaffBySchoolAndYear(schoolId, yr);
  });

  readonly targetSchedules = computed(() => {
    const schoolId = this.vacationService.selectedSchoolId();
    const yr = this.targetYear();
    this.vacationService.schedules();
    return this.vacationService.getSchedulesBySchoolAndYear(schoolId, yr);
  });

  private readonly targetMaspsSet = computed(() => {
    return new Set(this.targetStaff().map((s) => this.normalizeMasp(s.masp)));
  });

  readonly copyableOriginStaff = computed(() => {
    const existing = this.targetMaspsSet();
    return this.originStaff().filter((s) => !existing.has(this.normalizeMasp(s.masp)));
  });

  readonly selectedCopyableOriginStaff = computed(() => {
    const deselected = this.deselectedOriginIds();
    return this.copyableOriginStaff().filter((s) => !deselected.has(s.id));
  });

  readonly isAllCopyableSelected = computed(() => {
    const copyable = this.copyableOriginStaff();
    if (copyable.length === 0) return false;
    return this.selectedCopyableOriginStaff().length === copyable.length;
  });

  readonly filteredTargetStaff = computed(() => {
    const list = this.targetStaff();
    const q = this.targetSearchQuery().toLowerCase().trim();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.masp.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  });

  isMaspInTargetYear(masp: string): boolean {
    return this.targetMaspsSet().has(this.normalizeMasp(masp));
  }

  hasTargetYearSchedule(staffId: string): boolean {
    return this.targetSchedules().some((sch) => sch.staffId === staffId);
  }

  onOriginYearChange(event: Event): void {
    const yr = parseInt((event.target as HTMLSelectElement).value, 10);
    this.originYear.set(yr);
    this.deselectedOriginIds.set(new Set());
    if (this.targetYear() <= yr) {
      this.targetYear.set(yr + 1);
    }
  }

  onTargetYearChange(event: Event): void {
    const yr = parseInt((event.target as HTMLSelectElement).value, 10);
    this.targetYear.set(yr);
  }

  onTargetSearchInput(event: Event): void {
    this.targetSearchQuery.set((event.target as HTMLInputElement).value);
  }

  toggleSelectAllOrigin(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.deselectedOriginIds.set(new Set());
    } else {
      this.deselectedOriginIds.set(new Set(this.copyableOriginStaff().map((s) => s.id)));
    }
  }

  toggleOriginStaff(staffId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.deselectedOriginIds.update((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.delete(staffId);
      } else {
        next.add(staffId);
      }
      return next;
    });
  }

  openCopyConfirmation(): void {
    const orig = this.originYear();
    const dest = this.targetYear();
    if (orig >= dest) {
      this.vacationService.showToast('O ano de destino deve ser posterior ao ano de origem.', 'error');
      return;
    }
    if (this.selectedCopyableOriginStaff().length === 0) {
      this.vacationService.showToast('Selecione ao menos um servidor disponível para copiar.', 'info');
      return;
    }
    this.showCopyConfirmModal.set(true);
  }

  executeRolloverCopy(): void {
    const orig = this.originYear();
    const dest = this.targetYear();
    const selectedIds = this.selectedCopyableOriginStaff().map((s) => s.id);

    const result = this.vacationService.copyStaffToExerciseYear({
      schoolId: this.vacationService.selectedSchoolId(),
      originYear: orig,
      targetYear: dest,
      staffIds: selectedIds,
    });

    this.showCopyConfirmModal.set(false);
    this.deselectedOriginIds.set(new Set());

    if (result.copiedCount > 0) {
      const skippedText = result.skippedCount > 0 ? ` (${result.skippedCount} duplicado(s) ignorado(s)).` : '.';
      this.vacationService.showToast(
        `${result.copiedCount} servidor(es) copiado(s) de ${orig} para o exercício ${dest}${skippedText}`,
        'success'
      );
    } else {
      this.vacationService.showToast(
        `Nenhum novo servidor copiado. Todos os selecionados já constam no exercício ${dest}.`,
        'info'
      );
    }
  }

  executeRemoveStaff(): void {
    const staff = this.confirmRemoveStaff();
    if (!staff) return;
    this.vacationService.deleteStaff(staff.id);
    this.confirmRemoveStaff.set(null);
  }

  launchScheduleForTargetYear(staffId: string): void {
    const yr = this.targetYear();
    this.vacationService.setExerciseYear(yr);
    this.scheduleForStaffInYear.emit({ staffId, year: yr });
  }

  openTimelineForTargetYear(): void {
    this.vacationService.setExerciseYear(this.targetYear());
    this.navigateToTab.emit('timeline');
  }

  openReportForTargetYear(): void {
    this.vacationService.setExerciseYear(this.targetYear());
    this.navigateToTab.emit('report');
  }
}

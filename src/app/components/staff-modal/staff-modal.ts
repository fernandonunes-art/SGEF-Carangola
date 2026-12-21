import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { StaffMember } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { formatDateBr, parseDateBrOrIso } from '../../utils/date-utils';
import { LegalVacationValidator } from '../../utils/legal-vacation-validator';

@Component({
  selector: 'app-staff-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <!-- Header -->
        <div class="bg-[#007a4d] text-white px-5 py-4 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <mat-icon class="text-white text-lg">person_add</mat-icon>
            </div>
            <div>
              <h3 class="text-base font-bold">
                {{ editingStaff() ? 'Editar Servidor(a) Administrativo' : 'Cadastrar Servidor(a) — Quadro Administrativo' }}
              </h3>
              <p class="text-xs text-emerald-100">
                {{ vacationService.currentSchool().name }} · Cód. {{ vacationService.currentSchool().code }} · Exercício {{ editingStaff()?.exerciseYear ?? targetExerciseYear() ?? vacationService.selectedExerciseYear() }}
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Form Body -->
        <form [formGroup]="form" (ngSubmit)="onSubmit(false)" class="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          <!-- BLOCO 1 (INÍCIO OBRIGATÓRIO): DADOS CONTRATUAIS E CARÊNCIA DE 11 MESES (LEI Nº 23.750/2020) -->
          <div class="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 font-bold text-slate-900 text-xs">
                <mat-icon class="text-[#007a4d] text-base">assignment_ind</mat-icon>
                <span>1. Dados Contratuais & Análise de Carência (Lei Estadual nº 23.750/2020)</span>
              </div>
              <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Etapa Obrigatória</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="contractType" class="block font-semibold text-slate-700 mb-1">
                  Tipo de Vínculo Funcional <span class="text-rose-500">*</span>
                </label>
                <select
                  id="contractType"
                  formControlName="contractType"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                >
                  <option value="Efetivo">Efetivo (Quadro Permanente SEE/MG)</option>
                  <option value="Designado / Convocado">Contratado / Convocado (Lei nº 23.750/2020)</option>
                </select>
              </div>

              <div>
                <label for="role" class="block font-semibold text-slate-700 mb-1">
                  Cargo Formal Administrativo <span class="text-rose-500">*</span>
                </label>
                <select
                  id="role"
                  formControlName="role"
                  (change)="onFormalRoleChange($event)"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                >
                  <option value="Assistente Técnico de Educação Básica (ATB)">ATB — Assistente Técnico de Educação Básica</option>
                  <option value="Auxiliar de Serviços de Educação Básica (ASB)">ASB — Auxiliar de Serviços de Educação Básica</option>
                  <option value="Secretário(a) de Escola">Secretário(a) de Escola</option>
                  <option value="Analista / Técnico da Educação (ANE/ASE/TDE)">ANE / ASE / TDE — Analista e Técnico Administrativo</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="contractStartDate" class="block font-semibold text-slate-700 mb-1">
                  Início do Contrato / Admissão <span class="text-rose-500">*</span>
                </label>
                <input
                  id="contractStartDate"
                  type="date"
                  formControlName="contractStartDate"
                  class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <div>
                <label for="contractEndDate" class="block font-semibold text-slate-700 mb-1">
                  Término Previsto do Contrato
                </label>
                <input
                  id="contractEndDate"
                  type="date"
                  formControlName="contractEndDate"
                  class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>
            </div>

            <div>
              <label for="admissionDate" class="block font-semibold text-slate-700 mb-1">
                Data de Admissão / Exercício Ininterrupto na Rede <span class="text-rose-500">*</span>
              </label>
              <input
                id="admissionDate"
                type="date"
                formControlName="admissionDate"
                class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
              />
            </div>

            <div class="flex items-center gap-2 pt-1">
              <input
                id="isProrogation"
                type="checkbox"
                formControlName="isProrogation"
                class="w-4 h-4 rounded text-[#007a4d] focus:ring-[#007a4d] border-slate-300 cursor-pointer"
              />
              <label for="isProrogation" class="text-xs font-semibold text-slate-700 cursor-pointer">
                Contrato de Prorrogação / Exercício Ininterrupto na Rede (Dispensa carência de 11 meses e permite gozo no ano subsequente até o término do contrato)
              </label>
            </div>



            <!-- Validador Reativo de Período Aquisitivo (11 Meses) -->
            @if (isIncompleteGracePeriod()) {
              <div class="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-[11px] flex items-start gap-2.5">
                <mat-icon class="text-amber-700 text-base shrink-0 mt-0.5">gpp_bad</mat-icon>
                <div class="leading-relaxed">
                  <strong>Servidor em período aquisitivo ({{ calculatedServedMonths() }} meses de exercício).</strong>
                  Direito a férias regulamentares será adquirido em
                  <strong class="font-mono text-amber-950">{{ formatDisplayDate(acquisitionDateFormatted()) }}</strong>.
                  Inclusão de férias bloqueada até o cumprimento da carência (Memorando-Circular nº 20/2023).
                </div>
              </div>
            } @else {
              <div class="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] flex items-center gap-2">
                <mat-icon class="text-emerald-700 text-base">verified</mat-icon>
                <span>
                  Carência de 11 meses cumprida ({{ calculatedServedMonths() }} meses de efetivo exercício). Servidor habilitado para agendar 25 dias úteis.
                </span>
              </div>
            }
          </div>

          <!-- BLOCO 2: IDENTIFICAÇÃO FUNCIONAL E CONTATO -->
          <div class="space-y-3">
            <div class="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <mat-icon class="text-slate-600 text-base">person</mat-icon>
              <span>2. Identificação Funcional e Lotação</span>
            </div>

            <div>
              <label for="name" class="block font-semibold text-slate-700 mb-1">
                Nome Completo do Servidor <span class="text-rose-500">*</span>
              </label>
              <input
                id="name"
                type="text"
                formControlName="name"
                placeholder="Ex: Ana Paula Guimarães Ferreira"
                class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="masp" class="block font-semibold text-slate-700 mb-1">
                  MASP (Matrícula MG) <span class="text-rose-500">*</span>
                </label>
                <input
                  id="masp"
                  type="text"
                  formControlName="masp"
                  placeholder="Ex: 1.234.567-8"
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <div>
                <label for="department" class="block font-semibold text-slate-700 mb-1">
                  Setor / Lotação na Escola (Cargo Formal) <span class="text-rose-500">*</span>
                </label>
                <input
                  id="department"
                  type="text"
                  formControlName="department"
                  placeholder="Ex: ATB — Assistente Técnico de Educação Básica"
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="email" class="block font-semibold text-slate-700 mb-1">
                  E-mail (Institucional ou Particular) <span class="text-rose-500">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  formControlName="email"
                  placeholder="nome&#64;educacao.mg.gov.br ou particular&#64;gmail.com"
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <div>
                <label for="phone" class="block font-semibold text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  id="phone"
                  type="text"
                  formControlName="phone"
                  placeholder="(32) 98765-4321"
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>
            </div>
          </div>

          <!-- Footer Buttons -->
          <div class="pt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              (click)="closeModal.emit()"
              class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-medium text-xs transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="form.invalid"
              class="px-4 py-2.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <mat-icon class="text-base">save</mat-icon>
              <span>{{ editingStaff() ? 'Atualizar Cadastro' : 'Salvar Cadastro' }}</span>
            </button>
            <button
              type="button"
              (click)="onSubmit(true)"
              [disabled]="form.invalid || isIncompleteGracePeriod()"
              [title]="isIncompleteGracePeriod() ? 'Bloqueado: servidor ainda não cumpriu 11 meses de carência' : 'Salvar servidor e prosseguir para lançamento de férias'"
              class="px-4 py-2.5 bg-[#007a4d] hover:bg-[#00633e] disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <mat-icon class="text-base">{{ isIncompleteGracePeriod() ? 'lock' : 'event_available' }}</mat-icon>
              <span>{{ isIncompleteGracePeriod() ? 'Férias Bloqueadas (< 11 meses)' : 'Salvar e Agendar Férias' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class StaffModal {
  readonly vacationService = inject(VacationService);

  readonly editingStaff = input<StaffMember | null>(null);
  readonly targetExerciseYear = input<number | null>(null);
  readonly closeModal = output<void>();
  readonly saved = output<StaffMember>();
  readonly saveAndSchedule = output<StaffMember>();

  readonly form = new FormGroup({
    contractType: new FormControl<'Efetivo' | 'Designado / Convocado'>('Efetivo', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    contractNumber: new FormControl<string>('', { nonNullable: true }),
    contractStartDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    contractEndDate: new FormControl<string>('', { nonNullable: true }),
    admissionDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    roleCategory: new FormControl<'Administrativo' | 'Apoio' | 'Gestão'>(
      'Administrativo',
      { nonNullable: true, validators: [Validators.required] }
    ),
    role: new FormControl<string>('Assistente Técnico de Educação Básica (ATB)', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    masp: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    department: new FormControl<string>('Secretaria Escolar', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    phone: new FormControl<string>('', { nonNullable: true }),
    isProrogation: new FormControl<boolean>(false, { nonNullable: true }),
  });

  readonly contractTypeSignal = signal<'Efetivo' | 'Designado / Convocado'>('Efetivo');
  readonly admissionValue = signal<string>('');
  readonly contractStartValue = signal<string>('');

  private readonly effectiveStartDate = computed(() => {
    return this.admissionValue() || this.contractStartValue();
  });

  readonly calculatedServedMonths = computed(() => {
    const startStr = this.effectiveStartDate();
    if (!startStr) return 0;
    const todayIso = new Date().toISOString().split('T')[0];
    const check = LegalVacationValidator.validateGracePeriod(
      {
        masp: this.form.controls.masp.value || '',
        contractType: this.contractTypeSignal(),
        admissionDate: startStr,
        isProrogation: this.form.controls.isProrogation.value,
      },
      todayIso
    );
    return check.servedMonths ?? 0;
  });

  readonly isIncompleteGracePeriod = computed(() => {
    if (!this.effectiveStartDate()) return true;
    return this.calculatedServedMonths() < 11;
  });

  readonly acquisitionDateFormatted = computed(() => {
    const startStr = this.effectiveStartDate();
    if (!startStr) return '';
    const d = parseDateBrOrIso(startStr);
    d.setMonth(d.getMonth() + 11);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  constructor() {
    this.form.controls.contractType.valueChanges.subscribe((v) => this.contractTypeSignal.set(v));
    this.form.controls.contractStartDate.valueChanges.subscribe((val) => {
      this.contractStartValue.set(val);
      if (val && !this.form.controls.admissionDate.value) {
        this.form.controls.admissionDate.setValue(val);
        this.admissionValue.set(val);
      }
    });
    this.form.controls.admissionDate.valueChanges.subscribe((val) => {
      this.admissionValue.set(val);
    });

    effect(() => {
      const staff = this.editingStaff();
      if (staff) {
        const start = staff.contractStartDate || staff.admissionDate || '';
        this.contractTypeSignal.set(staff.contractType);
        this.contractStartValue.set(start);
        this.admissionValue.set(staff.admissionDate || start);
        this.form.patchValue({
          name: staff.name,
          masp: staff.masp,
          roleCategory: (staff.roleCategory as 'Administrativo' | 'Apoio' | 'Gestão') || 'Administrativo',
          role: staff.role,
          department: staff.department,
          email: staff.email,
          phone: staff.phone || '',
          contractType: staff.contractType,
          admissionDate: staff.admissionDate || start,
          contractStartDate: start,
          contractEndDate: staff.contractEndDate || '',
          contractNumber: staff.contractNumber || '',
          isProrogation: staff.isProrogation || false,
        });
      } else {
        this.contractTypeSignal.set('Efetivo');
        this.contractStartValue.set('');
        this.admissionValue.set('');
        this.form.reset({
          contractType: 'Efetivo',
          contractNumber: '',
          contractStartDate: '',
          contractEndDate: '',
          admissionDate: '',
          roleCategory: 'Administrativo',
          role: 'Assistente Técnico de Educação Básica (ATB)',
          name: '',
          masp: '',
          department: 'Secretaria Escolar',
          email: '',
          phone: '',
          isProrogation: false,
        });
      }
    });
  }

  onFormalRoleChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const roleVal = target.value;
    if (roleVal.includes('ASB')) {
      this.form.patchValue({ roleCategory: 'Apoio', department: 'Serviços Gerais e Limpeza' });
    } else if (roleVal.includes('Secretário')) {
      this.form.patchValue({ roleCategory: 'Gestão', department: 'Secretaria Escolar' });
    } else {
      this.form.patchValue({ roleCategory: 'Administrativo', department: 'Secretaria Escolar' });
    }
  }

  onSubmit(proceedToSchedule = false): void {
    if (this.form.invalid) return;
    if (proceedToSchedule && this.isIncompleteGracePeriod()) return;

    const values = this.form.getRawValue();
    const editing = this.editingStaff();
    const cargoFormal = values.role.includes('ASB')
      ? 'ASBD1/A'
      : values.role.includes('Secretário')
        ? 'SEC-ESC'
        : values.role.includes('ANE')
          ? 'ANE-SRE'
          : 'ATBD1/A';

    let resultStaff: StaffMember;
    if (editing) {
      resultStaff = {
        ...editing,
        ...values,
        cargoFormal,
      };
      this.vacationService.updateStaff(resultStaff);
    } else {
      resultStaff = this.vacationService.addStaff({
        ...values,
        cargoFormal,
        schoolId: this.vacationService.selectedSchoolId(),
        exerciseYear: this.targetExerciseYear() ?? this.vacationService.selectedExerciseYear(),
      });
    }

    if (proceedToSchedule) {
      this.saveAndSchedule.emit(resultStaff);
    } else {
      this.saved.emit(resultStaff);
    }
  }

  formatDisplayDate(dateStr: string | Date | null | undefined): string {
    return formatDateBr(dateStr);
  }
}

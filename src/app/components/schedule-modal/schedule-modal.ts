import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  TOTAL_WORKING_DAYS,
  VacationFractionType,
  VacationSchedule,
  VacationScheduleStatus,
} from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { GoogleCalendar } from '../../services/google-calendar';
import { LegalVacationValidator, ValidationResult } from '../../utils/legal-vacation-validator';
import { formatDateBr } from '../../utils/date-utils';

interface PeriodFormItem {
  order: number;
  days: number;
  startDate: string;
  endDate: string;
  returnDate: string;
}

@Component({
  selector: 'app-schedule-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <!-- Modal Header -->
        <div class="bg-blue-900 text-white px-5 py-4 flex items-center justify-between border-b border-blue-950/40">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <mat-icon class="text-white text-lg">event_note</mat-icon>
            </div>
            <div>
              <h3 class="text-base font-bold">
                {{ editingSchedule()?.id ? 'Editar Escala de Férias' : 'Lançar Escala de Férias Regulamentares (25 Dias Úteis)' }}
              </h3>
              <p class="text-xs text-blue-200">
                {{ vacationService.currentSchool().name }} · Exercício {{ effectiveExerciseYear() }}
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

        <!-- Modal Body (Scrollable) -->
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          <!-- Step 1: Servidor selection -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="sm:col-span-2">
              <label for="staffId" class="block font-semibold text-slate-700 mb-1">
                Servidor(a) Escolar (Quadro Administrativo) <span class="text-rose-500">*</span>
              </label>
              <select
                id="staffId"
                formControlName="staffId"
                (change)="onStaffSelected($event)"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              >
                <option value="">Selecione o servidor...</option>
                @for (staff of vacationService.currentSchoolStaff(); track staff.id) {
                  <option [value]="staff.id">
                    {{ staff.name }} (MASP: {{ staff.masp }} - {{ staff.role }})
                  </option>
                }
              </select>
            </div>

            <!-- Auto-populated staff card preview -->
            @if (selectedStaff(); as staff) {
              <div class="sm:col-span-2 bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div>
                  <span class="font-bold text-slate-900">{{ staff.name }}</span>
                  <div class="text-slate-600 text-[11px] mt-0.5">
                    MASP: <strong class="text-slate-700">{{ staff.masp }}</strong> · Setor: <strong>{{ staff.department }}</strong> · Vínculo: <strong>{{ staff.contractType }}</strong> (Admissão: {{ formatDisplayDate(admissionDateSignal()) }})
                  </div>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-900 text-white shadow-2xs">
                  {{ staff.role }}
                </span>
              </div>

              <!-- Banner de Carência -->
              @if (isInvalidGracePeriod()) {
                <div class="sm:col-span-2 p-3 bg-rose-50/90 border border-rose-200 text-rose-800 rounded-xl shadow-xs flex items-start gap-2.5">
                  <div class="w-7 h-7 rounded-lg bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                    <mat-icon class="text-base">gpp_bad</mat-icon>
                  </div>
                  <div class="flex-1">
                    <div class="font-bold text-xs text-rose-900">
                      Conformidade Legal: Carência de 11 Meses Incompleta
                    </div>
                    <p class="text-[11px] text-rose-700 leading-relaxed mt-0.5">
                      {{ graceValidationResult().message }}
                    </p>
                  </div>
                </div>
              } @else {
                <div class="sm:col-span-2 bg-emerald-50/80 border border-emerald-200/80 p-2.5 rounded-xl text-emerald-800 text-[11px] flex items-center gap-2 font-medium shadow-2xs">
                  <mat-icon class="text-emerald-600 text-base">verified</mat-icon>
                  <span>Requisito legal atendido: {{ currentServedMonths() }} meses de efetivo exercício (mínimo de 11 meses cumprido).</span>
                </div>
              }
            }

            <div>
              <label for="acquisitionPeriod" class="block font-semibold text-slate-700 mb-1">
                Período Aquisitivo <span class="text-rose-500">*</span>
              </label>
              <select
                id="acquisitionPeriod"
                formControlName="acquisitionPeriod"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              >
                @for (period of availableAcquisitionPeriods(); track period) {
                  <option [value]="period">{{ period.replace('/', ' / ') }}</option>
                }
              </select>
            </div>

            <!-- Pergunta explícita: Deseja dividir o período de férias? -->
            <div>
              <span class="block font-semibold text-slate-700 mb-1">
                Deseja dividir o período de férias? <span class="text-rose-500">*</span>
              </span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="setSplitChoice(false)"
                  [class]="!isSplitMode()
                    ? 'bg-blue-900 text-white border-blue-900 font-bold'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                  class="px-2.5 py-2 border rounded-xl text-[11px] transition-all cursor-pointer text-center"
                >
                  Não — Período Único
                </button>
                <button
                  type="button"
                  (click)="setSplitChoice(true)"
                  [class]="isSplitMode()
                    ? 'bg-blue-900 text-white border-blue-900 font-bold'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                  class="px-2.5 py-2 border rounded-xl text-[11px] transition-all cursor-pointer text-center"
                >
                  Sim — 2 Frações
                </button>
              </div>
            </div>

            @if (isSplitMode()) {
              <div class="sm:col-span-2">
                <label for="fractionType" class="block font-semibold text-slate-700 mb-1">
                  Combinação de Fracionamento (Memorando-Circular nº 20/2023) <span class="text-rose-500">*</span>
                </label>
                <select
                  id="fractionType"
                  formControlName="fractionType"
                  (change)="onFractionTypeChange($event)"
                  class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                >
                  <option value="fracionado_15_10">2 Frações — 15 + 10 Dias Úteis</option>
                  <option value="fracionado_10_15">2 Frações — 10 + 15 Dias Úteis</option>
                  <option value="fracionado_12_13">2 Frações — 12 + 13 Dias Úteis</option>
                  <option value="personalizado">Personalizado (mínimo 10 dias por fração, soma = 25 dias úteis)</option>
                </select>
              </div>
            }
          </div>

          <!-- Periods Definition (Clean Initial States & Dynamic Smooth Expansion) -->
          <div class="border border-slate-200/80 rounded-xl p-3.5 bg-slate-50/50 space-y-3">
            <div class="flex items-center justify-between border-b border-slate-200/80 pb-2">
              <span class="font-bold text-slate-800 flex items-center gap-1.5">
                <mat-icon class="text-blue-900 text-base">date_range</mat-icon>
                <span>Períodos de Gozo Programados (Total: {{ currentTotalDays() }} / {{ REQUIRED_TOTAL_DAYS }} dias úteis)</span>
              </span>
              <span class="text-[11px] text-slate-500">Preencha a data inicial desejada</span>
            </div>

            <!-- 1º Período (Sempre Visível) -->
            @if (periodItems()[0]; as item1) {
              <div class="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs space-y-2 transition-all">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold text-blue-900 flex items-center gap-1.5">
                    <span class="w-5 h-5 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center text-[10px] font-black">
                      1
                    </span>
                    <span>1º Período — {{ item1.days }} dias úteis</span>
                  </span>
                  @if (isSplitMode() && form.controls.fractionType.value === 'personalizado') {
                    <div class="flex items-center gap-1.5">
                      <label for="days-0" class="text-[11px] text-slate-600 font-medium">Dias:</label>
                      <input
                        id="days-0"
                        type="number"
                        min="10"
                        max="15"
                        [value]="item1.days"
                        (input)="onCustomFirstFractionDaysChange($event)"
                        class="w-16 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 tabular-nums"
                      />
                    </div>
                  }
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <label for="start-0" class="block font-medium text-slate-600 mb-0.5">
                      Data de Início (1º Período): <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="start-0"
                      type="date"
                      [value]="item1.startDate"
                      (change)="onPeriodStartDateChange(0, $event)"
                      class="w-full bg-slate-50/70 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                      required
                    />
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">
                      Último Dia de Férias:
                    </span>
                    <div class="bg-slate-100/80 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-semibold flex items-center tabular-nums">
                      {{ item1.endDate ? formatDisplayDate(item1.endDate) : 'Selecione a data inicial...' }}
                    </div>
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">
                      Retorno ao Trabalho:
                    </span>
                    <div class="bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5 text-xs text-emerald-800 font-bold flex items-center tabular-nums">
                      {{ item1.returnDate ? formatDisplayDate(item1.returnDate) : '—' }}
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- 2º Período (Expansão Dinâmica Suave via @if) -->
            @if (periodItems()[1]; as item2) {
              <div class="bg-white p-3 rounded-xl border border-blue-200 shadow-2xs space-y-2 transition-all">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold text-blue-900 flex items-center gap-1.5">
                    <span class="w-5 h-5 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center text-[10px] font-black">
                      2
                    </span>
                    <span>2º Período (Fração Complementar) — {{ item2.days }} dias úteis</span>
                  </span>
                  <span class="text-[10px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded">
                    Mínimo 10 dias úteis
                  </span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <label for="start-1" class="block font-medium text-slate-600 mb-0.5">
                      Data de Início (2º Período): <span class="text-rose-500">*</span>
                    </label>
                    <input
                      id="start-1"
                      type="date"
                      [value]="item2.startDate"
                      (change)="onPeriodStartDateChange(1, $event)"
                      class="w-full bg-slate-50/70 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                      required
                    />
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">
                      Último Dia de Férias:
                    </span>
                    <div class="bg-slate-100/80 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-semibold flex items-center tabular-nums">
                      {{ item2.endDate ? formatDisplayDate(item2.endDate) : 'Selecione a data inicial...' }}
                    </div>
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">
                      Retorno ao Trabalho:
                    </span>
                    <div class="bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5 text-xs text-emerald-800 font-bold flex items-center tabular-nums">
                      {{ item2.returnDate ? formatDisplayDate(item2.returnDate) : '—' }}
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Erro de validação regulamentar (25 dias / sequência / contrato) -->
          @if (scheduleComplianceError(); as err) {
            <div class="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] flex items-center gap-2 font-semibold">
              <mat-icon class="text-rose-600 text-base shrink-0">error</mat-icon>
              <span>{{ err }}</span>
            </div>
          }

          <!-- Alerta de Sobreposição / Continuidade -->
          @if (detectedOverlaps().length > 0) {
            <div class="bg-amber-50 border border-amber-300 p-3 rounded-xl text-amber-900 space-y-1">
              <div class="flex items-center gap-1.5 font-bold text-xs">
                <mat-icon class="text-amber-600 text-sm">warning</mat-icon>
                <span>Atenção: Possível Sobreposição de Escala Detectada</span>
              </div>
              @for (c of detectedOverlaps(); track c) {
                <p class="text-[11px] text-amber-800 leading-tight">
                  · O colega <strong>{{ c.name }}</strong> ({{ c.role }}) já possui férias marcadas no mesmo setor durante este intervalo.
                </p>
              }
            </div>
          }

          <!-- Substitute and Observations -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="legalSubstitute" class="block font-semibold text-slate-700 mb-1">
                Substituto Legal Eventual
              </label>
              <input
                id="legalSubstitute"
                type="text"
                formControlName="legalSubstitute"
                placeholder="Ex: Nome do colega ou cargo de substituição"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              />
            </div>

            <div>
              <label for="substituteMasp" class="block font-semibold text-slate-700 mb-1">
                MASP do Substituto
              </label>
              <input
                id="substituteMasp"
                type="text"
                formControlName="substituteMasp"
                placeholder="Ex: 1.234.567-8"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              />
            </div>

            <div class="sm:col-span-2">
              <label for="observation" class="block font-semibold text-slate-700 mb-1">
                Observações Regulamentares
              </label>
              <textarea
                id="observation"
                formControlName="observation"
                rows="2"
                placeholder="Ex: Escala escalonada para garantia do atendimento ao público / Autorização da chefia imediata"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              ></textarea>
            </div>

            <div>
              <label for="status" class="block font-semibold text-slate-700 mb-1">
                Status da Escala <span class="text-rose-500">*</span>
              </label>
              <select
                id="status"
                formControlName="status"
                class="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
              >
                <option value="Aguardando Homologação">Aguardando Homologação da Direção</option>
                <option value="Homologado">Homologado pela Direção / SRE</option>
                <option value="Rascunho">Rascunho</option>
                <option value="Em Gozo">Em Gozo</option>
              </select>
            </div>

            <div class="flex items-center pt-5">
              <label class="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  formControlName="autoSyncCalendar"
                  class="rounded text-blue-900 focus:ring-blue-900 w-4 h-4 cursor-pointer"
                />
                <span>Sincronizar no Google Calendar ao salvar</span>
              </label>
            </div>
          </div>
        </form>

        <!-- Modal Footer -->
        <div class="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-100 rounded-xl text-slate-700 font-medium text-xs transition-colors cursor-pointer"
          >
            Cancelar
          </button>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="onSubmit()"
              [disabled]="form.invalid || !hasValidDates() || isInvalidGracePeriod() || !!scheduleComplianceError()"
              class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <mat-icon class="text-base">save</mat-icon>
              <span>{{ editingSchedule()?.id ? 'Salvar Alterações' : 'Concluir Lançamento' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ScheduleModal {
  readonly vacationService = inject(VacationService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly REQUIRED_TOTAL_DAYS = TOTAL_WORKING_DAYS;

  readonly editingSchedule = input<VacationSchedule | null>(null);
  readonly closeModal = output<void>();
  readonly saved = output<VacationSchedule>();

  readonly form = new FormGroup({
    staffId: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    admissionDate: new FormControl<string>('', { nonNullable: true }),
    acquisitionPeriod: new FormControl<string>('2026/2027', { nonNullable: true, validators: [Validators.required] }),
    fractionType: new FormControl<VacationFractionType>('integral_25', { nonNullable: true, validators: [Validators.required] }),
    legalSubstitute: new FormControl<string>('', { nonNullable: true }),
    substituteMasp: new FormControl<string>('', { nonNullable: true }),
    observation: new FormControl<string>('', { nonNullable: true }),
    status: new FormControl<VacationScheduleStatus>('Aguardando Homologação', { nonNullable: true, validators: [Validators.required] }),
    autoSyncCalendar: new FormControl<boolean>(true, { nonNullable: true }),
  });

  readonly staffIdSignal = signal<string>('');
  readonly admissionDateSignal = signal<string>('');
  readonly startDateSignal = signal<string>('');
  readonly isSplitMode = signal<boolean>(false);

  readonly periodItems = signal<PeriodFormItem[]>([
    {
      order: 1,
      days: TOTAL_WORKING_DAYS,
      startDate: '',
      endDate: '',
      returnDate: '',
    },
  ]);

  readonly effectiveExerciseYear = computed(() => {
    return this.editingSchedule()?.exerciseYear || this.vacationService.selectedExerciseYear();
  });

  readonly availableAcquisitionPeriods = computed(() => {
    const yr = this.effectiveExerciseYear();
    const base = ['2029/2030', '2028/2029', '2027/2028', '2026/2027', '2025/2026', '2024/2025'];
    const current = `${yr - 1}/${yr}`;
    if (!base.includes(current)) base.unshift(current);
    const existing = this.editingSchedule()?.acquisitionPeriod;
    if (existing && !base.includes(existing)) base.unshift(existing);
    return base;
  });

  readonly selectedStaff = computed(() => {
    const id = this.staffIdSignal();
    return this.vacationService.staffMap().get(id) || null;
  });

  readonly currentServedMonths = computed(() => {
    const res = this.graceValidationResult();
    return res.servedMonths ?? 12;
  });

  readonly graceValidationResult = computed<ValidationResult>(() => {
    const staff = this.selectedStaff();
    const admissionStr = this.admissionDateSignal() || staff?.contractStartDate || staff?.admissionDate || '';
    const referenceStart = this.startDateSignal() || new Date().toISOString().split('T')[0];

    if (!admissionStr) {
      return { isValid: true, servedMonths: 12 };
    }

    return LegalVacationValidator.validateGracePeriod(
      {
        masp: staff?.masp || '',
        contractType: staff?.contractType || 'Efetivo',
        admissionDate: admissionStr,
        lastDischargeDate: staff?.lastDischargeDate,
        isProrogation: staff?.isProrogation,
      },
      referenceStart
    );
  });

  readonly isInvalidGracePeriod = computed(() => {
    return !this.graceValidationResult().isValid;
  });

  readonly currentTotalDays = computed(() => {
    return this.periodItems().reduce((acc, curr) => acc + curr.days, 0);
  });

  readonly scheduleComplianceError = computed(() => {
    const items = this.periodItems();
    const total = this.currentTotalDays();
    if (total !== TOTAL_WORKING_DAYS) {
      return `O somatório dos períodos (${total} dias úteis) deve ser obrigatoriamente igual a ${TOTAL_WORKING_DAYS} dias úteis regulamentares.`;
    }
    if (items.some((p) => p.days < 10)) {
      return 'Nenhuma fração de férias pode ser inferior a 10 dias úteis (Memorando-Circular nº 20/2023).';
    }
    if (items.length === 2 && items[0].endDate && items[1].startDate) {
      if (items[1].startDate <= items[0].endDate) {
        return 'O 2º período deve iniciar estritamente após o término do 1º período.';
      }
    }
    const staff = this.selectedStaff();
    if (staff?.contractType === 'Designado / Convocado' && staff.contractEndDate) {
      const lastPeriod = items[items.length - 1];
      if (lastPeriod?.endDate && lastPeriod.endDate > staff.contractEndDate) {
        return `Para servidores contratados (Lei nº 23.750/2020), o usufruto deve encerrar até o término do contrato (${formatDateBr(staff.contractEndDate)}).`;
      }
    }
    return '';
  });

  readonly detectedOverlaps = computed(() => {
    const staff = this.selectedStaff();
    if (!staff) return [];

    const periods = this.periodItems();
    const overlaps: { name: string; role: string; dates: string }[] = [];
    const allSchedules = this.vacationService.currentSchoolSchedules();
    const currentEditId = this.editingSchedule()?.id;

    for (const otherSch of allSchedules) {
      if ((currentEditId && otherSch.id === currentEditId) || otherSch.staffId === staff.id) continue;
      const otherStaff = this.vacationService.staffMap().get(otherSch.staffId);
      if (!otherStaff || otherStaff.department !== staff.department) continue;

      for (const pNew of periods) {
        if (!pNew.startDate || !pNew.endDate) continue;
        for (const pOther of otherSch.periods) {
          if (pNew.startDate <= pOther.endDate && pOther.startDate <= pNew.endDate) {
            overlaps.push({
              name: otherStaff.name,
              role: otherStaff.role,
              dates: `${pOther.startDate} a ${pOther.endDate}`,
            });
          }
        }
      }
    }
    return overlaps;
  });

  constructor() {
    this.form.controls.staffId.valueChanges.subscribe((id) => {
      this.staffIdSignal.set(id);
    });

    effect(() => {
      const sch = this.editingSchedule();
      if (sch) {
        const staff = this.vacationService.staffMap().get(sch.staffId);
        const admDate = staff?.contractStartDate || staff?.admissionDate || '';
        const startD = sch.periods[0]?.startDate || '';
        const split = sch.periods.length > 1 || sch.fractionType !== 'integral_25';

        this.staffIdSignal.set(sch.staffId);
        this.admissionDateSignal.set(admDate);
        this.startDateSignal.set(startD);
        this.isSplitMode.set(split);

        this.form.patchValue({
          staffId: sch.staffId,
          admissionDate: admDate,
          acquisitionPeriod: sch.acquisitionPeriod,
          fractionType: sch.fractionType,
          legalSubstitute: sch.legalSubstitute || '',
          substituteMasp: sch.substituteMasp || '',
          observation: sch.observation || '',
          status: sch.status,
          autoSyncCalendar: false,
        });

        this.periodItems.set(
          sch.periods.map((p) => ({
            order: p.order,
            days: p.days,
            startDate: p.startDate,
            endDate: p.endDate,
            returnDate: p.returnDate,
          }))
        );
      } else {
        const yr = this.vacationService.selectedExerciseYear();
        this.staffIdSignal.set('');
        this.admissionDateSignal.set('');
        this.startDateSignal.set('');
        this.isSplitMode.set(false);
        this.form.reset({
          staffId: '',
          admissionDate: '',
          acquisitionPeriod: `${yr - 1}/${yr}`,
          fractionType: 'integral_25',
          legalSubstitute: '',
          substituteMasp: '',
          observation: '',
          status: 'Aguardando Homologação',
          autoSyncCalendar: true,
        });
        this.periodItems.set([
          {
            order: 1,
            days: TOTAL_WORKING_DAYS,
            startDate: '',
            endDate: '',
            returnDate: '',
          },
        ]);
      }
    });
  }

  onStaffSelected(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target) {
      const staffId = target.value;
      this.staffIdSignal.set(staffId);
      this.form.controls.staffId.setValue(staffId);
      const staff = this.vacationService.staffMap().get(staffId);
      const admDate = staff?.contractStartDate || staff?.admissionDate || '';
      this.admissionDateSignal.set(admDate);
      this.form.controls.admissionDate.setValue(admDate);
    }
  }

  setSplitChoice(split: boolean): void {
    this.isSplitMode.set(split);
    const defaultType: VacationFractionType = split ? 'fracionado_15_10' : 'integral_25';
    this.form.controls.fractionType.setValue(defaultType);
    this.applyFractionPreset(defaultType);
  }

  onFractionTypeChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const type = target.value as VacationFractionType;
    this.applyFractionPreset(type);
  }

  private applyFractionPreset(type: VacationFractionType): void {
    const baseStart = this.periodItems()[0]?.startDate || '';

    if (type === 'integral_25') {
      const calc = baseStart
        ? this.vacationService.calculateEndDateWorkingDaysMemorando20(baseStart, TOTAL_WORKING_DAYS)
        : { endDate: '', returnDate: '' };
      this.periodItems.set([
        {
          order: 1,
          days: TOTAL_WORKING_DAYS,
          startDate: baseStart,
          endDate: calc.endDate,
          returnDate: calc.returnDate,
        },
      ]);
      return;
    }

    let d1 = 15;
    let d2 = 10;
    if (type === 'fracionado_10_15') {
      d1 = 10;
      d2 = 15;
    } else if (type === 'fracionado_12_13') {
      d1 = 12;
      d2 = 13;
    } else if (type === 'personalizado') {
      const cur1 = this.periodItems()[0]?.days;
      if (cur1 && cur1 >= 10 && cur1 <= 15) {
        d1 = cur1;
        d2 = TOTAL_WORKING_DAYS - cur1;
      }
    }

    const calc1 = baseStart
      ? this.vacationService.calculateEndDateWorkingDaysMemorando20(baseStart, d1)
      : { endDate: '', returnDate: '' };
    const prevStart2 = this.periodItems()[1]?.startDate || '';
    const calc2 = prevStart2
      ? this.vacationService.calculateEndDateWorkingDaysMemorando20(prevStart2, d2)
      : { endDate: '', returnDate: '' };

    this.periodItems.set([
      {
        order: 1,
        days: d1,
        startDate: baseStart,
        endDate: calc1.endDate,
        returnDate: calc1.returnDate,
      },
      {
        order: 2,
        days: d2,
        startDate: prevStart2,
        endDate: calc2.endDate,
        returnDate: calc2.returnDate,
      },
    ]);
  }

  onCustomFirstFractionDaysChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    const raw = Number(target.value) || 0;
    const clamped1 = Math.max(10, Math.min(15, raw));
    const complementary2 = TOTAL_WORKING_DAYS - clamped1;

    this.periodItems.update((prev) => {
      const p1 = prev[0];
      const p2 = prev[1];
      const calc1 = p1?.startDate
        ? this.vacationService.calculateEndDateWorkingDaysMemorando20(p1.startDate, clamped1)
        : { endDate: '', returnDate: '' };
      const calc2 = p2?.startDate
        ? this.vacationService.calculateEndDateWorkingDaysMemorando20(p2.startDate, complementary2)
        : { endDate: '', returnDate: '' };
      return [
        { order: 1, days: clamped1, startDate: p1?.startDate || '', endDate: calc1.endDate, returnDate: calc1.returnDate },
        { order: 2, days: complementary2, startDate: p2?.startDate || '', endDate: calc2.endDate, returnDate: calc2.returnDate },
      ];
    });
  }

  onPeriodStartDateChange(index: number, event: Event): void {
    const target = event.target as HTMLInputElement;
    const newStart = target.value;
    if (!newStart) return;

    if (index === 0) {
      this.startDateSignal.set(newStart);
    }

    this.periodItems.update((prev) => {
      const updated = [...prev];
      const item = updated[index];
      const calc = this.vacationService.calculateEndDateWorkingDaysMemorando20(newStart, item.days);
      updated[index] = {
        ...item,
        startDate: newStart,
        endDate: calc.endDate,
        returnDate: calc.returnDate,
      };
      return updated;
    });
  }

  hasValidDates(): boolean {
    return this.periodItems().every((p) => Boolean(p.startDate && p.endDate && p.returnDate));
  }

  onSubmit(): void {
    if (this.form.invalid || !this.hasValidDates() || this.isInvalidGracePeriod() || this.scheduleComplianceError()) return;

    const values = this.form.getRawValue();
    const periodsToSave = this.periodItems().map((p) => ({
      order: p.order,
      days: p.days,
      startDate: p.startDate,
      endDate: p.endDate,
      returnDate: p.returnDate,
      status: 'Programado' as const,
      calendarSynced: false,
    }));

    const existingId = this.editingSchedule()?.id;
    let saved: VacationSchedule;
    try {
      saved = this.vacationService.saveSchedule({
        id: existingId ? existingId : undefined,
        staffId: values.staffId,
        schoolId: this.vacationService.selectedSchoolId(),
        acquisitionPeriod: values.acquisitionPeriod,
        exerciseYear: this.effectiveExerciseYear(),
        fractionType: values.fractionType,
        periods: periodsToSave,
        legalSubstitute: values.legalSubstitute,
        substituteMasp: values.substituteMasp,
        observation: values.observation,
        status: values.status,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível salvar a escala de férias.';
      this.vacationService.showToast(message, 'error');
      return;
    }

    if (values.autoSyncCalendar && typeof window !== 'undefined') {
      const staff = this.vacationService.staffMap().get(saved.staffId);
      const school = this.vacationService.currentSchool();
      if (staff && saved.periods.length > 0) {
        for (const period of saved.periods) {
          const url = this.calendarService.getCalendarEventUrl(staff, period, school, saved.status);
          const popup = window.open(url, '_blank', 'noopener,noreferrer');
          if (popup) {
            this.vacationService.markPeriodSynced(saved.id, period.id);
          }
        }
      }
    }

    this.saved.emit(saved);
  }

  formatDisplayDate(dateStr: string | Date | null | undefined): string {
    return formatDateBr(dateStr);
  }
}

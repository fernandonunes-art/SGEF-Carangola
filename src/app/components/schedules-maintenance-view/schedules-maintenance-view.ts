import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VacationSchedule } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { formatDateBr } from '../../utils/date-utils';

export type MaintenanceMode = 'reschedule' | 'license' | 'extemporaneous' | null;

@Component({
  selector: 'app-schedules-maintenance-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <!-- Overlay Container -->
    <div
      class="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      (keydown.escape)="closeModal.emit()"
    >
      <!-- Clickable backdrop button -->
      <button
        type="button"
        class="fixed inset-0 w-full h-full bg-transparent border-none cursor-default"
        (click)="closeModal.emit()"
        aria-label="Fechar modal"
      ></button>

      <div
        class="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in zoom-in-95 duration-200 z-10"
      >
        <!-- Modal Header -->
        <div class="bg-blue-900 text-white px-5 py-4 flex items-center justify-between border-b border-blue-950">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-amber-300">
              <mat-icon>{{ getHeaderIcon() }}</mat-icon>
            </div>
            <div>
              <div class="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                SRE Carangola • Gestão do Ciclo de Vida de Férias
              </div>
              <h3 class="text-sm sm:text-base font-bold text-white">
                {{ getHeaderTitle() }}
              </h3>
            </div>
          </div>

          <button
            type="button"
            (click)="closeModal.emit()"
            class="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Fechar"
            aria-label="Fechar modal"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <div class="p-5 max-h-[80vh] overflow-y-auto text-xs space-y-4">
          <!-- CASO 1: REMARCAÇÃO DE PERÍODO -->
          @if (mode() === 'reschedule') {
            @if (targetSchedule(); as sch) {
              <!-- Detalhes do Servidor -->
              <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div class="font-bold text-slate-900 text-sm flex items-center justify-between">
                  <span>{{ getStaffName(sch.staffId) }}</span>
                  <span class="text-[11px] font-mono text-slate-500">MASP: {{ getStaffMasp(sch.staffId) }}</span>
                </div>
                <div class="text-[11px] text-slate-600 flex items-center gap-3">
                  <span>Status Atual: <strong class="text-emerald-700">{{ sch.status }}</strong></span>
                  <span>Exercício: <strong>{{ sch.exerciseYear }}</strong></span>
                </div>
              </div>

              <form [formGroup]="rescheduleForm" (ngSubmit)="onSubmitReschedule()" class="space-y-4">
                <!-- Seleção do Período -->
                <div>
                  <span class="block font-semibold text-slate-700 mb-1">Qual fração deseja remarcar?</span>
                  <div class="grid grid-cols-2 gap-2">
                    @for (p of sch.periods; track p.id) {
                      <button
                        type="button"
                        (click)="selectReschedulePeriod(p.order)"
                        [class]="reschedulePeriodOrder() === p.order
                          ? 'border-blue-900 bg-blue-50/50 text-blue-950 font-bold'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'"
                        class="p-2.5 border rounded-xl text-left transition-all cursor-pointer"
                      >
                        <div class="flex items-center justify-between text-xs">
                          <span>{{ p.order }}ª Fração ({{ p.days }} dias)</span>
                          <span class="text-[10px] text-slate-400">Atual: {{ formatBr(p.startDate) }}</span>
                        </div>
                      </button>
                    }
                  </div>
                </div>

                <!-- Nova Data de Início -->
                <div>
                  <label for="newStartDate" class="block font-semibold text-slate-700 mb-1">
                    Nova Data de Início: <span class="text-rose-500">*</span>
                  </label>
                  <div class="flex gap-2">
                    <input
                      id="newStartDate"
                      type="date"
                      formControlName="newStartDate"
                      (change)="recalcRescheduleDates()"
                      class="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                </div>

                <!-- Projeção dos Dias Úteis -->
                @if (rescheduleEndDate()) {
                  <div class="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-1 text-[11px]">
                    <div class="font-bold text-blue-950">Novo Período Projetado (Dias Úteis SEE/MG):</div>
                    <div class="grid grid-cols-2 gap-2 text-slate-700 pt-1">
                      <div>Término Fruição: <strong>{{ formatBr(rescheduleEndDate()) }}</strong></div>
                      <div>Retorno Efetivo: <strong class="text-emerald-800">{{ formatBr(rescheduleReturnDate()) }}</strong></div>
                    </div>
                  </div>
                }

                <!-- Trava de Antecedência Mínima de 30 Dias (Item 6.3 Memorando-Circular nº 20/2023) -->
                @if (isLessThan30Days()) {
                  <div class="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-950 space-y-2.5">
                    <div class="flex items-start gap-2.5">
                      <mat-icon class="text-rose-700 text-base shrink-0 mt-0.5">block</mat-icon>
                      <div>
                        <span class="font-bold">Bloqueio Regulamentar (&lt; 30 Dias de Antecedência):</span>
                        <p class="text-[11px] text-rose-900 mt-0.5 leading-relaxed">
                          Solicitações de alteração devem ser encaminhadas com antecedência mínima de 30 dias do início pretendido (item 6.3 do Memorando-Circular nº 20/2023).
                        </p>
                      </div>
                    </div>

                    <label class="flex items-center gap-2 p-2.5 bg-white border border-rose-200 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        formControlName="isEmergencyMedicalLeave"
                        class="w-4 h-4 text-rose-700 rounded focus:ring-rose-700 cursor-pointer"
                      />
                      <span class="text-[11px] font-bold text-slate-800">
                        Exceção por Licença Médica Emergencial / Afastamento Legal
                      </span>
                    </label>

                    @if (isEmergencyMedicalLeaveSignal()) {
                      <div>
                        <label for="medicalReportNumber" class="block font-semibold text-slate-800 mb-1">
                          Nº do Laudo / Protocolo SCPMSO <span class="text-rose-600">*</span>
                        </label>
                        <input
                          id="medicalReportNumber"
                          type="text"
                          formControlName="medicalReportNumber"
                          placeholder="Ex: Laudo SCPMSO nº 2026/8941"
                          class="w-full bg-white border border-rose-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-700"
                        />
                      </div>
                    }
                  </div>
                }

                <!-- Motivo / Justificativa Legal -->
                <div>
                  <label for="rescheduleReason" class="block font-semibold text-slate-700 mb-1">
                    Justificativa Administrativa: <span class="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="rescheduleReason"
                    formControlName="reason"
                    rows="2"
                    placeholder="Ex: Necessidade imperiosa de serviço / Adequação do quadro escolar"
                    class="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  ></textarea>
                </div>

                <!-- Botões -->
                <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    (click)="closeModal.emit()"
                    class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    [disabled]="rescheduleForm.invalid || isSubmitting() || isRescheduleBlocked()"
                    class="px-4 py-2 bg-blue-900 hover:bg-blue-950 disabled:opacity-50 text-white font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <mat-icon class="text-sm">{{ isRescheduleBlocked() ? 'lock' : 'update' }}</mat-icon>
                    <span>{{ isSubmitting() ? 'Reprogramando...' : isRescheduleBlocked() ? 'Bloqueado (&lt; 30 dias)' : 'Confirmar Remarcação' }}</span>
                  </button>
                </div>
              </form>
            }
          }

          <!-- CASO 2: INJETAR AFASTAMENTO LEGAL PRÉVIO -->
          @if (mode() === 'license') {
            @if (targetSchedule(); as sch) {
              <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div class="font-bold text-slate-900 text-sm">
                  {{ getStaffName(sch.staffId) }} — Afastamento Legal Prévio
                </div>
                <p class="text-[11px] text-slate-500">
                  Registra licença médica (LTS), maternidade ou paternidade com reprogramação das férias para o primeiro dia útil após a alta.
                </p>
              </div>

              <form [formGroup]="licenseForm" (ngSubmit)="onSubmitLicense()" class="space-y-4">
                <!-- Tipo de Afastamento -->
                <div>
                  <label for="licenseTypeSelect" class="block font-semibold text-slate-700 mb-1">
                    Tipo de Licença / Afastamento (Lei nº 869/1952): <span class="text-rose-500">*</span>
                  </label>
                  <select
                    id="licenseTypeSelect"
                    formControlName="licenseType"
                    class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  >
                    <option value="LTS - Art. 158 da Lei 869/1952">Licença Saúde (LTS - Art. 158 da Lei 869/1952)</option>
                    <option value="Licença Maternidade (180 dias)">Licença Maternidade (180 dias)</option>
                    <option value="Licença Paternidade (20 dias)">Licença Paternidade (20 dias)</option>
                    <option value="Acidente em Serviço">Acidente em Serviço (Lei Estadual 869/1952)</option>
                  </select>
                </div>

                <!-- Período do Afastamento -->
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label for="licenseStartDate" class="block font-semibold text-slate-700 mb-1">Início da Licença:</label>
                    <input
                      id="licenseStartDate"
                      type="date"
                      formControlName="startDate"
                      (change)="recalcLicenseFollowupDate()"
                      class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                  <div>
                    <label for="licenseDurationDays" class="block font-semibold text-slate-700 mb-1">Duração (Dias Corridos):</label>
                    <input
                      id="licenseDurationDays"
                      type="number"
                      formControlName="durationDays"
                      min="1"
                      (input)="recalcLicenseFollowupDate()"
                      class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                </div>

                <!-- Data de Retomada das Férias -->
                @if (licenseFollowupStartDate()) {
                  <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 text-[11px] space-y-1">
                    <div class="font-bold flex items-center gap-1.5">
                      <mat-icon class="text-emerald-700 text-sm">event_repeat</mat-icon>
                      <span>Nova Data de Fruição das Férias:</span>
                    </div>
                    <div>
                      Férias realocadas automaticamente para: <strong>{{ formatBr(licenseFollowupStartDate()) }}</strong>
                    </div>
                  </div>
                }

                <!-- Observação da Junta Médica / Protocolo -->
                <div>
                  <label for="licenseObservation" class="block font-semibold text-slate-700 mb-1">Nº do Laudo / Protocolo SCPMSO:</label>
                  <input
                    id="licenseObservation"
                    type="text"
                    formControlName="protocol"
                    placeholder="Ex: Laudo Pericial SCPMSO nº 2026/8941"
                    class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>

                <!-- Botões -->
                <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    (click)="closeModal.emit()"
                    class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    [disabled]="licenseForm.invalid || isSubmitting()"
                    class="px-4 py-2 bg-blue-900 hover:bg-blue-950 disabled:opacity-50 text-white font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <mat-icon class="text-sm">health_and_safety</mat-icon>
                    <span>Gravar Afastamento & Remarcar</span>
                  </button>
                </div>
              </form>
            }
          }

          <!-- CASO 3: INCLUSÃO EXTEMPORÂNEA (DIREITO ADQUIRIDO NO EXERCÍCIO) -->
          @if (mode() === 'extemporaneous') {
            <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-950 text-xs">
              <span class="font-bold flex items-center gap-1.5">
                <mat-icon class="text-blue-900 text-base">person_add_alt</mat-icon>
                Inclusão Fora da Janela da Taxação Anual (Escala Ad-Hoc)
              </span>
              <p class="text-[11px] text-blue-900 mt-1 leading-relaxed">
                Para servidores com posse, convocação ou direito aquisitivo adquirido durante o exercício funcional. 
                Gera protocolo de mutação SHA-256 e status <strong>'Aguardando Homologação Ad-Hoc'</strong> sem reabrir a folha consolidada da escola.
              </p>
            </div>

            <form [formGroup]="extemporaneousForm" (ngSubmit)="onSubmitExtemporaneous()" class="space-y-4">
              <!-- Seleção do Servidor -->
              <div>
                <label for="extempStaffSelect" class="block font-semibold text-slate-700 mb-1">
                  Selecione o Servidor: <span class="text-rose-500">*</span>
                </label>
                <select
                  id="extempStaffSelect"
                  formControlName="staffId"
                  (change)="onExtempStaffChange()"
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value="">Selecione um servidor da unidade...</option>
                  @for (stf of availableStaff(); track stf.id) {
                    <option [value]="stf.id">
                      {{ stf.name }} (MASP: {{ stf.masp }} - {{ stf.cargoFormal || stf.role }})
                    </option>
                  }
                </select>
              </div>

              <!-- Indicador de Carência de 11 Meses em Tempo Real -->
              @if (selectedStaffAdmission(); as admDate) {
                <div class="p-2.5 rounded-xl border text-[11px]"
                  [class]="isExtempCarenciaValid()
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'">
                  <div class="font-bold flex items-center gap-1.5">
                    <mat-icon class="text-sm">{{ isExtempCarenciaValid() ? 'verified' : 'warning' }}</mat-icon>
                    <span>Carência de 11 Meses (Memorando 20/2023):</span>
                  </div>
                  <div class="mt-0.5">
                    Admissão funcional: <strong>{{ formatBr(admDate) }}</strong> •
                    Meses cumpridos até o início: <strong>{{ extempServiceMonths() }} meses</strong>
                    @if (!isExtempCarenciaValid()) {
                      <span class="block text-rose-700 font-semibold mt-0.5">
                        * Atenção: Período aquisitivo inferior a 11 meses. A inclusão será auditada pela DIPE.
                      </span>
                    }
                  </div>
                </div>
              }

              <!-- 1ª Fração -->
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="extempPeriod1StartDate" class="block font-semibold text-slate-700 mb-1">Início 1ª Fração:</label>
                  <input
                    id="extempPeriod1StartDate"
                    type="date"
                    formControlName="period1StartDate"
                    (change)="recalcExtempPeriod1()"
                    class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                </div>
                <div>
                  <label for="extempPeriod1Days" class="block font-semibold text-slate-700 mb-1">Dias Úteis 1ª Fração:</label>
                  <select
                    id="extempPeriod1Days"
                    formControlName="period1Days"
                    (change)="recalcExtempPeriod1()"
                    class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                  >
                    <option [value]="25">25 dias úteis (Integral)</option>
                    <option [value]="15">15 dias úteis (Fracionado)</option>
                    <option [value]="10">10 dias úteis (Piso mínimo)</option>
                    <option [value]="12">12 dias úteis</option>
                  </select>
                </div>
              </div>

              <!-- 2ª Fração (Opcional) -->
              @if (isExtempSplit()) {
                <div class="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label for="extempPeriod2StartDate" class="block font-semibold text-slate-700 mb-1">Início 2ª Fração: <span class="text-rose-500">*</span></label>
                    <input
                      id="extempPeriod2StartDate"
                      type="date"
                      formControlName="period2StartDate"
                      (change)="recalcExtempPeriod2()"
                      class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                  <div>
                    <label for="extempPeriod2Days" class="block font-semibold text-slate-700 mb-1">Dias Úteis 2ª Fração (Complementar):</label>
                    <select
                      id="extempPeriod2Days"
                      formControlName="period2Days"
                      (change)="recalcExtempPeriod2()"
                      class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-900"
                    >
                      <option [value]="10">10 dias úteis</option>
                      <option [value]="15">15 dias úteis</option>
                      <option [value]="13">13 dias úteis</option>
                    </select>
                  </div>
                </div>
              }

              <!-- Justificativa Administrativa -->
              <div>
                <label for="extempReason" class="block font-semibold text-slate-700 mb-1">Justificativa da Inclusão Extemporânea:</label>
                <textarea
                  id="extempReason"
                  formControlName="reason"
                  rows="2"
                  placeholder="Ex: Servidor convocado em 15/02/2026, completando 11 meses de exercício em 15/01/2027."
                  class="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                ></textarea>
              </div>

              <!-- Checkbox envio de e-mail institucional -->
              <label class="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  formControlName="sendEmailNotification"
                  class="w-4 h-4 text-blue-900 rounded focus:ring-blue-900"
                />
                <span class="text-[11px] font-semibold text-slate-800">
                  Disparar link de validação automática para o e-mail institucional (&#64;educacao.mg.gov.br)
                </span>
              </label>

              <!-- Botões -->
              <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  (click)="closeModal.emit()"
                  class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="extemporaneousForm.invalid || isSubmitting() || !isExtempSplitValid()"
                  class="px-4 py-2 bg-blue-900 hover:bg-blue-950 disabled:opacity-50 text-white font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <mat-icon class="text-sm">add_task</mat-icon>
                  <span>{{ isSubmitting() ? 'Registrando...' : 'Incluir Escala Extemporânea' }}</span>
                </button>
              </div>
            </form>
          }
        </div>
      </div>
    </div>
  `,
})
export class SchedulesMaintenanceView {
  readonly vacationService = inject(VacationService);

  readonly mode = input.required<MaintenanceMode>();
  readonly targetSchedule = input<VacationSchedule | null>(null);

  readonly closeModal = output<void>();
  readonly updated = output<void>();

  readonly isSubmitting = signal(false);

  // Remarcação
  readonly reschedulePeriodOrder = signal<number>(1);
  readonly rescheduleEndDate = signal<string>('');
  readonly rescheduleReturnDate = signal<string>('');

  readonly rescheduleForm = new FormGroup({
    newStartDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    isEmergencyMedicalLeave: new FormControl<boolean>(false, { nonNullable: true }),
    medicalReportNumber: new FormControl<string>('', { nonNullable: true }),
  });

  readonly newStartDateSignal = signal<string>('');
  readonly isEmergencyMedicalLeaveSignal = signal<boolean>(false);
  readonly medicalReportNumberSignal = signal<string>('');

  // Afastamento Legal
  readonly licenseFollowupStartDate = signal<string>('');
  readonly licenseForm = new FormGroup({
    licenseType: new FormControl<string>('LTS - Art. 158 da Lei 869/1952', { nonNullable: true, validators: [Validators.required] }),
    startDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    durationDays: new FormControl<number>(15, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    protocol: new FormControl<string>(''),
  });

  // Extemporâneo
  readonly extempServiceMonths = signal<number>(12);
  readonly extemporaneousForm = new FormGroup({
    staffId: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    period1StartDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    period1Days: new FormControl<number>(15, { nonNullable: true, validators: [Validators.required] }),
    period2StartDate: new FormControl<string>(''),
    period2Days: new FormControl<number>(10),
    reason: new FormControl<string>('Direito adquirido no exercício superveniente à taxação anual.', { nonNullable: true, validators: [Validators.required] }),
    sendEmailNotification: new FormControl<boolean>(true),
  });

  readonly availableStaff = computed(() => {
    return this.vacationService.currentSchoolStaff();
  });

  readonly selectedStaffAdmission = computed(() => {
    const stfId = this.extemporaneousForm.controls.staffId.value;
    const stf = this.availableStaff().find((s) => s.id === stfId);
    return stf?.lastDischargeDate || stf?.admissionDate || '';
  });

  readonly isExtempCarenciaValid = computed(() => {
    return this.extempServiceMonths() >= 11;
  });

  readonly isLessThan30Days = computed(() => {
    const val = this.newStartDateSignal();
    if (!val) return false;
    const date = new Date(val + 'T00:00:00');
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const diff = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return diff < 30;
  });

  readonly isRescheduleBlocked = computed(() => {
    return (
      this.isLessThan30Days() &&
      !(this.isEmergencyMedicalLeaveSignal() && this.medicalReportNumberSignal().trim().length > 0)
    );
  });

  constructor() {
    this.rescheduleForm.controls.newStartDate.valueChanges.subscribe((v) => this.newStartDateSignal.set(v));
    this.rescheduleForm.controls.isEmergencyMedicalLeave.valueChanges.subscribe((v) =>
      this.isEmergencyMedicalLeaveSignal.set(v)
    );
    this.rescheduleForm.controls.medicalReportNumber.valueChanges.subscribe((v) =>
      this.medicalReportNumberSignal.set(v)
    );

    effect(() => {
      const sch = this.targetSchedule();
      if (sch && sch.periods.length > 0) {
        const p = sch.periods[0];
        this.reschedulePeriodOrder.set(p.order);
        this.newStartDateSignal.set(p.startDate);
        this.rescheduleForm.patchValue({
          newStartDate: p.startDate,
          reason: 'Remarcação administrativa a pedido da chefia imediata.',
          isEmergencyMedicalLeave: false,
          medicalReportNumber: '',
        });
        this.rescheduleEndDate.set(p.endDate);
        this.rescheduleReturnDate.set(p.returnDate);

        this.licenseForm.patchValue({
          startDate: p.startDate,
          durationDays: 15,
        });
        this.recalcLicenseFollowupDate();
      }
    });
  }

  getHeaderIcon(): string {
    switch (this.mode()) {
      case 'reschedule': return 'update';
      case 'license': return 'health_and_safety';
      case 'extemporaneous': return 'person_add_alt';
      default: return 'build';
    }
  }

  getHeaderTitle(): string {
    switch (this.mode()) {
      case 'reschedule': return 'Solicitar Remarcação de Período';
      case 'license': return 'Injetar Afastamento Legal Prévio';
      case 'extemporaneous': return 'Incluir Servidor com Direito Adquirido no Exercício';
      default: return 'Manutenção de Escala';
    }
  }

  getStaffName(staffId: string): string {
    return this.vacationService.staffMap().get(staffId)?.name || 'Servidor';
  }

  getStaffMasp(staffId: string): string {
    return this.vacationService.staffMap().get(staffId)?.masp || '—';
  }

  selectReschedulePeriod(order: number): void {
    this.reschedulePeriodOrder.set(order);
    const sch = this.targetSchedule();
    const p = sch?.periods.find((x) => x.order === order);
    if (p) {
      this.rescheduleForm.patchValue({ newStartDate: p.startDate });
      this.recalcRescheduleDates();
    }
  }

  recalcRescheduleDates(): void {
    const sch = this.targetSchedule();
    const order = this.reschedulePeriodOrder();
    const p = sch?.periods.find((x) => x.order === order) || sch?.periods[0];
    const newStart = this.rescheduleForm.controls.newStartDate.value;
    if (p && newStart) {
      const calc = this.vacationService.calculateEndDateWorkingDays(newStart, p.days);
      this.rescheduleEndDate.set(calc.endDate);
      this.rescheduleReturnDate.set(calc.returnDate);
    }
  }

  recalcLicenseFollowupDate(): void {
    const start = this.licenseForm.controls.startDate.value;
    const duration = Number(this.licenseForm.controls.durationDays.value) || 0;
    if (start && duration > 0) {
      const d = new Date(start + 'T00:00:00');
      d.setDate(d.getDate() + duration);
      // Avança para o dia útil subsequente
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1);
      }
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      this.licenseFollowupStartDate.set(`${y}-${m}-${day}`);
    }
  }

  onExtempStaffChange(): void {
    const stfId = this.extemporaneousForm.controls.staffId.value;
    const stf = this.availableStaff().find((s) => s.id === stfId);
    if (stf) {
      const baseDateStr = stf.lastDischargeDate || stf.admissionDate;
      const start = this.extemporaneousForm.controls.period1StartDate.value;
      if (baseDateStr && start) {
        const b = new Date(baseDateStr + 'T00:00:00');
        const v = new Date(start + 'T00:00:00');
        const months =
          (v.getFullYear() - b.getFullYear()) * 12 +
          (v.getMonth() - b.getMonth()) +
          (v.getDate() >= b.getDate() ? 0 : -1);
        this.extempServiceMonths.set(Math.max(0, months));
      }
    }
  }

  recalcExtempPeriod1(): void {
    const d1 = Number(this.extemporaneousForm.controls.period1Days.value) || 0;
    if (d1 === 25) {
      this.extemporaneousForm.patchValue({ period2Days: 0, period2StartDate: '' }, { emitEvent: false });
    } else if (d1 >= 10 && d1 <= 15) {
      this.extemporaneousForm.patchValue({ period2Days: 25 - d1 }, { emitEvent: false });
    }
    this.onExtempStaffChange();
  }

  recalcExtempPeriod2(): void {
    const d2 = Number(this.extemporaneousForm.controls.period2Days.value) || 0;
    if (d2 >= 10 && d2 <= 15) {
      this.extemporaneousForm.patchValue({ period1Days: 25 - d2 }, { emitEvent: false });
    }
  }

  isExtempSplit(): boolean {
    return Number(this.extemporaneousForm.controls.period1Days.value) !== 25;
  }

  isExtempSplitValid(): boolean {
    const d1 = Number(this.extemporaneousForm.controls.period1Days.value) || 0;
    if (d1 === 25) return true;
    const d2 = Number(this.extemporaneousForm.controls.period2Days.value) || 0;
    const start2 = this.extemporaneousForm.controls.period2StartDate.value;
    return d1 >= 10 && d2 >= 10 && d1 + d2 === 25 && Boolean(start2);
  }

  async onSubmitReschedule(): Promise<void> {
    const sch = this.targetSchedule();
    if (!sch || this.isRescheduleBlocked()) return;

    this.isSubmitting.set(true);
    const { newStartDate, reason, isEmergencyMedicalLeave, medicalReportNumber } = this.rescheduleForm.getRawValue();

    const res = await this.vacationService.rescheduleVacation(sch.id, {
      periodNumber: this.reschedulePeriodOrder(),
      newStartDate,
      reason,
      isEmergencyMedicalLeave,
      medicalReportNumber,
    });

    this.isSubmitting.set(false);
    if (res.success) {
      this.updated.emit();
      this.closeModal.emit();
    }
  }

  async onSubmitLicense(): Promise<void> {
    const sch = this.targetSchedule();
    if (!sch) return;

    this.isSubmitting.set(true);
    const { licenseType, protocol } = this.licenseForm.getRawValue();
    const newStart = this.licenseFollowupStartDate();

    const reason = `Afastamento Legal: ${licenseType}. Protocolo: ${protocol || 'Registrado'}. Realocação após término da licença médica.`;

    await this.vacationService.rescheduleVacation(sch.id, {
      periodNumber: 1,
      newStartDate: newStart,
      reason,
      licenseType,
    });

    this.isSubmitting.set(false);
    this.updated.emit();
    this.closeModal.emit();
  }

  async onSubmitExtemporaneous(): Promise<void> {
    this.isSubmitting.set(true);
    const values = this.extemporaneousForm.getRawValue();
    const schoolId = this.vacationService.selectedSchoolId();

    await this.vacationService.addExtemporaneousSchedule({
      staffId: values.staffId,
      schoolId,
      period1StartDate: values.period1StartDate,
      period1Days: Number(values.period1Days),
      period2StartDate: values.period2StartDate || undefined,
      period2Days: values.period2Days ? Number(values.period2Days) : undefined,
      reason: values.reason,
      exerciseYear: this.vacationService.selectedExerciseYear(),
      sendEmailNotification: values.sendEmailNotification ?? true,
    });

    this.isSubmitting.set(false);
    this.updated.emit();
    this.closeModal.emit();
  }

  formatBr(dateStr: string | null | undefined): string {
    return formatDateBr(dateStr);
  }
}

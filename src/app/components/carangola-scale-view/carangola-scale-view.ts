import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  StaffMember,
  TOTAL_WORKING_DAYS,
  VacationFractionType,
  VacationHistoryEntry,
  VacationPeriod,
  VacationSchedule,
} from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { GoogleCalendar } from '../../services/google-calendar';
import { AuthService } from '../../services/auth';
import { formatDateBr, parseDateBrOrIso } from '../../utils/date-utils';
import { LegalVacationValidator } from '../../utils/legal-vacation-validator';
import { OperationalHelpDrawer } from '../operational-help-drawer/operational-help-drawer';
import { SchedulesMaintenanceView, MaintenanceMode } from '../schedules-maintenance-view/schedules-maintenance-view';
import { VacationAdjustmentReportComponent } from '../vacation-adjustment-report/vacation-adjustment-report';

@Component({
  selector: 'app-carangola-scale-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    OperationalHelpDrawer,
    SchedulesMaintenanceView,
    VacationAdjustmentReportComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- Section 1: Identificação da Unidade / Seletor Regional DIPE -->
      <div class="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="bg-[#007a4d] text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              {{ isSchoolUser ? 'Unidade Escolar Vinculada' : 'Circunscrição Oficial' }}
            </span>
            <span class="text-xs font-bold text-slate-700">SUPERINTENDÊNCIA REGIONAL DE ENSINO DE CARANGOLA</span>
          </div>
          <h2 class="text-base sm:text-lg font-black text-slate-900 mt-1">
            {{ isSchoolUser ? 'Escala de Férias Regulamentares — Quadro Administrativo' : 'Escala de Férias Regulamentares — DIPE / SRE Carangola' }}
          </h2>
          <p class="text-xs text-slate-500">
            @if (isSchoolUser) {
              Gestão exclusiva da unidade escolar conforme Memorando-Circular nº 20/2023/SEE/ALNP (25 dias úteis regulamentares).
            } @else {
              Abrange as 30 escolas estaduais da circunscrição da SRE Carangola (25 dias úteis — Quadro Administrativo).
            }
          </p>
          @if (vacationService.currentSchool(); as sc) {
            <div class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-slate-600">
              <span class="text-[#007a4d] inline-flex items-center gap-1">
                <mat-icon class="text-xs">email</mat-icon>
                <span>{{ sc.email || ('escola.' + sc.code + '@educacao.mg.gov.br') }}</span>
              </span>
              <span class="text-slate-300">·</span>
              <span>Código SEE: <strong class="font-mono text-slate-800">{{ sc.code }}</strong></span>
              <span class="text-slate-300">·</span>
              <span>Município: <strong class="text-slate-800">{{ sc.municipality }} - MG</strong></span>
              <span class="text-slate-300">·</span>
              <span>Direção: <strong class="text-slate-800">{{ sc.director }}</strong></span>
            </div>
          }
        </div>

        <!-- Seletor Rápido de Escola (Oculto para Direção Escolar) / Badge Estático -->
        <div class="flex flex-wrap items-center gap-2">
          @if (isSchoolUser) {
            <div class="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl text-xs font-bold text-emerald-900">
              <mat-icon class="text-sm text-emerald-700">lock</mat-icon>
              <span>{{ vacationService.currentSchool().name }} · Cód. {{ vacationService.currentSchool().code }}</span>
            </div>
          } @else {
            <label for="carangolaSchoolSelect" class="text-xs font-bold text-slate-700">Unidade Escolar:</label>
            <select
              id="carangolaSchoolSelect"
              [value]="vacationService.selectedSchoolId()"
              (change)="onSchoolChange($event)"
              class="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d] max-w-xs sm:max-w-md"
            >
              @for (school of vacationService.allSchools(); track school.id) {
                <option [value]="school.id">
                  {{ school.municipality }}: {{ school.name }} (Cód. {{ school.code }})
                </option>
              }
            </select>
          }

          <!-- Seletor de Ano de Exercício -->
          <select
            [value]="vacationService.selectedExerciseYear()"
            (change)="onYearChange($event)"
            class="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-[#007a4d] focus:outline-none cursor-pointer"
          >
            @for (yr of [2026, 2027, 2028, 2029, 2030]; track yr) {
              <option [value]="yr">Exercício {{ yr }}</option>
            }
          </select>

          <!-- Botão de Abertura do Manual Operacional e Checklist -->
          <button
            type="button"
            (click)="isHelpDrawerOpen.set(true)"
            class="px-3 py-2 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer relative whitespace-nowrap"
            title="Abrir Manual Operacional e Checklist Regulamentar SEE/MG"
          >
            <mat-icon class="text-sm">menu_book</mat-icon>
            <span>Manual & Checklist</span>
            @if (vacationService.currentSchoolDraftCount() > 0 || vacationService.currentSchoolCarenciaAlertsCount() > 0) {
              <span class="w-2.5 h-2.5 rounded-full bg-amber-400 absolute -top-1 -right-1 ring-2 ring-white"></span>
            }
          </button>

          <!-- Botão Proeminente: Incluir Servidor com Direito Adquirido no Exercício -->
          @if (!authService.isTaxador()) {
            <button
              type="button"
              (click)="openExtemporaneousModal()"
              class="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
              title="Inclusão fora da taxação anual com validação de carência de 11 meses"
            >
              <mat-icon class="text-sm">person_add_alt</mat-icon>
              <span>+ Inclusão Extemporânea</span>
            </button>
          }
        </div>
      </div>

      @if (!authService.isTaxador()) {
        <!-- SECTION 2: ADICIONAR SERVIDOR NA ESCALA (COM ANÁLISE CONTRATUAL E REGRA ESTRITA DE 25 DIAS ÚTEIS) -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="bg-slate-50/80 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-sm text-slate-900 flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-[#007a4d] text-white flex items-center justify-center text-xs font-black">2</span>
            <span>Adicionar Servidor na Escala (25 Dias Úteis — Mem.-Circ. nº 20/2023)</span>
          </h3>
          <span class="text-[11px] text-slate-500">
            Escola: <strong class="text-slate-800">{{ vacationService.currentSchool().name }}</strong>
          </span>
        </div>

        <form [formGroup]="form" (ngSubmit)="onSubmitServer()" class="p-5 space-y-4 text-xs">
          <!-- Bloco A: Dados Contratuais e Período Aquisitivo (Lei Estadual nº 23.750/2020) -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 font-bold text-slate-800">
                <mat-icon class="text-sm text-[#007a4d]">badge</mat-icon>
                <span>Vínculo Contratual & Carência de 11 Meses (Lei nº 23.750/2020)</span>
              </div>
              <span class="text-[11px] text-slate-500">Preencha os dados do contrato antes de lançar as datas</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label for="crgContractType" class="block font-semibold text-slate-700 mb-1">
                  Vínculo Funcional: <span class="text-rose-500">*</span>
                </label>
                <select
                  id="crgContractType"
                  formControlName="contractType"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                >
                  <option value="Efetivo">Efetivo (Estatutário)</option>
                  <option value="Designado / Convocado">Contratado / Convocado (Lei 23.750/2020)</option>
                </select>
              </div>

              <div>
                <label for="crgContractStart" class="block font-semibold text-slate-700 mb-1">
                  Início do Contrato / Admissão: <span class="text-rose-500">*</span>
                </label>
                <input
                  id="crgContractStart"
                  type="date"
                  formControlName="contractStartDate"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <div>
                <label for="crgContractEnd" class="block font-semibold text-slate-700 mb-1">
                  Término Previsto do Contrato:
                </label>
                <input
                  id="crgContractEnd"
                  type="date"
                  formControlName="contractEndDate"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <div>
                <label for="crgContractNumber" class="block font-semibold text-slate-700 mb-1">
                  Nº do Contrato / Vigência:
                </label>
                <input
                  id="crgContractNumber"
                  type="text"
                  formControlName="contractNumber"
                  placeholder="Ex: 2026/0482"
                  class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>
            </div>

            <!-- Feedback em Tempo Real da Carência de 11 Meses -->
            @if (graceAnalysis(); as grace) {
              @if (grace.hasStartDate && !grace.isEligible) {
                <div class="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 flex items-start gap-2.5">
                  <mat-icon class="text-amber-700 text-base shrink-0 mt-0.5">gpp_bad</mat-icon>
                  <div class="text-[11px] leading-relaxed">
                    <strong class="font-bold">Servidor em período aquisitivo ({{ grace.monthsServed }} meses de exercício).</strong>
                    Direito a férias regulamentares será adquirido em
                    <strong class="font-mono text-amber-950">{{ grace.acquisitionDateBr }}</strong>.
                    Inclusão de férias bloqueada até o cumprimento da carência (Memorando-Circular nº 20/2023).
                  </div>
                </div>
              } @else if (grace.hasStartDate && grace.isEligible) {
                <div class="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-center gap-2 text-[11px]">
                  <mat-icon class="text-emerald-700 text-base">verified</mat-icon>
                  <span>
                    Período aquisitivo cumprido ({{ grace.monthsServed }} meses de efetivo exercício). Servidor apto para usufruir os 25 dias úteis.
                  </span>
                </div>
              } @else {
                <div class="p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 flex items-center gap-2 text-[11px]">
                  <mat-icon class="text-slate-500 text-base">info</mat-icon>
                  <span>Informe a data de início do contrato ou admissão para verificar a carência mínima de 11 meses.</span>
                </div>
              }
            }
          </div>

          <!-- Row 1: MASP, Nome, ADM -->
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-3">
              <label for="maspInput" class="block font-semibold text-slate-700 mb-1">
                MASP: <span class="text-rose-500">*</span>
              </label>
              <input
                id="maspInput"
                type="text"
                formControlName="masp"
                placeholder="000.000-0 ou 0.000.000-0"
                class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
              />
            </div>

            <div class="sm:col-span-7">
              <label for="nameInput" class="block font-semibold text-slate-700 mb-1">
                Nome do Servidor: <span class="text-rose-500">*</span>
              </label>
              <input
                id="nameInput"
                type="text"
                formControlName="name"
                placeholder="Nome completo em maiúsculas"
                (input)="onNameInput($event)"
                class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs uppercase font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
              />
            </div>

            <div class="sm:col-span-2">
              <label for="admSelect" class="block font-semibold text-slate-700 mb-1">
                ADM: <span class="text-rose-500">*</span>
              </label>
              <select
                id="admSelect"
                formControlName="adm"
                class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
              >
                <option value="01">01</option>
                <option value="02">02</option>
                <option value="03">03</option>
              </select>
            </div>
          </div>

          <!-- Row 2: Cargo / Função (Exclusivo Quadro Administrativo) -->
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label for="cargoInput" class="font-semibold text-slate-700">
                Cargo / Função (Quadro Administrativo): <span class="text-rose-500">*</span>
              </label>
              <div class="flex items-center gap-1.5 text-[10px]">
                <span class="text-slate-400">Sugestões:</span>
                <button
                  type="button"
                  (click)="setCargoQuick('ASBD1/A')"
                  class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono cursor-pointer"
                >
                  ASBD1/A
                </button>
                <button
                  type="button"
                  (click)="setCargoQuick('ATBD1/A')"
                  class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono cursor-pointer"
                >
                  ATBD1/A
                </button>
                <button
                  type="button"
                  (click)="setCargoQuick('SEC-ESC')"
                  class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono cursor-pointer"
                >
                  SEC-ESC
                </button>
                <button
                  type="button"
                  (click)="setCargoQuick('ANE-SRE')"
                  class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono cursor-pointer"
                >
                  ANE-SRE
                </button>
              </div>
            </div>
            <input
              id="cargoInput"
              type="text"
              formControlName="cargo"
              placeholder="Ex: ATBD1/A, ASBD1/A, SEC-ESC, ANE-SRE"
              class="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
            />
          </div>

          <!-- Pergunta explícita de Fracionamento -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div class="font-bold text-slate-800 flex items-center justify-between gap-2">
              <span>Deseja dividir o período de férias?</span>
              <span class="text-[11px] font-normal text-slate-500">Soma obrigatória de 25 dias úteis (mín. 10 dias por fração)</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                (click)="setSplitMode(false)"
                [class]="!isSplitMode()
                  ? 'border-[#007a4d] bg-emerald-50 text-emerald-950 font-bold'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
                class="p-2.5 border rounded-xl text-left transition-all cursor-pointer flex items-center gap-2"
              >
                <mat-icon class="text-base">{{ !isSplitMode() ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
                <div>
                  <div class="text-xs">Não — Período Único</div>
                  <div class="text-[10px] opacity-75">25 dias úteis corridos (excluindo fins de semana e feriados)</div>
                </div>
              </button>

              <button
                type="button"
                (click)="setSplitMode(true)"
                [class]="isSplitMode()
                  ? 'border-[#007a4d] bg-emerald-50 text-emerald-950 font-bold'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
                class="p-2.5 border rounded-xl text-left transition-all cursor-pointer flex items-center gap-2"
              >
                <mat-icon class="text-base">{{ isSplitMode() ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
                <div>
                  <div class="text-xs">Sim — Dividido em 2 Frações</div>
                  <div class="text-[10px] opacity-75">Qualquer combinação com piso de 10 dias úteis (ex: 10+15, 15+10, 12+13)</div>
                </div>
              </button>
            </div>
          </div>

          <!-- Row 3: Período 1 (Sempre Visível) e Período 2 (Dinâmico quando Dividido) -->
          <div [class]="isSplitMode() ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'">
            <!-- 1º Período de Férias (Obrigatório) -->
            <div class="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 space-y-2">
              <div class="flex items-center justify-between pb-1 border-b border-slate-200/80">
                <span class="font-bold text-slate-900">1º Período de Férias (Obrigatório)</span>
                <span class="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md font-semibold border border-blue-100">
                  Cálculo Automático de Dias Úteis
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div>
                  <label for="period1Start" class="block font-medium text-slate-600 mb-0.5">Data Início: *</label>
                  <input
                    id="period1Start"
                    type="date"
                    formControlName="period1StartDate"
                    (change)="recalculatePeriod1()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-[#007a4d]"
                  />
                </div>

                <div>
                  <label for="period1Days" class="block font-medium text-slate-600 mb-0.5">Dias Úteis: *</label>
                  <input
                    id="period1Days"
                    type="number"
                    [min]="isSplitMode() ? 10 : 25"
                    [max]="isSplitMode() ? 15 : 25"
                    [readonly]="!isSplitMode()"
                    formControlName="period1Days"
                    (input)="onPeriod1DaysInput()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-800 tabular-nums focus:ring-1 focus:ring-[#007a4d] read-only:bg-slate-100"
                  />
                </div>

                <div>
                  <span class="block font-medium text-slate-500 mb-0.5">Término (Calculado):</span>
                  <div class="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 font-semibold h-[30px] flex items-center tabular-nums">
                    {{ period1EndDateDisplay() || 'dd/mm/aaaa' }}
                  </div>
                </div>

                <div>
                  <span class="block font-medium text-slate-500 mb-0.5">Retorno ao Trabalho:</span>
                  <div class="bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1.5 text-xs text-emerald-800 font-bold h-[30px] flex items-center tabular-nums">
                    {{ period1ReturnDateDisplay() || 'dd/mm/aaaa' }}
                  </div>
                </div>
              </div>
            </div>

            <!-- 2º Período de Férias (Exibido somente se dividir) -->
            @if (isSplitMode()) {
              <div class="border border-blue-200 rounded-xl p-3.5 bg-blue-50/30 space-y-2">
                <div class="flex items-center justify-between pb-1 border-b border-blue-200/80">
                  <span class="font-bold text-slate-900">2º Período de Férias (Fração Complementar)</span>
                  <span class="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md font-semibold border border-blue-100">
                    Mínimo 10 dias úteis
                  </span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div>
                    <label for="period2Start" class="block font-medium text-slate-600 mb-0.5">Data Início: *</label>
                    <input
                      id="period2Start"
                      type="date"
                      formControlName="period2StartDate"
                      (change)="recalculatePeriod2()"
                      class="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-800 focus:ring-1 focus:ring-[#007a4d]"
                    />
                  </div>

                  <div>
                    <label for="period2Days" class="block font-medium text-slate-600 mb-0.5">Dias Úteis: *</label>
                    <input
                      id="period2Days"
                      type="number"
                      min="10"
                      max="15"
                      formControlName="period2Days"
                      (input)="onPeriod2DaysInput()"
                      class="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-800 tabular-nums focus:ring-1 focus:ring-[#007a4d]"
                    />
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">Término (Calculado):</span>
                    <div class="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 font-semibold h-[30px] flex items-center tabular-nums">
                      {{ period2EndDateDisplay() || 'dd/mm/aaaa' }}
                    </div>
                  </div>

                  <div>
                    <span class="block font-medium text-slate-500 mb-0.5">Retorno ao Trabalho:</span>
                    <div class="bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1.5 text-xs text-emerald-800 font-bold h-[30px] flex items-center tabular-nums">
                      {{ period2ReturnDateDisplay() || 'dd/mm/aaaa' }}
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Mensagem de Erro de Regra Legal (25 dias / Cronologia / Contrato) -->
          @if (scheduleValidationError(); as errMsg) {
            <div class="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] flex items-center gap-2 font-semibold">
              <mat-icon class="text-rose-600 text-base shrink-0">error</mat-icon>
              <span>{{ errMsg }}</span>
            </div>
          }

          <!-- Bottom Summary Bar with Total Days and Action Buttons -->
          <div class="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div class="text-xs font-bold text-slate-800 flex items-center gap-2">
              <span>Total de Dias Úteis Agendados:</span>
              <span
                [class]="totalDaysScheduled() === REQUIRED_TOTAL_DAYS ? 'bg-emerald-50 text-[#007a4d] border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'"
                class="border px-2.5 py-1 rounded-lg font-black text-sm tabular-nums"
              >
                {{ totalDaysScheduled() }} / {{ REQUIRED_TOTAL_DAYS }} dias úteis
              </span>
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="onResetForm()"
                class="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <mat-icon class="text-sm">cleaning_services</mat-icon>
                <span>Limpar Formulário</span>
              </button>

              <button
                type="submit"
                [disabled]="!canSubmitForm()"
                class="px-5 py-2.5 bg-[#002f5a] hover:bg-[#002242] disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <mat-icon class="text-sm">add</mat-icon>
                <span>Inserir Servidor na Escala</span>
              </button>
            </div>
          </div>
        </form>
      </div>
      }

      @if (!authService.isTaxador()) {
        <!-- SECTION 3: GERENCIAMENTO DOS SERVIDORES CADASTRADOS -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="bg-slate-50/80 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-sm text-slate-900 flex items-center gap-2">
              <span class="w-6 h-6 rounded-lg bg-[#002f5a] text-white flex items-center justify-center text-xs font-black">3</span>
              <span>Gerenciamento dos Servidores Cadastrados ( {{ registeredSchedules().length }} )</span>
            </h3>
            <p class="text-[11px] text-slate-500 mt-0.5">
              Gerencie a ordem oficial, consulte o histórico de alterações (ChangeLog), emita termos A4 ou sincronize com o Google Calendar.
            </p>
          </div>

          <button
            type="button"
            (click)="exportToGoogleCalendar()"
            class="px-3.5 py-1.5 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
          >
            <mat-icon class="text-xs">calendar_month</mat-icon>
            <span>Sync com Google Calendar</span>
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="bg-slate-100/70 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                <th class="py-2.5 px-3 w-8 text-center">Nº</th>
                <th class="py-2.5 px-3">MASP</th>
                <th class="py-2.5 px-3">Nome Completo</th>
                <th class="py-2.5 px-2 text-center w-12">ADM</th>
                <th class="py-2.5 px-3 font-mono">Cargo</th>
                <th class="py-2.5 px-3">1º Período</th>
                <th class="py-2.5 px-3">2º Período</th>
                <th class="py-2.5 px-2 text-center">Total Úteis</th>
                <th class="py-2.5 px-3 text-center">Status</th>
                <th class="py-2.5 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (item of registeredSchedules(); track item.schedule.id; let idx = $index) {
                <tr class="hover:bg-slate-50/70 transition-colors">
                  <td class="py-2.5 px-3 text-center font-bold text-slate-400 tabular-nums">
                    {{ idx + 1 }}
                  </td>
                  <td class="py-2.5 px-3 font-mono font-medium text-slate-800 tabular-nums">
                    {{ item.staff?.masp }}
                  </td>
                  <td class="py-2.5 px-3 font-bold text-slate-900 uppercase">
                    {{ item.staff?.name }}
                  </td>
                  <td class="py-2.5 px-2 text-center font-bold text-slate-700">
                    {{ item.schedule.adm || item.staff?.adm || '01' }}
                  </td>
                  <td class="py-2.5 px-3 font-mono font-semibold text-slate-700">
                    {{ item.staff?.cargoFormal || item.staff?.role }}
                  </td>
                  <td class="py-2.5 px-3 tabular-nums">
                    @if (item.schedule.periods[0]; as p1) {
                      <div class="text-[11px]">
                        <strong>{{ formatDisplayDate(p1.startDate) }}</strong> a <strong>{{ formatDisplayDate(p1.endDate) }}</strong>
                        <span class="text-slate-500 font-medium">({{ p1.days }} úteis)</span>
                      </div>
                    } @else {
                      <span class="text-slate-300">—</span>
                    }
                  </td>
                  <td class="py-2.5 px-3 tabular-nums">
                    @if (item.schedule.periods[1]; as p2) {
                      <div class="text-[11px]">
                        <strong>{{ formatDisplayDate(p2.startDate) }}</strong> a <strong>{{ formatDisplayDate(p2.endDate) }}</strong>
                        <span class="text-slate-500 font-medium">({{ p2.days }} úteis)</span>
                      </div>
                    } @else {
                      <span class="text-slate-300">—</span>
                    }
                  </td>
                  <td class="py-2.5 px-2 text-center font-black text-[#007a4d] tabular-nums">
                    {{ item.schedule.totalDays }} dias
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <div class="flex flex-col items-center gap-1">
                      <span
                        [class]="item.schedule.status === 'Homologado'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                          : item.schedule.status === 'Retificado'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                            : item.schedule.status === 'Aguardando Homologação Ad-Hoc'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200/80'
                              : item.schedule.status === 'Aguardando Homologação'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                : item.schedule.status === 'Rascunho'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                                  : 'bg-red-50 text-red-700 border border-red-200/80'"
                        class="px-2.5 py-1 text-xs font-semibold rounded-full inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        @if (item.schedule.status === 'Homologado') {
                          <mat-icon class="text-xs">verified</mat-icon>
                        } @else if (item.schedule.status === 'Retificado') {
                          <mat-icon class="text-xs">change_circle</mat-icon>
                        } @else if (item.schedule.status === 'Aguardando Homologação Ad-Hoc') {
                          <mat-icon class="text-xs">assignment_late</mat-icon>
                        } @else if (item.schedule.status === 'Aguardando Homologação') {
                          <mat-icon class="text-xs">hourglass_empty</mat-icon>
                        } @else if (item.schedule.status === 'Rascunho') {
                          <mat-icon class="text-xs">edit_note</mat-icon>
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
                  <td class="py-2.5 px-3 text-right">
                    <div class="flex items-center justify-end gap-1">
                      <!-- Termo A4 de Alteração / Inclusão Extemporânea -->
                      @if (canPrintAdjustmentReport(item.schedule)) {
                        <button
                          type="button"
                          (click)="openAdjustmentReport(item.schedule, item.staff || null)"
                          class="p-1 text-indigo-800 hover:bg-indigo-50 rounded-lg cursor-pointer"
                          title="Emitir Termo de Alteração / Inclusão Extemporânea (A4)"
                        >
                          <mat-icon class="text-sm">description</mat-icon>
                        </button>
                      }

                      <!-- Histórico de Alterações (Timeline Audit Trail) -->
                      <button
                        type="button"
                        (click)="toggleHistory(item.schedule.id)"
                        [class]="expandedHistoryId() === item.schedule.id ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-100'"
                        class="p-1 rounded-lg cursor-pointer transition-colors"
                        title="Histórico de Alterações"
                      >
                        <mat-icon class="text-sm">history</mat-icon>
                      </button>

                      <!-- Remarcação de período (se homologado ou retificado) -->
                      @if (item.schedule.status === 'Homologado' || item.schedule.status === 'Retificado') {
                        <button
                          type="button"
                          (click)="openRescheduleModal(item.schedule)"
                          class="p-1 text-blue-900 hover:bg-blue-50 rounded-lg cursor-pointer"
                          title="Solicitar Remarcação de Período (com recálculo em dias úteis)"
                        >
                          <mat-icon class="text-sm">update</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="openLicenseModal(item.schedule)"
                          class="p-1 text-purple-800 hover:bg-purple-50 rounded-lg cursor-pointer"
                          title="Injetar Afastamento Legal Prévio (LTS Art. 158 / Maternidade)"
                        >
                          <mat-icon class="text-sm">health_and_safety</mat-icon>
                        </button>
                      }

                      <!-- Reorder up/down -->
                      <button
                        type="button"
                        (click)="vacationService.reorderSchedule(item.schedule.id, 'up')"
                        [disabled]="idx === 0"
                        class="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                        title="Subir na lista oficial"
                      >
                        <mat-icon class="text-xs">arrow_upward</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="vacationService.reorderSchedule(item.schedule.id, 'down')"
                        [disabled]="idx === registeredSchedules().length - 1"
                        class="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                        title="Descer na lista oficial"
                      >
                        <mat-icon class="text-xs">arrow_downward</mat-icon>
                      </button>

                      <!-- Google Calendar Sync 1-Click -->
                      <button
                        type="button"
                        (click)="syncStaffGoogleCalendar(item)"
                        class="p-1 text-[#007a4d] hover:bg-emerald-50 rounded-lg cursor-pointer"
                        title="Sincronizar no Google Calendar"
                      >
                        <mat-icon class="text-sm">event</mat-icon>
                      </button>

                      <!-- Delete -->
                      <button
                        type="button"
                        (click)="onDelete(item)"
                        class="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="Excluir Servidor da Escala"
                      >
                        <mat-icon class="text-sm">delete</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>

                <!-- Linha Expansível: Histórico de Alterações (Audit Trail) -->
                @if (expandedHistoryId() === item.schedule.id) {
                  <tr class="bg-slate-50/90">
                    <td colspan="10" class="px-5 py-3.5 border-t border-slate-200">
                      <div class="space-y-2">
                        <div class="flex items-center justify-between">
                          <span class="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <mat-icon class="text-sm text-[#007a4d]">history</mat-icon>
                            <span>Histórico de Alterações (Trilha de Auditoria)</span>
                          </span>
                          <span class="text-[10px] text-slate-500 font-mono">
                            Registro: {{ item.schedule.id }}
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
                  <td colspan="10" class="py-10 text-center text-slate-400">
                    Nenhum registro inserido. Utilize o formulário acima para cadastrar os servidores da escala.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      }

      <!-- SECTION 4: DOCUMENTO OFICIAL SEE/MG - SRE CARANGOLA -->
      <div class="bg-white rounded-2xl border border-slate-300 shadow-md p-4 sm:p-8 text-slate-900 print:border-none print:shadow-none print:p-0">
        <!-- Barra de Ações Rápidas do Documento -->
        <div class="print:hidden flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
          <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <mat-icon class="text-[#007a4d]">verified</mat-icon>
            <span>Documento Oficial Atualizado Automaticamente — 25 Dias Úteis Regulamentares (Memorando-Circular nº 20/2023)</span>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="printOfficialDocument()"
              class="px-4 py-2 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <mat-icon class="text-base">print</mat-icon>
              <span>Imprimir / Salvar em PDF</span>
            </button>
          </div>
        </div>

        <!-- TIMBRADO OFICIAL -->
        <div class="border-2 border-slate-900 p-3 mb-1">
          <div class="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4">
            <div class="flex items-center gap-4 text-center sm:text-left">
              <div class="w-16 h-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" class="w-16 h-16">
                  <circle cx="50" cy="50" r="46" fill="#ffffff" stroke="#c0392b" stroke-width="2.5" />
                  <path d="M 22 75 C 12 55 18 30 35 18" fill="none" stroke="#27ae60" stroke-width="3" stroke-linecap="round" />
                  <path d="M 78 75 C 88 55 82 30 65 18" fill="none" stroke="#27ae60" stroke-width="3" stroke-linecap="round" />
                  <polygon points="50,26 26,70 74,70" fill="#c0392b" />
                  <text x="50" y="58" font-size="7" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="serif">
                    LIBERTAS
                  </text>
                  <rect x="25" y="78" width="50" height="9" rx="2" fill="#2980b9" />
                  <text x="50" y="85" font-size="5.5" font-weight="bold" fill="#ffffff" text-anchor="middle">
                    MINAS GERAIS
                  </text>
                </svg>
              </div>

              <div>
                <h4 class="text-xs sm:text-sm font-black uppercase tracking-tight text-slate-950">
                  SUPERINTENDÊNCIA REGIONAL DE ENSINO DE CARANGOLA
                </h4>
                <div class="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
                  DIRETORIA DE PESSOAL - DIPE
                </div>
                <div class="text-xs font-semibold text-slate-900 mt-1 flex flex-wrap items-center gap-x-4">
                  <span>ESCOLA ESTADUAL: <strong class="font-black uppercase">{{ vacationService.currentSchool().name }}</strong></span>
                  <span>MUNICÍPIO: <strong class="font-black uppercase">{{ vacationService.currentSchool().municipality }} - MG</strong></span>
                </div>
              </div>
            </div>

            <div class="w-48 h-20 border border-slate-700 flex items-center justify-center text-center p-2 text-slate-500 font-mono text-[10px] tracking-widest uppercase shrink-0">
              CARIMBO DA UNIDADE ESCOLAR
            </div>
          </div>
        </div>

        <div class="border-x-2 border-b-2 border-slate-900 bg-slate-100 text-center py-1.5 px-2">
          <div class="text-xs font-black uppercase text-slate-950 tracking-wide">
            ESCALA DE FÉRIAS REGULAMENTARES (25 DIAS ÚTEIS - MEMORANDO-CIRCULAR Nº 20/2023) - QUADRO ADMINISTRATIVO - {{ vacationService.selectedExerciseYear() }}
          </div>
        </div>

        <div class="border-x-2 border-b-2 border-slate-900 bg-white text-center py-1 px-2">
          <div class="text-[9px] font-bold uppercase text-slate-800 tracking-wider">
            AS FÉRIAS AGENDADAS NÃO PODERÃO SOFRER ALTERAÇÃO SEM AUTORIZAÇÃO DA CHEFIA IMEDIATA E A BEM DO SERVIÇO PÚBLICO
          </div>
        </div>

        <div class="border-x-2 border-b-2 border-slate-900 overflow-x-auto">
          <table class="w-full text-center border-collapse text-[10px]">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-bold border-b border-slate-900 uppercase">
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">MASP</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 text-left">NOME</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-10">ADM</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">CARGO</th>
                <th colspan="3" class="border border-slate-900 p-1">1º PERÍODO</th>
                <th colspan="3" class="border border-slate-900 p-1">2º PERÍODO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-14">DIAS ÚTEIS</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-24">SITUAÇÃO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-32">ASSINATURA</th>
              </tr>
              <tr class="bg-slate-100 text-slate-900 font-bold border-b border-slate-900 text-[9px] uppercase">
                <th class="border border-slate-900 p-1 w-18">INÍCIO</th>
                <th class="border border-slate-900 p-1 w-18">TÉRMINO</th>
                <th class="border border-slate-900 p-1 w-10">DIAS</th>
                <th class="border border-slate-900 p-1 w-18">INÍCIO</th>
                <th class="border border-slate-900 p-1 w-18">TÉRMINO</th>
                <th class="border border-slate-900 p-1 w-10">DIAS</th>
              </tr>
            </thead>
            <tbody>
              @for (item of registeredSchedules(); track item.schedule.id) {
                <tr class="border-b border-slate-400 hover:bg-slate-50/50">
                  <td class="border border-slate-900 p-1.5 font-mono text-slate-900">
                    {{ item.staff?.masp }}
                  </td>
                  <td class="border border-slate-900 p-1.5 text-left font-bold text-slate-950 uppercase">
                    {{ item.staff?.name }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-bold">
                    {{ item.schedule.adm || item.staff?.adm || '01' }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-mono font-semibold">
                    {{ item.staff?.cargoFormal || item.staff?.role }}
                  </td>
                  <td class="border border-slate-900 p-1">
                    {{ item.schedule.periods[0] ? formatDisplayDate(item.schedule.periods[0].startDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1">
                    {{ item.schedule.periods[0] ? formatDisplayDate(item.schedule.periods[0].endDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-bold">
                    {{ item.schedule.periods[0] ? item.schedule.periods[0].days : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1">
                    {{ item.schedule.periods[1] ? formatDisplayDate(item.schedule.periods[1].startDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1">
                    {{ item.schedule.periods[1] ? formatDisplayDate(item.schedule.periods[1].endDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-bold">
                    {{ item.schedule.periods[1] ? item.schedule.periods[1].days : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-black text-slate-950">
                    {{ item.schedule.totalDays }}
                  </td>
                  <td class="border border-slate-900 p-1 text-[9px] font-semibold">
                    @if (item.hasConflict) {
                      <span class="text-rose-600 font-bold uppercase block">SOBREPOSIÇÃO</span>
                    } @else {
                      <span class="text-emerald-700 font-bold uppercase block">REGULAR</span>
                    }
                    @if (item.schedule.status === 'Homologado') {
                      <span class="text-emerald-800 font-bold uppercase text-[8px] block mt-0.5">✓ HOMOLOGADO</span>
                    } @else {
                      <span class="text-amber-700 font-bold uppercase text-[8px] block mt-0.5">PENDENTE</span>
                    }
                  </td>
                  <td class="border border-slate-900 p-1.5 text-[9px]">
                    @if (item.schedule.status === 'Homologado') {
                      <div class="text-[8px] text-slate-800 font-semibold leading-tight">
                        <span class="text-emerald-700 font-bold block">Homologado por:</span>
                        {{ item.schedule.approvedBy }}
                        <span class="block text-slate-500">{{ formatDateBr(item.schedule.approvedAt || '') }}</span>
                      </div>
                    } @else if (authService.isTaxador()) {
                      <button
                        type="button"
                        (click)="vacationService.homologateSchedule(item.schedule.id)"
                        class="px-2.5 py-1 bg-[#007a4d] hover:bg-[#00633e] text-white font-bold rounded-lg text-[9px] shadow-xs cursor-pointer transition-all inline-flex items-center gap-1 print:hidden"
                        title="Homologar férias deste servidor"
                      >
                        <mat-icon class="text-xs">check_circle</mat-icon>
                        <span>Homologar</span>
                      </button>
                      <span class="hidden print:inline-block text-[8px] text-slate-400">Pendente</span>
                    } @else {
                      <span class="print:inline-block border-b border-dotted border-slate-400 w-full h-4"></span>
                    }
                  </td>
                </tr>
              }

              @for (blank of blankRows(); track blank) {
                <tr class="border-b border-slate-400 h-7 text-transparent">
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                  <td class="border border-slate-900 p-1">&nbsp;</td>
                  <td class="border border-slate-900 p-1.5">&nbsp;</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="mt-8 pt-4 grid grid-cols-2 gap-8 text-center text-xs">
          <div class="border-t border-slate-800 pt-2">
            <div class="font-bold text-slate-950 uppercase">{{ vacationService.currentSchool().director }}</div>
            <div class="text-[10px] text-slate-600">Diretor(a) Escolar — Assinatura e Carimbo</div>
          </div>
          <div class="border-t border-slate-800 pt-2">
            <div class="font-bold text-slate-950 uppercase">Superintendência Regional de Ensino de Carangola</div>
            <div class="text-[10px] text-slate-600">DIPE — Diretoria de Pessoal / Homologação</div>
          </div>
        </div>
      </div>

      <!-- Drawer de Consulta de Ajuda e Checklist Digital -->
      @if (isHelpDrawerOpen()) {
        <app-operational-help-drawer (closeDrawer)="isHelpDrawerOpen.set(false)" />
      }

      <!-- Modal de Gestão do Ciclo de Vida: Remarcação, Licença e Extemporâneo -->
      @if (maintenanceMode()) {
        <app-schedules-maintenance-view
          [mode]="maintenanceMode()"
          [targetSchedule]="maintenanceSchedule()"
          (closeModal)="closeMaintenanceModal()"
          (updated)="onMaintenanceUpdated()"
        />
      }

      <!-- Termo A4 de Alteração / Inclusão Extemporânea -->
      @if (adjustmentReportItem(); as reportItem) {
        <app-vacation-adjustment-report
          [schedule]="reportItem.schedule"
          [staff]="reportItem.staff"
          (closed)="adjustmentReportItem.set(null)"
        />
      }

      <!-- Modal de Confirmação de Exclusão de Escala -->
      @if (confirmDeleteItem(); as itemToDelete) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs print:hidden">
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden">
            <div class="bg-rose-700 text-white px-5 py-4 flex items-center gap-2.5">
              <mat-icon>delete</mat-icon>
              <h3 class="text-sm font-bold">Confirmar Remoção da Escala</h3>
            </div>
            <div class="p-5 text-xs text-slate-700 leading-relaxed">
              Deseja realmente remover <strong>{{ itemToDelete.staff?.name || 'este servidor' }}</strong> da escala oficial?
            </div>
            <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                (click)="confirmDeleteItem.set(null)"
                class="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="executeDelete()"
                class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <mat-icon class="text-sm">delete</mat-icon>
                <span>Remover</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CarangolaScaleView {
  readonly vacationService = inject(VacationService);
  readonly authService = inject(AuthService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly REQUIRED_TOTAL_DAYS = TOTAL_WORKING_DAYS;

  formatDateBr(dateStr: string): string {
    return formatDateBr(dateStr);
  }

  get isSchoolUser(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === 'ESCOLA' || role === 'ESCOLA_DIRECAO';
  }

  readonly isHelpDrawerOpen = signal(false);
  readonly maintenanceMode = signal<MaintenanceMode>(null);
  readonly maintenanceSchedule = signal<VacationSchedule | null>(null);
  readonly expandedHistoryId = signal<string | null>(null);
  readonly adjustmentReportItem = signal<{ schedule: VacationSchedule; staff: StaffMember | null } | null>(null);
  readonly confirmDeleteItem = signal<{ schedule: VacationSchedule; staff: StaffMember | undefined } | null>(null);
  readonly isSplitMode = signal<boolean>(false);

  readonly form = new FormGroup({
    contractType: new FormControl<'Efetivo' | 'Designado / Convocado'>('Efetivo', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    contractStartDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    contractEndDate: new FormControl<string>('', { nonNullable: true }),
    contractNumber: new FormControl<string>('', { nonNullable: true }),
    masp: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    adm: new FormControl<string>('01', { nonNullable: true, validators: [Validators.required] }),
    cargo: new FormControl<string>('ATBD1/A', { nonNullable: true, validators: [Validators.required] }),
    period1StartDate: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    period1Days: new FormControl<number>(TOTAL_WORKING_DAYS, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(10), Validators.max(TOTAL_WORKING_DAYS)],
    }),
    period2StartDate: new FormControl<string>('', { nonNullable: true }),
    period2Days: new FormControl<number | null>(null),
  });

  // Sinais espelhados para reatividade imediata em Computed Signals
  readonly contractTypeSignal = signal<'Efetivo' | 'Designado / Convocado'>('Efetivo');
  readonly contractStartSignal = signal<string>('');
  readonly contractEndSignal = signal<string>('');
  readonly period1StartSignal = signal<string>('');
  readonly period1DaysSignal = signal<number>(TOTAL_WORKING_DAYS);
  readonly period2StartSignal = signal<string>('');
  readonly period2DaysSignal = signal<number>(0);

  readonly period1EndDate = signal<string>('');
  readonly period1ReturnDate = signal<string>('');
  readonly period2EndDate = signal<string>('');
  readonly period2ReturnDate = signal<string>('');

  readonly period1EndDateDisplay = computed(() => this.formatDisplayDate(this.period1EndDate()));
  readonly period1ReturnDateDisplay = computed(() => this.formatDisplayDate(this.period1ReturnDate()));
  readonly period2EndDateDisplay = computed(() => this.formatDisplayDate(this.period2EndDate()));
  readonly period2ReturnDateDisplay = computed(() => this.formatDisplayDate(this.period2ReturnDate()));

  readonly totalDaysScheduled = computed(() => {
    const d1 = Number(this.period1DaysSignal()) || 0;
    const d2 = this.isSplitMode() ? Number(this.period2DaysSignal()) || 0 : 0;
    return d1 + d2;
  });

  readonly graceAnalysis = computed(() => {
    const startContract = this.contractStartSignal();
    if (!startContract) {
      return {
        hasStartDate: false,
        isEligible: false,
        monthsServed: 0,
        acquisitionDateBr: '',
      };
    }

    const referenceDate = this.period1StartSignal() || new Date().toISOString().split('T')[0];
    const check = LegalVacationValidator.validateGracePeriod(
      {
        masp: this.form.controls.masp.value || '',
        contractType: this.contractTypeSignal(),
        admissionDate: startContract,
      },
      referenceDate
    );

    const adm = parseDateBrOrIso(startContract);
    const acq = new Date(adm);
    acq.setMonth(acq.getMonth() + 11);

    return {
      hasStartDate: true,
      isEligible: check.isValid,
      monthsServed: check.servedMonths ?? 0,
      acquisitionDateBr: formatDateBr(acq),
    };
  });

  readonly scheduleValidationError = computed(() => {
    const grace = this.graceAnalysis();
    if (grace.hasStartDate && !grace.isEligible) {
      return `Servidor em período aquisitivo (${grace.monthsServed} meses de exercício). Direito adquirido em ${grace.acquisitionDateBr}.`;
    }

    const p1Start = this.period1StartSignal();
    const p1Days = this.period1DaysSignal();
    const p2Start = this.period2StartSignal();
    const p2Days = this.period2DaysSignal();

    if (this.isSplitMode()) {
      if (p1Days < 10 || p2Days < 10) {
        return 'No fracionamento em 2 períodos, nenhuma fração pode ser inferior a 10 dias úteis.';
      }
      if (p1Days + p2Days !== TOTAL_WORKING_DAYS) {
        return `A soma das duas frações (${p1Days} + ${p2Days}) deve ser obrigatoriamente igual a ${TOTAL_WORKING_DAYS} dias úteis.`;
      }
      if (p1Start && !p2Start) {
        return 'Informe a data de início do 2º período de férias.';
      }
      if (this.period1EndDate() && p2Start && p2Start <= this.period1EndDate()) {
        return 'O 2º período deve iniciar estritamente após o término do 1º período.';
      }
    } else if (p1Days !== TOTAL_WORKING_DAYS) {
      return `Em período único, a duração regulamentar do Quadro Administrativo é de exatamente ${TOTAL_WORKING_DAYS} dias úteis.`;
    }

    const contractEnd = this.contractEndSignal();
    if (this.contractTypeSignal() === 'Designado / Convocado' && contractEnd) {
      const lastEnd = this.isSplitMode() ? this.period2EndDate() : this.period1EndDate();
      if (lastEnd && lastEnd > contractEnd) {
        return `Para contratados temporários (Lei nº 23.750/2020), todo o usufruto deve ocorrer até o término do contrato (${formatDateBr(contractEnd)}).`;
      }
    }

    return '';
  });

  readonly canSubmitForm = computed(() => {
    if (this.form.invalid) return false;
    if (!this.graceAnalysis().isEligible) return false;
    if (this.totalDaysScheduled() !== TOTAL_WORKING_DAYS) return false;
    if (!this.period1StartSignal() || !this.period1EndDate()) return false;
    if (this.isSplitMode() && (!this.period2StartSignal() || !this.period2EndDate())) return false;
    if (this.scheduleValidationError()) return false;
    return true;
  });

  readonly registeredSchedules = computed(() => {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const conflicts = this.vacationService.detectedConflicts();

    return schedules.map((sch) => {
      const staff = staffMap.get(sch.staffId);
      const hasConflict = conflicts.some(
        (c) => c.staffA.id === sch.staffId || c.staffB.id === sch.staffId
      );

      return {
        schedule: sch,
        staff,
        hasConflict,
      };
    });
  });

  readonly blankRows = computed(() => {
    const currentCount = this.registeredSchedules().length;
    const needed = Math.max(0, 6 - currentCount);
    return Array.from({ length: needed }, (_, i) => i);
  });

  constructor() {
    this.form.controls.contractType.valueChanges.subscribe((v) => this.contractTypeSignal.set(v));
    this.form.controls.contractStartDate.valueChanges.subscribe((v) => this.contractStartSignal.set(v));
    this.form.controls.contractEndDate.valueChanges.subscribe((v) => this.contractEndSignal.set(v));
    this.form.controls.period1StartDate.valueChanges.subscribe((v) => this.period1StartSignal.set(v));
    this.form.controls.period2StartDate.valueChanges.subscribe((v) => this.period2StartSignal.set(v));
  }

  setSplitMode(split: boolean): void {
    this.isSplitMode.set(split);
    if (!split) {
      this.form.patchValue({
        period1Days: TOTAL_WORKING_DAYS,
        period2StartDate: '',
        period2Days: null,
      });
      this.period1DaysSignal.set(TOTAL_WORKING_DAYS);
      this.period2StartSignal.set('');
      this.period2DaysSignal.set(0);
      this.period2EndDate.set('');
      this.period2ReturnDate.set('');
      this.recalculatePeriod1();
    } else {
      this.form.patchValue({
        period1Days: 15,
        period2Days: 10,
      });
      this.period1DaysSignal.set(15);
      this.period2DaysSignal.set(10);
      this.recalculatePeriod1();
      this.recalculatePeriod2();
    }
  }

  onPeriod1DaysInput(): void {
    const raw = Number(this.form.controls.period1Days.value) || 0;
    this.period1DaysSignal.set(raw);
    if (this.isSplitMode() && raw >= 10 && raw <= 15) {
      const complementary = TOTAL_WORKING_DAYS - raw;
      this.form.controls.period2Days.setValue(complementary, { emitEvent: false });
      this.period2DaysSignal.set(complementary);
      this.recalculatePeriod2();
    }
    this.recalculatePeriod1();
  }

  onPeriod2DaysInput(): void {
    const raw = Number(this.form.controls.period2Days.value) || 0;
    this.period2DaysSignal.set(raw);
    if (this.isSplitMode() && raw >= 10 && raw <= 15) {
      const complementary = TOTAL_WORKING_DAYS - raw;
      this.form.controls.period1Days.setValue(complementary, { emitEvent: false });
      this.period1DaysSignal.set(complementary);
      this.recalculatePeriod1();
    }
    this.recalculatePeriod2();
  }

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

  onMaintenanceUpdated(): void {
    this.closeMaintenanceModal();
  }

  toggleHistory(scheduleId: string): void {
    this.expandedHistoryId.update((cur) => (cur === scheduleId ? null : scheduleId));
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

  onSchoolChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target?.value) {
      this.vacationService.setSchool(target.value);
    }
  }

  onYearChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target?.value) {
      this.vacationService.setExerciseYear(parseInt(target.value, 10));
    }
  }

  onNameInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target) {
      const upper = target.value.toUpperCase();
      this.form.controls.name.setValue(upper, { emitEvent: false });
    }
  }

  setCargoQuick(cargoCode: string): void {
    this.form.controls.cargo.setValue(cargoCode);
  }

  recalculatePeriod1(): void {
    const start = this.form.controls.period1StartDate.value;
    const days = Number(this.form.controls.period1Days.value);
    this.period1StartSignal.set(start);
    this.period1DaysSignal.set(days || 0);
    if (start && days > 0) {
      const calc = this.vacationService.calculateEndDateWorkingDays(start, days);
      this.period1EndDate.set(calc.endDate);
      this.period1ReturnDate.set(calc.returnDate);
    } else {
      this.period1EndDate.set('');
      this.period1ReturnDate.set('');
    }
  }

  recalculatePeriod2(): void {
    const start = this.form.controls.period2StartDate.value;
    const days = Number(this.form.controls.period2Days.value);
    this.period2StartSignal.set(start);
    this.period2DaysSignal.set(days || 0);
    if (this.isSplitMode() && start && days > 0) {
      const calc = this.vacationService.calculateEndDateWorkingDays(start, days);
      this.period2EndDate.set(calc.endDate);
      this.period2ReturnDate.set(calc.returnDate);
    } else {
      this.period2EndDate.set('');
      this.period2ReturnDate.set('');
    }
  }

  private resolveFractionType(p1: number, p2: number, split: boolean): VacationFractionType {
    if (!split) return 'integral_25';
    if (p1 === 10 && p2 === 15) return 'fracionado_10_15';
    if (p1 === 15 && p2 === 10) return 'fracionado_15_10';
    if (p1 === 12 && p2 === 13) return 'fracionado_12_13';
    return 'personalizado';
  }

  onSubmitServer(): void {
    if (!this.canSubmitForm()) return;

    const values = this.form.getRawValue();
    const schoolId = this.vacationService.selectedSchoolId();
    const p1Days = Number(values.period1Days);
    const p2Days = this.isSplitMode() ? Number(values.period2Days) || 0 : 0;

    const newStaff = this.vacationService.addStaff({
      masp: values.masp,
      name: values.name.toUpperCase(),
      adm: values.adm,
      role: values.cargo,
      cargoFormal: values.cargo,
      roleCategory: values.cargo.includes('ASB') ? 'Apoio' : values.cargo.includes('SEC') ? 'Gestão' : 'Administrativo',
      department: values.cargo.includes('ASB') ? 'Serviços Gerais e Limpeza' : 'Secretaria Escolar',
      schoolId,
      admissionDate: values.contractStartDate,
      contractStartDate: values.contractStartDate,
      contractEndDate: values.contractEndDate || undefined,
      contractNumber: values.contractNumber || undefined,
      contractType: values.contractType,
      email: `${values.name.toLowerCase().replace(/\s+/g, '.')}@educacao.mg.gov.br`,
    });

    const periodsToSave: Omit<VacationPeriod, 'id'>[] = [
      {
        order: 1,
        days: p1Days,
        startDate: values.period1StartDate,
        endDate: this.period1EndDate(),
        returnDate: this.period1ReturnDate(),
        status: 'Programado',
      },
    ];

    if (this.isSplitMode() && values.period2StartDate && p2Days >= 10) {
      periodsToSave.push({
        order: 2,
        days: p2Days,
        startDate: values.period2StartDate,
        endDate: this.period2EndDate(),
        returnDate: this.period2ReturnDate(),
        status: 'Programado',
      });
    }

    this.vacationService.saveSchedule({
      staffId: newStaff.id,
      schoolId,
      acquisitionPeriod: `${this.vacationService.selectedExerciseYear() - 1}/${this.vacationService.selectedExerciseYear()}`,
      exerciseYear: this.vacationService.selectedExerciseYear(),
      fractionType: this.resolveFractionType(p1Days, p2Days, this.isSplitMode()),
      periods: periodsToSave,
      status: 'Aguardando Homologação',
    });

    this.vacationService.showToast(
      `Servidor(a) ${newStaff.name} inserido(a) na escala com ${TOTAL_WORKING_DAYS} dias úteis regulamentares!`,
      'success'
    );

    this.onResetForm(false);
  }

  onResetForm(showFeedback = true): void {
    this.isSplitMode.set(false);
    this.form.reset({
      contractType: 'Efetivo',
      contractStartDate: '',
      contractEndDate: '',
      contractNumber: '',
      masp: '',
      name: '',
      adm: '01',
      cargo: 'ATBD1/A',
      period1StartDate: '',
      period1Days: TOTAL_WORKING_DAYS,
      period2StartDate: '',
      period2Days: null,
    });
    this.contractTypeSignal.set('Efetivo');
    this.contractStartSignal.set('');
    this.contractEndSignal.set('');
    this.period1StartSignal.set('');
    this.period1DaysSignal.set(TOTAL_WORKING_DAYS);
    this.period2StartSignal.set('');
    this.period2DaysSignal.set(0);
    this.period1EndDate.set('');
    this.period1ReturnDate.set('');
    this.period2EndDate.set('');
    this.period2ReturnDate.set('');
    if (showFeedback) {
      this.vacationService.showToast('Formulário limpo.', 'info');
    }
  }

  syncStaffGoogleCalendar(item: { schedule: VacationSchedule; staff: StaffMember | undefined }): void {
    if (!item.staff || item.schedule.periods.length === 0) return;
    const school = this.vacationService.currentSchool();
    if (typeof window !== 'undefined') {
      for (const period of item.schedule.periods) {
        const url = this.calendarService.getCalendarEventUrl(
          item.staff,
          period,
          school,
          item.schedule.status
        );
        const popup = window.open(url, '_blank', 'noopener,noreferrer');
        if (popup) {
          this.vacationService.markPeriodSynced(item.schedule.id, period.id);
        }
      }
    }
  }

  exportToGoogleCalendar(): void {
    const schs = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const school = this.vacationService.currentSchool();

    if (schs.length === 0) {
      this.vacationService.showToast('Nenhum servidor cadastrado nesta escala para exportar.', 'info');
      return;
    }

    const icsContent = this.calendarService.generateIcs(schs, staffMap, school);
    const fileName = `escala_ferias_${school.name.replace(/\s+/g, '_')}_${this.vacationService.selectedExerciseYear()}.ics`;
    this.calendarService.downloadIcs(fileName, icsContent);
    this.vacationService.showToast(`Arquivo baixado (${fileName}). Importe diretamente no seu Google Calendar!`, 'success');
  }

  onDelete(item: { schedule: VacationSchedule; staff: StaffMember | undefined }): void {
    this.confirmDeleteItem.set(item);
  }

  executeDelete(): void {
    const item = this.confirmDeleteItem();
    if (!item) return;
    this.vacationService.deleteSchedule(item.schedule.id);
    this.confirmDeleteItem.set(null);
  }

  printOfficialDocument(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  formatDisplayDate(dateStr: string | Date | null | undefined): string {
    return formatDateBr(dateStr);
  }
}
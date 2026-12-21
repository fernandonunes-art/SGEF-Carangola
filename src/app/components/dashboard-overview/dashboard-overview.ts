import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SgefCard } from '../sgef-card/sgef-card';
import { StaffMember, VacationPeriod, VacationSchedule } from '../../models/vacation.model';
import { VacationService } from '../../services/vacation';
import { formatDateBr } from '../../utils/date-utils';
import { AuthService } from '../../services/auth';
import { GoogleCalendar } from '../../services/google-calendar';

export interface UpcomingVacationItem {
  key: string;
  schedule: VacationSchedule;
  period: VacationPeriod;
  staff: StaffMember;
}

export type ConformityFilter = 'TODOS' | '100% Homologado' | 'Pendente de Homologação' | 'Em Elaboração' | 'Sem Lançamentos';
export type SortColumn = 'name' | 'municipality' | 'percentHomologado' | 'totalStaff' | 'pendentes';
export type SortDirection = 'asc' | 'desc';

export interface SchoolRowMetric {
  schoolId: string;
  name: string;
  code: string;
  municipality: string;
  director: string;
  email?: string;
  totalStaff: number;
  homologados: number;
  aguardandoHomologacao: number;
  rascunho: number;
  emGozo: number;
  percentHomologado: number;
  statusGeral: '100% Homologado' | 'Pendente de Homologação' | 'Em Elaboração' | 'Sem Lançamentos';
  lastAuditHash?: string;
  lastHomologatedAt?: string;
}

import { OFFICIAL_MUNICIPALITIES } from '../../data/schools-seed';

export const MUNICIPALITIES_SRE_CARANGOLA = OFFICIAL_MUNICIPALITIES;

@Component({
  selector: 'app-dashboard-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, SgefCard],
  template: `
    <div class="space-y-6">
      <!-- Top Navigation & View Mode Switcher -->
      <div class="print:hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <mat-icon class="text-[#007a4d]">analytics</mat-icon>
          </div>
          <div>
            <h1 class="text-base font-bold text-slate-900 leading-tight">
              {{ activeViewMode() === 'regional' ? 'Painel Geral de Monitoramento Regional DIPE' : 'Painel de Gestão da Unidade Escolar' }}
            </h1>
            <p class="text-xs text-slate-500">
              Superintendência Regional de Ensino de Carangola · Exercício Fiscal {{ vacationService.selectedExerciseYear() }}
            </p>
          </div>
        </div>

        <!-- View Mode Segmented Control (Visível apenas para DIPE_ADMIN / ADMIN_TI) -->
        @if (authService.isDipeAdmin()) {
          <div class="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs w-full sm:w-auto">
            <button
              type="button"
              (click)="setViewMode('regional')"
              [class]="activeViewMode() === 'regional'
                ? 'bg-[#007a4d] text-white font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 font-medium'"
              class="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-sm">public</mat-icon>
              <span>Monitoramento DIPE (30 Escolas)</span>
            </button>

            @if (!authService.isTaxador()) {
              <button
                type="button"
                (click)="setViewMode('school')"
                [class]="activeViewMode() === 'school'
                  ? 'bg-[#007a4d] text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 font-medium'"
                class="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap"
              >
                <mat-icon class="text-sm">school</mat-icon>
                <span>Visão Unidade Escolar</span>
              </button>
            }
          </div>
        }
      </div>

      <!-- ================================================================= -->
      <!-- MODO 1: MONITORAMENTO REGIONAL DIPE                               -->
      <!-- ================================================================= -->
      @if (activeViewMode() === 'regional' && authService.isDipeAdmin()) {
        <!-- Sub-abas do Painel Regional DIPE -->
        <div class="print:hidden flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            (click)="regionalSubTab.set('monitoring')"
            [class]="regionalSubTab() === 'monitoring'
              ? 'bg-slate-900 text-white font-bold shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 font-semibold'"
            class="px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <mat-icon class="text-sm">domain</mat-icon>
            <span>Monitoramento das 30 Escolas</span>
          </button>

          <button
            type="button"
            (click)="regionalSubTab.set('sisap')"
            [class]="regionalSubTab() === 'sisap'
              ? 'bg-[#007a4d] text-white font-bold shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 font-semibold'"
            class="px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <mat-icon class="text-sm">table_view</mat-icon>
            <span>Exportação SISAP</span>
            <span
              [class]="regionalSubTab() === 'sisap' ? 'bg-white/20 text-white' : 'bg-emerald-50 text-[#007a4d] border border-emerald-200'"
              class="text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums"
            >
              {{ filteredSisapRows().length }}
            </span>
          </button>
        </div>

        @if (regionalSubTab() === 'monitoring') {
        @if (serverLoadError(); as loadErr) {
          <div role="alert" class="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2 font-semibold">
              <mat-icon class="text-rose-600 text-base">error_outline</mat-icon>
              <span>{{ loadErr }}</span>
            </div>
            <button
              type="button"
              (click)="loadServerOverview()"
              class="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors"
            >
              Tentar Novamente
            </button>
          </div>
        }

        <!-- Macro Regional KPI Cards (Tailwind v4 - Folha de Pagamento SRE-Carangola Palette) -->
        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <!-- Card 1: Taxa Global de Homologação -->
          <div class="col-span-2 sm:col-span-1 md:col-span-2 bg-gradient-to-br from-blue-900 via-blue-950 to-slate-900 text-white p-5 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-blue-900 flex flex-col justify-between">
            <div class="flex items-center justify-between text-blue-200 text-xs font-semibold">
              <span class="tracking-wide">Homologação Regional</span>
              <mat-icon class="text-base text-emerald-400">verified</mat-icon>
            </div>
            <div class="my-2">
              <div class="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {{ regionalSummary().globalHomologationRate }}%
              </div>
              <div class="text-[11px] text-blue-200/90 mt-0.5">
                {{ regionalSummary().fullyHomologatedCount }} de {{ regionalSummary().totalSchools }} escolas 100% homologadas
              </div>
            </div>
            <!-- Progress Bar -->
            <div class="w-full bg-black/40 rounded-full h-2 overflow-hidden mt-1 border border-white/10">
              <div
                class="bg-emerald-400 h-2 rounded-full transition-all duration-500"
                [style.width.%]="regionalSummary().globalHomologationRate"
              ></div>
            </div>
          </div>

          <!-- Card 2: Total de Escolas -->
          <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <div class="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Escolas</span>
              <mat-icon class="text-base text-blue-900">account_balance</mat-icon>
            </div>
            <div class="text-2xl font-black text-slate-900 mt-2">
              {{ regionalSummary().totalSchools }}
            </div>
            <div class="text-[11px] text-slate-500 mt-1">
              11 Municípios SRE
            </div>
          </div>

          <!-- Card 3: Total Servidores Mapeados -->
          <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <div class="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Servidores</span>
              <mat-icon class="text-base text-blue-600">groups</mat-icon>
            </div>
            <div class="text-2xl font-black text-slate-900 mt-2">
              {{ regionalSummary().totalStaff }}
            </div>
            <div class="text-[11px] text-slate-500 mt-1">
              Quadro Administrativo
            </div>
          </div>

          <!-- Card 4: Férias Homologadas -->
          <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <div class="flex items-center justify-between text-emerald-800 text-xs font-semibold">
              <span>Homologadas</span>
              <mat-icon class="text-base text-emerald-600">check_circle</mat-icon>
            </div>
            <div class="text-2xl font-black text-emerald-600 mt-2">
              {{ regionalSummary().totalHomologados }}
            </div>
            <div class="text-[11px] text-emerald-700 mt-1">
              Com carimbo SHA-256
            </div>
          </div>

          <!-- Card 5: Aguardando Homologação -->
          <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <div class="flex items-center justify-between text-amber-700 text-xs font-semibold">
              <span>Aguardando</span>
              <mat-icon class="text-base text-amber-500">pending_actions</mat-icon>
            </div>
            <div class="text-2xl font-black text-amber-600 mt-2">
              {{ regionalSummary().totalAguardando }}
            </div>
            <div class="text-[11px] text-amber-800 mt-1">
              Validadas p/ Servidor
            </div>
          </div>

          <!-- Card 6: Rascunho / Em Elaboração -->
          <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
            <div class="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Rascunho</span>
              <mat-icon class="text-base text-slate-400">edit_note</mat-icon>
            </div>
            <div class="text-2xl font-black text-slate-700 mt-2">
              {{ regionalSummary().totalRascunho }}
            </div>
            <div class="text-[11px] text-slate-400 mt-1">
              Em elaboração inicial
            </div>
          </div>
        </div>

        <!-- Matriz Tabular Completa para Inspeção da DIPE -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <!-- Table Controls Header: Filters, Search, Refresh -->
          <div class="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-[#007a4d]"></span>
              <h2 class="text-sm font-bold text-slate-900">
                Matriz de Conformidade das 30 Escolas Estaduais
              </h2>
              <span class="text-xs bg-emerald-100 text-[#007a4d] font-bold px-2 py-0.5 rounded-full">
                {{ filteredSchools().length }} de {{ allSchoolsMetric().length }} listadas
              </span>
            </div>

            <!-- Filters & Search Toolbar -->
            <div class="flex flex-wrap items-center gap-2.5">
              <!-- Search Input -->
              <div class="relative min-w-[200px] flex-1 sm:flex-initial">
                <mat-icon class="absolute left-2.5 top-2 text-slate-400 text-sm">search</mat-icon>
                <input
                  type="text"
                  placeholder="Buscar escola ou código..."
                  [value]="searchQuery()"
                  (input)="onSearchInput($event)"
                  class="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                />
              </div>

              <!-- Municipality Filter -->
              <div class="flex items-center bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700">
                <mat-icon class="text-slate-400 text-sm mr-1.5">location_on</mat-icon>
                <select
                  [value]="selectedMunicipality()"
                  (change)="onMunicipalityChange($event)"
                  class="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="TODOS">Todos os 11 Municípios</option>
                  @for (mun of municipalities; track mun) {
                    <option [value]="mun">{{ mun }}</option>
                  }
                </select>
              </div>

              <!-- Conformity Filter -->
              <div class="flex items-center bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700">
                <mat-icon class="text-slate-400 text-sm mr-1.5">filter_alt</mat-icon>
                <select
                  [value]="selectedConformity()"
                  (change)="onConformityChange($event)"
                  class="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="TODOS">Todos os Status</option>
                  <option value="100% Homologado">100% Homologado</option>
                  <option value="Pendente de Homologação">Pendente de Homologação</option>
                  <option value="Em Elaboração">Em Elaboração</option>
                  <option value="Sem Lançamentos">Sem Lançamentos</option>
                </select>
              </div>

              <!-- Refresh Button -->
              <button
                type="button"
                (click)="loadServerOverview()"
                title="Sincronizar com banco de dados do servidor"
                class="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer transition-colors"
              >
                <mat-icon class="text-base text-[#007a4d]">refresh</mat-icon>
              </button>
            </div>
          </div>

          <!-- Table Container -->
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-slate-700 border-collapse">
              <thead class="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200 select-none">
                <tr>
                  <th class="py-3 px-3 w-16 text-center">Cód.</th>
                  
                  <th class="py-3 px-3 cursor-pointer hover:bg-slate-200/60 transition-colors" (click)="toggleSort('name')">
                    <div class="flex items-center gap-1">
                      <span>Unidade Escolar</span>
                      @if (sortColumn() === 'name') {
                        <span class="text-xs text-blue-900 font-black">
                          {{ sortDirection() === 'asc' ? '▲' : '▼' }}
                        </span>
                      }
                    </div>
                  </th>

                  <th class="py-3 px-3 cursor-pointer hover:bg-slate-200/60 transition-colors" (click)="toggleSort('municipality')">
                    <div class="flex items-center gap-1">
                      <span>Município</span>
                      @if (sortColumn() === 'municipality') {
                        <span class="text-xs text-blue-900 font-black">
                          {{ sortDirection() === 'asc' ? '▲' : '▼' }}
                        </span>
                      }
                    </div>
                  </th>

                  <th class="py-3 px-3">Direção Titular</th>

                  <th class="py-3 px-3 text-center cursor-pointer hover:bg-slate-200/60 transition-colors" (click)="toggleSort('totalStaff')">
                    <div class="flex items-center justify-center gap-1">
                      <span>Quadro</span>
                      @if (sortColumn() === 'totalStaff') {
                        <span class="text-xs text-blue-900 font-black">
                          {{ sortDirection() === 'asc' ? '▲' : '▼' }}
                        </span>
                      }
                    </div>
                  </th>

                  <th class="py-3 px-3 text-center">Homologados</th>

                  <th class="py-3 px-3 text-center cursor-pointer hover:bg-slate-200/60 transition-colors" (click)="toggleSort('pendentes')">
                    <div class="flex items-center justify-center gap-1">
                      <span>Pendentes</span>
                      @if (sortColumn() === 'pendentes') {
                        <span class="text-xs text-blue-900 font-black">
                          {{ sortDirection() === 'asc' ? '▲' : '▼' }}
                        </span>
                      }
                    </div>
                  </th>

                  <th class="py-3 px-3 text-center cursor-pointer hover:bg-slate-200/60 transition-colors min-w-[120px]" (click)="toggleSort('percentHomologado')">
                    <div class="flex items-center justify-center gap-1">
                      <span>% Conformidade</span>
                      @if (sortColumn() === 'percentHomologado') {
                        <span class="text-xs text-blue-900 font-black">
                          {{ sortDirection() === 'asc' ? '▲' : '▼' }}
                        </span>
                      }
                    </div>
                  </th>

                  <th class="py-3 px-3 text-center">Status Regional</th>

                  <th class="py-3 px-3 text-center w-28">Ação DIPE</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (sc of filteredSchools(); track sc.schoolId) {
                  <tr class="hover:bg-emerald-50/40 transition-colors">
                    <!-- Code -->
                    <td class="py-3 px-3 text-center font-mono text-slate-500 text-[11px]">
                      {{ sc.code }}
                    </td>

                    <!-- School Name -->
                    <td class="py-3 px-3 font-semibold text-slate-900">
                      <div>{{ sc.name }}</div>
                      <a [href]="'mailto:' + sc.email" class="text-[10px] text-emerald-600 hover:text-emerald-800 font-mono inline-flex items-center gap-1 hover:underline" [title]="'Enviar e-mail institucional para ' + sc.name">
                        <mat-icon class="text-xs">mail</mat-icon>
                        {{ sc.email }}
                      </a>
                    </td>

                    <!-- Municipality -->
                    <td class="py-3 px-3 text-slate-700 whitespace-nowrap">
                      <span class="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-800">
                        <mat-icon class="text-xs text-slate-400">place</mat-icon>
                        {{ sc.municipality }}
                      </span>
                    </td>

                    <!-- Director -->
                    <td class="py-3 px-3 text-slate-700 text-[11px]">
                      <div class="font-bold text-slate-900 truncate max-w-[190px]" [title]="sc.director">{{ sc.director }}</div>
                      <div class="text-[10px] text-slate-400 font-medium">Diretor(a) Titular</div>
                    </td>

                    <!-- Total Staff -->
                    <td class="py-3 px-3 text-center font-bold text-slate-800">
                      {{ sc.totalStaff }}
                    </td>

                    <!-- Homologados -->
                    <td class="py-3 px-3 text-center font-bold text-[#007a4d]">
                      {{ sc.homologados }}
                    </td>

                    <!-- Pendentes (Aguardando + Rascunho) -->
                    <td class="py-3 px-3 text-center font-semibold text-amber-700">
                      {{ sc.aguardandoHomologacao + sc.rascunho }}
                    </td>

                    <!-- Percent / Progress Bar -->
                    <td class="py-3 px-3 text-center">
                      <div class="flex items-center justify-center gap-2">
                        <div class="w-16 bg-slate-200 rounded-full h-2 overflow-hidden shrink-0">
                          <div
                            class="h-2 rounded-full transition-all"
                            [class]="sc.percentHomologado === 100 
                              ? 'bg-[#007a4d]' 
                              : sc.percentHomologado > 0 
                                ? 'bg-amber-500' 
                                : 'bg-slate-300'"
                            [style.width.%]="sc.percentHomologado"
                          ></div>
                        </div>
                        <span class="font-mono font-bold text-[11px] w-8 text-right"
                              [class]="sc.percentHomologado === 100 ? 'text-[#007a4d]' : 'text-slate-700'">
                          {{ sc.percentHomologado }}%
                        </span>
                      </div>
                    </td>

                    <!-- Status Geral Badge -->
                    <td class="py-3 px-3 text-center whitespace-nowrap">
                      @switch (sc.statusGeral) {
                        @case ('100% Homologado') {
                          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#007a4d] border border-emerald-200">
                            <mat-icon class="text-xs">verified</mat-icon>
                            100% Homologado
                          </span>
                        }
                        @case ('Pendente de Homologação') {
                          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <mat-icon class="text-xs">pending</mat-icon>
                            Pendente Homolog.
                          </span>
                        }
                        @case ('Em Elaboração') {
                          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <mat-icon class="text-xs">edit</mat-icon>
                            Em Elaboração
                          </span>
                        }
                        @default {
                          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                            Sem Lançamentos
                          </span>
                        }
                      }
                    </td>

                    <!-- Action Button: Inspecionar Escola -->
                    <td class="py-3 px-3 text-center">
                      <button
                        type="button"
                        (click)="inspectSchool(sc.schoolId)"
                        title="Inspecionar escala desta unidade escolar"
                        class="px-2.5 py-1 rounded-lg bg-[#007a4d] hover:bg-[#00633e] text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-2xs transition-all cursor-pointer active:scale-95"
                      >
                        <mat-icon class="text-xs">visibility</mat-icon>
                        <span>Inspecionar</span>
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="10" class="py-8 text-center text-slate-400 text-xs">
                      Nenhuma escola encontrada com os filtros selecionados.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Footer with Legal Reference & Timestamp -->
          <div class="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
            <div>
              <strong>Supervisão Regional:</strong> DIPE / SRE Carangola · Legislação: Lei Estadual nº 869/1952 e Mem.-Circ. nº 20/2023/SEE/ALNP
            </div>
            <div class="font-mono text-slate-400">
              Atualizado em: {{ currentTimestamp() }}
            </div>
          </div>
        </div>
        }

        <!-- SUB-ABA: EXPORTAÇÃO SISAP -->
        @if (regionalSubTab() === 'sisap') {
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:border-none print:shadow-none">
            <!-- Cabeçalho Exclusivo para Impressão da Relação Mensal de Pagamento -->
            <div class="hidden print:block p-4 border-b-2 border-slate-900 text-center space-y-1">
              <div class="text-xs font-bold uppercase tracking-wider">
                Governo do Estado de Minas Gerais · Secretaria de Estado de Educação
              </div>
              <div class="text-sm font-black uppercase">
                Superintendência Regional de Ensino de Carangola — Diretoria de Pessoal (DIPE)
              </div>
              <div class="text-xs font-bold uppercase pt-1">
                Relação Mensal de Férias para Lançamento SISAP / Pagamento — Exercício {{ vacationService.selectedExerciseYear() }}
              </div>
            </div>

            <!-- Barra de Controles e Ações em Lote (Oculta na Impressão) -->
            <div class="print:hidden p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <mat-icon class="text-[#007a4d]">table_view</mat-icon>
                    <span>Painel de Exportação SISAP (Conferência e Pagamento)</span>
                  </h2>
                  <p class="text-xs text-slate-500 mt-0.5">
                    Layout padronizado com 10 colunas para lançamento direto no SISAP (Quadro Administrativo · 25 dias úteis regulamentares).
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="exportSisapCsv()"
                    [disabled]="filteredSisapRows().length === 0"
                    class="px-3.5 py-2 bg-[#007a4d] hover:bg-[#00633e] disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  >
                    <mat-icon class="text-sm">download</mat-icon>
                    <span>Exportar Lote SISAP (CSV / XLSX)</span>
                  </button>

                  <button
                    type="button"
                    (click)="printMonthlyPaymentReport()"
                    [disabled]="filteredSisapRows().length === 0"
                    class="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  >
                    <mat-icon class="text-sm">print</mat-icon>
                    <span>Imprimir Relação Mensal para Pagamento</span>
                  </button>
                </div>
              </div>

              <!-- Filtros SISAP: Município, Escola, Mês de Fruição e Tipo -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label for="sisapMunFilter" class="block font-semibold text-slate-700 mb-1">Município</label>
                  <select
                    id="sisapMunFilter"
                    [value]="sisapMunicipality()"
                    (change)="onSisapMunicipalityChange($event)"
                    class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                  >
                    <option value="TODOS">Todos os Municípios</option>
                    @for (mun of municipalities; track mun) {
                      <option [value]="mun">{{ mun }}</option>
                    }
                  </select>
                </div>

                <div>
                  <label for="sisapSchoolFilter" class="block font-semibold text-slate-700 mb-1">Unidade Escolar</label>
                  <select
                    id="sisapSchoolFilter"
                    [value]="sisapSchoolId()"
                    (change)="onSisapSchoolChange($event)"
                    class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                  >
                    <option value="TODOS">Todas as Escolas</option>
                    @for (sc of sisapSchoolOptions(); track sc.id) {
                      <option [value]="sc.id">{{ sc.name }} (Cód. {{ sc.code }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label for="sisapMonthFilter" class="block font-semibold text-slate-700 mb-1">Mês de Fruição</label>
                  <select
                    id="sisapMonthFilter"
                    [value]="sisapMonth()"
                    (change)="onSisapMonthChange($event)"
                    class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                  >
                    <option value="TODOS">Todos os Meses</option>
                    <option value="01">01 - Janeiro</option>
                    <option value="02">02 - Fevereiro</option>
                    <option value="03">03 - Março</option>
                    <option value="04">04 - Abril</option>
                    <option value="05">05 - Maio</option>
                    <option value="06">06 - Junho</option>
                    <option value="07">07 - Julho</option>
                    <option value="08">08 - Agosto</option>
                    <option value="09">09 - Setembro</option>
                    <option value="10">10 - Outubro</option>
                    <option value="11">11 - Novembro</option>
                    <option value="12">12 - Dezembro</option>
                  </select>
                </div>

                <div>
                  <label for="sisapTypeFilter" class="block font-semibold text-slate-700 mb-1">Tipo de Lançamento</label>
                  <select
                    id="sisapTypeFilter"
                    [value]="sisapType()"
                    (change)="onSisapTypeChange($event)"
                    class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#007a4d]"
                  >
                    <option value="TODOS">Todos os Tipos</option>
                    <option value="Regular">Regular</option>
                    <option value="Alteração">Alteração</option>
                    <option value="Inclusão Extemporânea">Inclusão Extemporânea</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Tabela Padronizada SISAP (10 Colunas + Ação Copiar) -->
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] text-slate-700 border-collapse tabular-nums">
                <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px]">
                  <tr>
                    <th class="py-2.5 px-2.5">Código SEE</th>
                    <th class="py-2.5 px-2.5">Nome da Escola</th>
                    <th class="py-2.5 px-2.5">MASP</th>
                    <th class="py-2.5 px-2.5">Nome do Servidor</th>
                    <th class="py-2.5 px-2.5">Cargo</th>
                    <th class="py-2.5 px-2.5">Tipo</th>
                    <th class="py-2.5 px-2.5">1º Período</th>
                    <th class="py-2.5 px-2.5">2º Período</th>
                    <th class="py-2.5 px-2.5">Data de Retorno</th>
                    <th class="py-2.5 px-2.5 text-center">Exercício</th>
                    <th class="py-2.5 px-2.5 text-right print:hidden">Ação</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (row of filteredSisapRows(); track row.id) {
                    <tr class="hover:bg-emerald-50/40 transition-colors">
                      <td class="py-2.5 px-2.5 font-mono font-semibold text-slate-600">{{ row.schoolCode }}</td>
                      <td class="py-2.5 px-2.5 font-medium text-slate-900">{{ row.schoolName }}</td>
                      <td class="py-2.5 px-2.5 font-mono text-slate-800">{{ row.masp }}</td>
                      <td class="py-2.5 px-2.5 font-bold text-slate-900 uppercase">{{ row.staffName }}</td>
                      <td class="py-2.5 px-2.5 font-mono text-slate-700">{{ row.role }}</td>
                      <td class="py-2.5 px-2.5">
                        <span
                          [class]="row.typeLabel === 'Regular'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : row.typeLabel === 'Alteração'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-purple-50 text-purple-800 border-purple-200'"
                          class="px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap"
                        >
                          {{ row.typeLabel }}
                        </span>
                      </td>
                      <td class="py-2.5 px-2.5 font-mono text-[10px] whitespace-nowrap">{{ row.period1Text }}</td>
                      <td class="py-2.5 px-2.5 font-mono text-[10px] whitespace-nowrap">{{ row.period2Text }}</td>
                      <td class="py-2.5 px-2.5 font-mono font-bold text-[#007a4d]">{{ row.returnDate }}</td>
                      <td class="py-2.5 px-2.5 text-center font-bold">{{ row.exerciseYear }}</td>
                      <td class="py-2.5 px-2.5 text-right print:hidden">
                        <button
                          type="button"
                          (click)="copySisapRow(row)"
                          class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Copiar Linha Formatada para o SISAP"
                        >
                          <mat-icon class="text-xs">content_copy</mat-icon>
                          <span>Copiar Linha Formatada</span>
                        </button>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="11" class="py-10 text-center text-slate-400 text-xs">
                        Nenhum registro encontrado para os filtros SISAP selecionados no exercício {{ vacationService.selectedExerciseYear() }}.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      }

      <!-- ================================================================= -->
      <!-- MODO 2: VISÃO LOCAL DA UNIDADE ESCOLAR                            -->
      <!-- ================================================================= -->
      @if (activeViewMode() === 'school') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <!-- Official SGEF Card from screenshot -->
          <div class="lg:col-span-5 flex justify-center lg:justify-start">
            <app-sgef-card (access)="navigateTab.emit('schedules')" />
          </div>

          <!-- Executive Dashboard & Institutional Summary -->
          <div class="lg:col-span-7 flex flex-col justify-between space-y-4">
            <!-- Welcome & School Status Card -->
            <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex-1 flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between gap-2 mb-2">
                  <span class="text-xs font-bold text-[#007a4d] uppercase tracking-wider bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                    Unidade Escolar Selecionada
                  </span>
                  <span class="text-xs text-slate-400 font-mono">Exercício {{ vacationService.selectedExerciseYear() }}</span>
                </div>

                <h2 class="text-lg font-bold text-slate-900 leading-tight">
                  {{ vacationService.currentSchool().name }}
                </h2>
                <p class="text-xs text-slate-500 mt-1">
                  {{ vacationService.currentSchool().sre }} • Município: {{ vacationService.currentSchool().municipality }} - MG (Cód. {{ vacationService.currentSchool().code }})
                </p>
                <div class="text-xs text-slate-600 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <strong>Direção Titular:</strong> {{ vacationService.currentSchool().director }}
                </div>
              </div>

              <!-- Quick Action Buttons -->
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-4 mt-3 border-t border-slate-100">
                <button
                  type="button"
                  (click)="newSchedule.emit()"
                  class="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-[#007a4d] hover:bg-[#00633e] text-white text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                >
                  <mat-icon class="text-base">add_circle</mat-icon>
                  <span>Lançar Férias</span>
                </button>

                <button
                  type="button"
                  (click)="navigateTab.emit('report')"
                  class="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all cursor-pointer"
                >
                  <mat-icon class="text-base text-[#007a4d]">print</mat-icon>
                  <span>Emitir PDF Oficial</span>
                </button>

                <button
                  type="button"
                  (click)="navigateTab.emit('calendar_sync')"
                  class="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#007a4d] text-xs font-bold border border-emerald-200 transition-all cursor-pointer"
                >
                  <mat-icon class="text-base">sync</mat-icon>
                  <span>Google Calendar</span>
                </button>
              </div>
            </div>

            <!-- Quick Metrics Bar (Floating Cards) -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200">
                <div class="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                  <span>Servidores</span>
                  <mat-icon class="text-sm text-blue-600">badge</mat-icon>
                </div>
                <div class="text-2xl font-black text-slate-900 mt-2">
                  {{ vacationService.dashboardStats().totalStaff }}
                </div>
                <div class="text-[10px] text-emerald-600 mt-1">
                  {{ vacationService.dashboardStats().scheduledStaff }} com escala ativa
                </div>
              </div>

              <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200">
                <div class="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                  <span>Em Férias Hoje</span>
                  <mat-icon class="text-sm text-blue-800">flight_takeoff</mat-icon>
                </div>
                <div class="text-2xl font-black text-blue-900 mt-2">
                  {{ vacationService.dashboardStats().inVacationToday }}
                </div>
                <div class="text-[10px] text-slate-400 mt-1">Servidores afastados</div>
              </div>

              <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200">
                <div class="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                  <span>Próximos 30 Dias</span>
                  <mat-icon class="text-sm text-emerald-600">event_available</mat-icon>
                </div>
                <div class="text-2xl font-black text-emerald-600 mt-2">
                  {{ vacationService.dashboardStats().next30Days }}
                </div>
                <div class="text-[10px] text-slate-400 mt-1">Início programado</div>
              </div>

              <div class="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200">
                <div class="flex items-center justify-between text-amber-700 text-[11px] font-semibold">
                  <span>Aguardando</span>
                  <mat-icon class="text-sm text-amber-500">pending_actions</mat-icon>
                </div>
                <div class="text-2xl font-black text-amber-600 mt-2">
                  {{ vacationService.dashboardStats().pendingApproval }}
                </div>
                <div class="text-[10px] text-amber-700 mt-1">Requer homologação</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Overlap Conflicts Notice (if any) -->
        @if (vacationService.detectedConflicts().length > 0) {
          <div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 space-y-2">
            <div class="flex items-center justify-between">
              <span class="font-bold flex items-center gap-1.5 text-amber-900">
                <mat-icon class="text-amber-600">warning</mat-icon>
                <span>Alerta de Conflito de Escala ({{ vacationService.detectedConflicts().length }})</span>
              </span>
              <button
                type="button"
                (click)="navigateTab.emit('schedules')"
                class="text-amber-800 hover:text-amber-950 underline font-semibold cursor-pointer"
              >
                Revisar na Tabela
              </button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
              @for (c of vacationService.detectedConflicts(); track c.id) {
                <div class="bg-white/80 p-2.5 rounded-xl border border-amber-200 text-[11px] leading-relaxed">
                  {{ c.description }}
                </div>
              }
            </div>
          </div>
        }

        <!-- Upcoming Departures & Fast Calendar Sync -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 class="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <mat-icon class="text-[#007a4d]">flight_takeoff</mat-icon>
                  <span>Próximos Afastamentos Programados</span>
                </h3>
                <p class="text-xs text-slate-500">Servidores com início de férias previsto para as próximas semanas.</p>
              </div>
              <button
                type="button"
                (click)="navigateTab.emit('timeline')"
                class="text-xs font-semibold text-[#007a4d] hover:underline cursor-pointer"
              >
                Ver Cronograma Anual →
              </button>
            </div>

            <div class="space-y-2.5">
              @for (item of upcomingVacations(); track item.key) {
                <div class="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors">
                  <div class="space-y-0.5">
                    <div class="font-bold text-slate-900 flex items-center gap-2">
                      <span>{{ item.staff.name }}</span>
                      <span class="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.2 rounded-full">
                        {{ item.period.days }} dias
                      </span>
                    </div>
                    <div class="text-[11px] text-slate-600">
                      {{ item.staff.role }} • {{ item.staff.department }}
                    </div>
                    <div class="text-[11px] text-[#007a4d] font-semibold">
                      Início: {{ formatDisplayDate(item.period.startDate) }} | Retorno: {{ formatDisplayDate(item.period.returnDate) }}
                    </div>
                  </div>

                  <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      (click)="openInGoogleCalendar(item)"
                      class="px-3 py-1.5 bg-[#007a4d] hover:bg-[#00633e] text-white font-semibold rounded-lg text-xs flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                      title="Adicionar ao Google Calendar com 1 clique"
                    >
                      <mat-icon class="text-xs">calendar_today</mat-icon>
                      <span>Google Calendar</span>
                    </button>
                  </div>
                </div>
              } @empty {
                <div class="p-6 text-center text-slate-400 text-xs">
                  Nenhum afastamento programado nos próximos dias.
                </div>
              }
            </div>
          </div>

          <!-- Google Calendar Sync Card -->
          <div class="lg:col-span-5 bg-gradient-to-br from-emerald-50 to-slate-50 p-5 rounded-2xl border border-emerald-100 shadow-sm flex flex-col justify-between space-y-4">
            <div class="space-y-3">
              <div class="flex items-center gap-2 text-[#007a4d]">
                <mat-icon class="text-2xl">event_available</mat-icon>
                <h3 class="font-bold text-sm text-slate-900">Sincronização com Google Calendar</h3>
              </div>
              <p class="text-xs text-slate-600 leading-relaxed">
                O SGEF possui integração direta com o Google Calendar. Cada período lançado inclui lembretes automáticos para não sobrecarregar os setores escolares:
              </p>

              <div class="space-y-2 text-xs">
                <div class="flex items-start gap-2 bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <mat-icon class="text-[#007a4d] text-base shrink-0 mt-0.5">check_circle</mat-icon>
                  <div>
                    <strong class="text-slate-800">1-Clique para Agenda do Google:</strong>
                    <p class="text-[11px] text-slate-500">Abre o evento já preenchido com MASP, escola, período e datas calculadas.</p>
                  </div>
                </div>

                <div class="flex items-start gap-2 bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <mat-icon class="text-[#007a4d] text-base shrink-0 mt-0.5">notifications_active</mat-icon>
                  <div>
                    <strong class="text-slate-800">Lembretes Automáticos:</strong>
                    <p class="text-[11px] text-slate-500">Alertas 15 dias antes, 7 dias antes e no dia do início das férias.</p>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              (click)="navigateTab.emit('calendar_sync')"
              class="w-full py-2.5 bg-white hover:bg-emerald-50 text-[#007a4d] border border-[#007a4d] font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Ver Central Google Calendar</span>
              <mat-icon class="text-sm">arrow_forward</mat-icon>
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardOverview implements OnInit {
  readonly vacationService = inject(VacationService);
  readonly authService = inject(AuthService);
  private readonly calendarService = inject(GoogleCalendar);

  readonly navigateTab = output<string>();
  readonly newSchedule = output<void>();

  readonly municipalities = MUNICIPALITIES_SRE_CARANGOLA;

  // View Mode: 'regional' (DIPE) or 'school' (Local)
  readonly activeViewMode = signal<'regional' | 'school'>('regional');
  readonly regionalSubTab = signal<'monitoring' | 'sisap'>('monitoring');

  // Filter & Search Signals
  readonly searchQuery = signal<string>('');
  readonly selectedMunicipality = signal<string>('TODOS');
  readonly selectedConformity = signal<ConformityFilter>('TODOS');

  // SISAP Export Filters
  readonly sisapMunicipality = signal<string>('TODOS');
  readonly sisapSchoolId = signal<string>('TODOS');
  readonly sisapMonth = signal<string>('TODOS');
  readonly sisapType = signal<'TODOS' | 'Regular' | 'Alteração' | 'Inclusão Extemporânea'>('TODOS');

  // Sorting Signals
  readonly sortColumn = signal<SortColumn>('name');
  readonly sortDirection = signal<SortDirection>('asc');

  // Server state / Metrics
  readonly serverSchoolsMatrix = signal<SchoolRowMetric[]>([]);
  readonly serverLoadError = signal<string | null>(null);
  readonly currentTimestamp = signal<string>(new Date().toLocaleTimeString('pt-BR'));

  ngOnInit(): void {
    // Isolamento estrito: ESCOLA_DIRECAO nunca acessa visão regional
    if (!this.authService.isDipeAdmin()) {
      this.activeViewMode.set('school');
    } else {
      void this.loadServerOverview();
    }
  }

  setViewMode(mode: 'regional' | 'school'): void {
    if (mode === 'regional' && !this.authService.isDipeAdmin()) {
      this.activeViewMode.set('school');
      return;
    }
    this.activeViewMode.set(mode);
  }

  async loadServerOverview(): Promise<void> {
    if (!this.authService.isDipeAdmin()) return;
    this.serverLoadError.set(null);
    try {
      const year = this.vacationService.selectedExerciseYear();
      const res = await fetch(`/api/dipe/dashboard/overview?year=${year}`, {
        headers: AuthService.getAuthHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        this.serverSchoolsMatrix.set([]);
        this.serverLoadError.set(
          err?.message || 'Não foi possível carregar o painel regional da DIPE no servidor.'
        );
        return;
      }
      const data = await res.json();
      if (data && Array.isArray(data.schoolsMatrix)) {
        this.serverSchoolsMatrix.set(data.schoolsMatrix);
        this.currentTimestamp.set(new Date().toLocaleTimeString('pt-BR'));
      } else {
        this.serverSchoolsMatrix.set([]);
        this.serverLoadError.set('Resposta inválida ao consultar os indicadores regionais da DIPE.');
      }
    } catch {
      this.serverSchoolsMatrix.set([]);
      this.serverLoadError.set('Falha de conexão ao sincronizar o painel regional da DIPE.');
    }
  }

  // Métricas agregadas de todas as escolas (exclusivamente dados reais do servidor)
  readonly allSchoolsMetric = computed<SchoolRowMetric[]>(() => {
    return this.serverSchoolsMatrix();
  });

  // Resumo macro dos cards regionais
  readonly regionalSummary = computed(() => {
    const list = this.allSchoolsMetric();
    let totalStaff = 0;
    let totalHomologados = 0;
    let totalAguardando = 0;
    let totalRascunho = 0;
    let fullyHomologatedCount = 0;

    for (const sc of list) {
      totalStaff += sc.totalStaff;
      totalHomologados += sc.homologados;
      totalAguardando += sc.aguardandoHomologacao;
      totalRascunho += sc.rascunho;
      if (sc.percentHomologado === 100) {
        fullyHomologatedCount++;
      }
    }

    const globalHomologationRate = totalStaff > 0 
      ? Math.round((totalHomologados / totalStaff) * 100) 
      : 0;

    return {
      totalSchools: list.length,
      totalStaff,
      totalHomologados,
      totalAguardando,
      totalRascunho,
      fullyHomologatedCount,
      globalHomologationRate,
    };
  });

  // Escolas filtradas e ordenadas para a tabela
  readonly filteredSchools = computed(() => {
    let list = this.allSchoolsMetric();
    const normalizeText = (v: string) =>
      v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const query = normalizeText(this.searchQuery().trim());
    const mun = this.selectedMunicipality();
    const conf = this.selectedConformity();
    const col = this.sortColumn();
    const dir = this.sortDirection();

    // Filtro por texto (Nome, Código ou Diretor, insensível a acentuação)
    if (query) {
      list = list.filter(
        (sc) =>
          normalizeText(sc.name).includes(query) ||
          sc.code.includes(query) ||
          normalizeText(sc.director).includes(query)
      );
    }

    // Filtro por Município
    if (mun !== 'TODOS') {
      list = list.filter((sc) => normalizeText(sc.municipality) === normalizeText(mun));
    }

    // Filtro por Status de Conformidade
    if (conf !== 'TODOS') {
      list = list.filter((sc) => sc.statusGeral === conf);
    }

    // Ordenação
    return [...list].sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';

      if (col === 'name') {
        valA = a.name.toLowerCase();
        valB = b.name.toLowerCase();
      } else if (col === 'municipality') {
        valA = a.municipality.toLowerCase();
        valB = b.municipality.toLowerCase();
      } else if (col === 'percentHomologado') {
        valA = a.percentHomologado;
        valB = b.percentHomologado;
      } else if (col === 'totalStaff') {
        valA = a.totalStaff;
        valB = b.totalStaff;
      } else if (col === 'pendentes') {
        valA = a.aguardandoHomologacao + a.rascunho;
        valB = b.aguardandoHomologacao + b.rascunho;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return dir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return dir === 'asc' ? (Number(valA) - Number(valB)) : (Number(valB) - Number(valA));
    });
  });

  toggleSort(col: SortColumn): void {
    if (this.sortColumn() === col) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(col);
      this.sortDirection.set('asc');
    }
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  onMunicipalityChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedMunicipality.set(select.value);
  }

  onConformityChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedConformity.set(select.value as ConformityFilter);
  }

  inspectSchool(schoolId: string): void {
    this.vacationService.setSchool(schoolId);
    this.vacationService.showToast(`Unidade selecionada para inspeção: ${this.vacationService.currentSchool().name}`, 'info');
    this.navigateTab.emit('carangola');
  }

  // Próximos afastamentos da escola atual
  readonly upcomingVacations = computed<UpcomingVacationItem[]>(() => {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();
    const list: UpcomingVacationItem[] = [];

    for (const sch of schedules) {
      const staff = staffMap.get(sch.staffId);
      if (!staff) continue;

      for (const p of sch.periods) {
        list.push({
          key: `${sch.id}-${p.id}`,
          schedule: sch,
          period: p,
          staff,
        });
      }
    }

    return list.sort((a, b) => a.period.startDate.localeCompare(b.period.startDate)).slice(0, 5);
  });

  openInGoogleCalendar(item: UpcomingVacationItem): void {
    const school = this.vacationService.currentSchool();
    const url = this.calendarService.getCalendarEventUrl(
      item.staff,
      item.period,
      school,
      item.schedule.status
    );
    if (typeof window !== 'undefined') {
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (popup) {
        this.vacationService.markPeriodSynced(item.schedule.id, item.period.id);
      }
    }
  }

  readonly sisapSchoolOptions = computed(() => {
    const mun = this.sisapMunicipality();
    const schools = this.vacationService.allSchools();
    if (mun === 'TODOS') return schools;
    return schools.filter((s) => s.municipality.toLowerCase() === mun.toLowerCase());
  });

  readonly allSisapRows = computed(() => {
    const year = this.vacationService.selectedExerciseYear();
    const schedules = this.vacationService.schedules().filter((s) => s.exerciseYear === year && s.status !== 'Cancelado');
    const staffMap = this.vacationService.staffMap();
    const schoolsById = new Map(this.vacationService.allSchools().map((sc) => [sc.id, sc]));

    return schedules.map((sch) => {
      const staff = staffMap.get(sch.staffId);
      const school = schoolsById.get(sch.schoolId);
      const p1 = sch.periods[0];
      const p2 = sch.periods[1];
      const lastPeriod = p2 || p1;

      const typeLabel: 'Regular' | 'Alteração' | 'Inclusão Extemporânea' =
        sch.isExtemporaneous || sch.status === 'Aguardando Homologação Ad-Hoc'
          ? 'Inclusão Extemporânea'
          : sch.status === 'Retificado' || (sch.previousPeriodsSnapshot && sch.previousPeriodsSnapshot.length > 0)
            ? 'Alteração'
            : 'Regular';

      const period1Text = p1
        ? `${formatDateBr(p1.startDate)} - ${formatDateBr(p1.endDate)} (${p1.days}d úteis)`
        : '—';
      const period2Text = p2
        ? `${formatDateBr(p2.startDate)} - ${formatDateBr(p2.endDate)} (${p2.days}d úteis)`
        : '—';

      return {
        id: sch.id,
        schoolId: sch.schoolId,
        municipality: school?.municipality || '',
        schoolCode: school?.code || '—',
        schoolName: school?.name || 'Unidade Escolar',
        masp: staff?.masp || '—',
        staffName: staff?.name || 'Servidor',
        role: staff?.cargoFormal || staff?.role || 'ATB',
        typeLabel,
        period1Text,
        period2Text,
        returnDate: lastPeriod ? formatDateBr(lastPeriod.returnDate) : '—',
        exerciseYear: sch.exerciseYear,
        months: sch.periods.map((p) => p.startDate?.split('-')[1] || '').filter(Boolean),
      };
    });
  });

  readonly filteredSisapRows = computed(() => {
    let rows = this.allSisapRows();
    const mun = this.sisapMunicipality();
    const scId = this.sisapSchoolId();
    const month = this.sisapMonth();
    const type = this.sisapType();

    if (mun !== 'TODOS') {
      rows = rows.filter((r) => r.municipality.toLowerCase() === mun.toLowerCase());
    }
    if (scId !== 'TODOS') {
      rows = rows.filter((r) => r.schoolId === scId);
    }
    if (month !== 'TODOS') {
      rows = rows.filter((r) => r.months.includes(month));
    }
    if (type !== 'TODOS') {
      rows = rows.filter((r) => r.typeLabel === type);
    }
    return rows;
  });

  onSisapMunicipalityChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.sisapMunicipality.set(val);
    this.sisapSchoolId.set('TODOS');
  }

  onSisapSchoolChange(event: Event): void {
    this.sisapSchoolId.set((event.target as HTMLSelectElement).value);
  }

  onSisapMonthChange(event: Event): void {
    this.sisapMonth.set((event.target as HTMLSelectElement).value);
  }

  onSisapTypeChange(event: Event): void {
    this.sisapType.set((event.target as HTMLSelectElement).value as 'TODOS' | 'Regular' | 'Alteração' | 'Inclusão Extemporânea');
  }

  copySisapRow(row: {
    schoolCode: string;
    schoolName: string;
    masp: string;
    staffName: string;
    role: string;
    typeLabel: string;
    period1Text: string;
    period2Text: string;
    returnDate: string;
    exerciseYear: number;
  }): void {
    const cleanCell = (val: string | number) => String(val).replace(/[\r\n\t]+/g, ' ').trim();
    const line = [
      row.schoolCode,
      row.schoolName,
      row.masp,
      row.staffName,
      row.role,
      row.typeLabel,
      row.period1Text,
      row.period2Text,
      row.returnDate,
      row.exerciseYear,
    ]
      .map(cleanCell)
      .join('\t');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(line).then(
        () => this.vacationService.showToast(`Linha SISAP de ${row.staffName} copiada!`, 'success'),
        () => this.vacationService.showToast('Não foi possível copiar para a área de transferência.', 'error')
      );
    }
  }

  exportSisapCsv(): void {
    const rows = this.filteredSisapRows();
    if (rows.length === 0) return;

    const headers = [
      'Código SEE',
      'Nome da Escola',
      'MASP',
      'Nome do Servidor',
      'Cargo',
      'Tipo',
      '1º Período (Início - Fim / Dias Úteis)',
      '2º Período (Início - Fim / Dias Úteis)',
      'Data de Retorno',
      'Exercício',
    ];

    const escapeCsv = (val: string | number) => {
      const str = String(val);
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvLines = [
      headers.map(escapeCsv).join(';'),
      ...rows.map((r) =>
        [
          r.schoolCode,
          r.schoolName,
          r.masp,
          r.staffName,
          r.role,
          r.typeLabel,
          r.period1Text,
          r.period2Text,
          r.returnDate,
          r.exerciseYear,
        ]
          .map(escapeCsv)
          .join(';')
      ),
    ];

    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lote_sisap_sre_carangola_${this.vacationService.selectedExerciseYear()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.vacationService.showToast(`Lote SISAP exportado com ${rows.length} registro(s)!`, 'success');
  }

  printMonthlyPaymentReport(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  formatDisplayDate(dateStr: string | null | undefined): string {
    return formatDateBr(dateStr);
  }
}

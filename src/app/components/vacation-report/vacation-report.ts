import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VacationService } from '../../services/vacation';
import { AuthService } from '../../services/auth';
import { formatDateBr } from '../../utils/date-utils';

@Component({
  selector: 'app-vacation-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-4">
      <!-- Toolbar (Hidden on print) -->
      <div class="print:hidden bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-800 flex items-center gap-2">
            <mat-icon class="text-[#007a4d]">verified</mat-icon>
            <span>Homologação e Emissão Oficial de Escala de Férias (SEE/MG)</span>
          </h3>
          <p class="text-xs text-slate-500">
            Documento timbrado oficial A4 com carimbo eletrônico de auditoria SHA-256 e assinatura digital do Diretor Escolar.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <!-- Botão de Fechamento / Homologação Escolar pelo Diretor -->
          @if (!isEntirelyHomologated()) {
            <button
              type="button"
              (click)="onHomologateSchool()"
              [disabled]="isHomologating() || !canHomologate()"
              class="px-4 py-2 bg-[#007a4d] hover:bg-[#00633e] disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <mat-icon class="text-base">lock</mat-icon>
              <span>{{ isHomologating() ? 'Homologando Grade...' : 'Homologar Grade Escolar (Assinatura Digital)' }}</span>
            </button>
          } @else {
            <span class="inline-flex items-center gap-1.5 bg-emerald-50 text-[#007a4d] border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold">
              <mat-icon class="text-sm">verified</mat-icon>
              <span>Grade Homologada Digitalmente</span>
            </span>
          }

          <button
            type="button"
            (click)="printReport()"
            class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <mat-icon class="text-base">print</mat-icon>
            <span>Imprimir Folha A4 / PDF</span>
          </button>
        </div>
      </div>

      <!-- Printable Sheet Body (Folha Padrão A4 Timbrada Oficial da SEE/MG) -->
      <div class="bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-sm text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-none">
        <!-- Official Institutional Header Timbrado com Brasão Oficial de Minas Gerais -->
        <div class="border-2 border-slate-900 p-3 mb-1">
          <div class="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4">
            <!-- Brasão de Minas Gerais em SVG e Textos Oficiais -->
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
                  <span>CÓDIGO SEE: <strong>{{ vacationService.currentSchool().code }}</strong></span>
                </div>
              </div>
            </div>

            <!-- Caixa de Carimbo da Unidade Escolar (Canto superior direito) -->
            <div class="w-48 h-20 border border-slate-700 flex flex-col items-center justify-center text-center p-2 text-slate-600 font-mono text-[9px] tracking-wider uppercase shrink-0">
              <span>CARIMBO DA UNIDADE ESCOLAR</span>
              <span class="text-[8px] text-slate-400 mt-0.5">SRE Carangola • Circunscrição</span>
            </div>
          </div>
        </div>

        <!-- Faixas Centrais do Documento Oficial -->
        <div class="border-x-2 border-b-2 border-slate-900 bg-slate-100 text-center py-1.5 px-2">
          <div class="text-xs font-black uppercase text-slate-950 tracking-wide">
            ESCALA ANUAL DE FÉRIAS REGULAMENTARES — QUADRO ADMINISTRATIVO — EXERCÍCIO {{ vacationService.selectedExerciseYear() }}
          </div>
        </div>

        <div class="border-x-2 border-b-2 border-slate-900 bg-white text-center py-1 px-2">
          <div class="text-[9px] font-bold uppercase text-slate-800 tracking-wider">
            AS FÉRIAS AGENDADAS NÃO PODERÃO SOFRER ALTERAÇÃO SEM AUTORIZAÇÃO DA CHEFIA IMEDIATA E A BEM DO SERVIÇO PÚBLICO (MEMORANDO-CIRCULAR Nº 20/2023/SEE/ALNP)
          </div>
        </div>

        <!-- Grade Oficial Timbrada com Períodos Calculados -->
        <div class="border-x-2 border-b-2 border-slate-900 overflow-x-auto">
          <table class="w-full text-center border-collapse text-[10px]">
            <thead>
              <tr class="bg-slate-100 text-slate-950 font-bold border-b border-slate-900 uppercase">
                <th rowspan="2" class="border border-slate-900 p-1.5 w-8 text-center">Nº</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">MASP</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 text-left">NOME DO SERVIDOR</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-8">ADM</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-18">CARGO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">DATA ADMISSÃO</th>
                <th colspan="3" class="border border-slate-900 p-1">1º PERÍODO</th>
                <th colspan="3" class="border border-slate-900 p-1">2º PERÍODO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-10">DIAS</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">DATA RETORNO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-20">SITUAÇÃO</th>
                <th rowspan="2" class="border border-slate-900 p-1.5 w-24">ASSINATURA</th>
              </tr>
              <tr class="bg-slate-100 text-slate-900 font-bold border-b border-slate-900 text-[9px] uppercase">
                <th class="border border-slate-900 p-1 w-16">INÍCIO</th>
                <th class="border border-slate-900 p-1 w-16">TÉRMINO</th>
                <th class="border border-slate-900 p-1 w-8">DIAS</th>
                <th class="border border-slate-900 p-1 w-16">INÍCIO</th>
                <th class="border border-slate-900 p-1 w-16">TÉRMINO</th>
                <th class="border border-slate-900 p-1 w-8">DIAS</th>
              </tr>
            </thead>
            <tbody>
              @for (row of tableData(); track row.schedule.id; let idx = $index) {
                <tr class="border-b border-slate-400 hover:bg-slate-50/50">
                  <td class="border border-slate-900 p-1.5 text-center font-bold text-slate-500">
                    {{ idx + 1 }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-mono text-slate-900">
                    {{ row.staff.masp }}
                  </td>
                  <td class="border border-slate-900 p-1.5 text-left font-bold text-slate-950 uppercase">
                    {{ row.staff.name }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-bold">
                    {{ row.schedule.adm || row.staff.adm || '01' }}
                  </td>
                  <td class="border border-slate-900 p-1.5 font-mono font-semibold">
                    {{ row.staff.cargoFormal || row.staff.role }}
                  </td>
                  <!-- Data de Admissão (Padrão DD/MM/AAAA) -->
                  <td class="border border-slate-900 p-1 font-mono font-semibold text-slate-800">
                    {{ formatDisplayDate(row.staff.admissionDate) }}
                  </td>
                  <!-- 1º Período -->
                  <td class="border border-slate-900 p-1 font-mono">
                    {{ row.schedule.periods[0] ? formatDisplayDate(row.schedule.periods[0].startDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-mono">
                    {{ row.schedule.periods[0] ? formatDisplayDate(row.schedule.periods[0].endDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-bold">
                    {{ row.schedule.periods[0] ? row.schedule.periods[0].days : '—' }}
                  </td>
                  <!-- 2º Período -->
                  <td class="border border-slate-900 p-1 font-mono">
                    {{ row.schedule.periods[1] ? formatDisplayDate(row.schedule.periods[1].startDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-mono">
                    {{ row.schedule.periods[1] ? formatDisplayDate(row.schedule.periods[1].endDate) : '—' }}
                  </td>
                  <td class="border border-slate-900 p-1 font-bold">
                    {{ row.schedule.periods[1] ? row.schedule.periods[1].days : '—' }}
                  </td>
                  <!-- Total -->
                  <td class="border border-slate-900 p-1.5 font-black text-slate-950">
                    {{ row.schedule.totalDays }}
                  </td>
                  <!-- Data de Retorno Subsequente ao Trabalho -->
                  <td class="border border-slate-900 p-1 font-mono font-bold text-[#007a4d]">
                    {{ formatDisplayDate(getEffectiveReturnDate(row.schedule)) }}
                  </td>
                  <!-- Situação / Status -->
                  <td class="border border-slate-900 p-1 text-[9px] font-bold">
                    @if (row.schedule.status === 'Homologado') {
                      <span class="text-emerald-700 uppercase">HOMOLOGADO</span>
                    } @else if (row.schedule.status === 'Aguardando Homologação') {
                      <span class="text-amber-700 uppercase">VALIDADO</span>
                    } @else {
                      <span class="text-slate-600 uppercase">{{ row.schedule.status }}</span>
                    }
                  </td>
                  <!-- Assinatura do Servidor -->
                  <td class="border border-slate-900 p-1.5 text-slate-300 italic">
                    <span class="inline-block border-b border-dotted border-slate-400 w-full h-4"></span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="15" class="py-10 text-center text-slate-400">
                    Nenhuma escala de férias registrada para esta escola no exercício {{ vacationService.selectedExerciseYear() }}.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Linha Inferior Destacada: Carimbo Eletrônico de Homologação e Assinatura Digital do Diretor -->
        @if (latestAuditRecord(); as audit) {
          <div class="mt-4 p-3 bg-emerald-50/90 border-2 border-[#007a4d] rounded-xl text-[10px] text-slate-800 space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-300 pb-1.5">
              <span class="font-black text-[#007a4d] flex items-center gap-1.5 uppercase text-xs">
                <mat-icon class="text-sm">verified</mat-icon>
                <span>CHANCELA DIGITAL DE HOMOLOGAÇÃO ESCOLAR — CERTIFICADO SEE/MG</span>
              </span>
              <span class="font-mono text-[9px] text-emerald-800">
                Data/Hora da Emissão: {{ formatDateTime(audit.approvedAt) }}
              </span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 font-mono text-[9px]">
              <div class="sm:col-span-8">
                <strong>Assinatura Digital Funcional:</strong> {{ audit.directorSignature || 'Assinatura Eletrônica Registrada' }}
              </div>
              <div class="sm:col-span-4 text-right">
                <strong>Hash SHA-256 de Auditoria:</strong>
                <span class="bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-[#007a4d] font-bold block truncate">
                  {{ audit.auditHash }}
                </span>
              </div>
            </div>
          </div>
        }
        <!-- Declaração Oficial de Conformidade do Quadro Administrativo -->
        <div class="mt-6 p-2.5 bg-slate-50 border border-slate-300 text-[10px] text-slate-800 leading-relaxed text-justify rounded">
          <strong>DECLARAÇÃO DE CONFORMIDADE REGULAMENTAR (SEE-MG):</strong> Declaro para os devidos fins de direito e controle funcional da Diretoria de Pessoal (DIPE / SRE Carangola) que todos os servidores constantes desta escala pertencem estrita e exclusivamente ao <strong>Quadro Administrativo</strong> (ATB, ASB, Secretário de Escola e funções técnicas das unidades escolares), tendo sido observadas com rigor a carência mínima de 11 meses de efetivo exercício, a contagem de 25 dias úteis sem sobreposição impeditiva do setor, e as vedações e parâmetros estabelecidos pelo <strong>Memorando-Circular nº 20/2023/SEE/ALNP</strong>, pela <strong>Orientação de Serviço SEPLAG/SCAP nº 10/2014</strong> e pelo <strong>Estatuto dos Funcionários Públicos Civis de Minas Gerais (Lei nº 869/1952)</strong>.
        </div>

        <!-- Seção de Assinaturas Formais Oficiais da Escola e da Inspeção Escolar -->
        <div class="mt-6 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center text-[11px] text-slate-800">
          <div class="border-t border-slate-700 pt-2">
            <div class="font-bold text-slate-900 uppercase">{{ vacationService.currentSchool().director }}</div>
            <div class="text-[10px] text-slate-600">Diretor(a) Escolar — Assinatura Digital</div>
            <div class="text-[9px] text-slate-500 font-medium">Titular da Unidade Escolar • Cód. {{ vacationService.currentSchool().code }}</div>
          </div>

          <div class="border-t border-slate-700 pt-2">
            <div class="font-bold text-slate-900 uppercase">Secretaria Escolar</div>
            <div class="text-[10px] text-slate-600">Conferência dos 25 Dias Úteis (SEE/MG)</div>
            <div class="text-[9px] text-slate-400">Responsável pelo Lançamento</div>
          </div>

          <div class="border-t border-slate-700 pt-2">
            <div class="font-bold text-slate-900 uppercase">SRE Carangola — DIPE</div>
            <div class="text-[10px] text-slate-600">Diretoria de Pessoal / Inspeção Escolar</div>
            <div class="text-[9px] text-slate-400 font-mono">Protocolo Eletrônico SGEF</div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class VacationReport {
  readonly vacationService = inject(VacationService);
  private readonly authService = inject(AuthService);

  readonly isHomologating = signal(false);

  readonly tableData = computed(() => {
    const schedules = this.vacationService.currentSchoolSchedules();
    const staffMap = this.vacationService.staffMap();

    return schedules.map((schedule) => ({
      schedule,
      staff: staffMap.get(schedule.staffId) || {
        id: schedule.staffId,
        masp: '—',
        name: 'Servidor Não Localizado',
        role: '—',
        cargoFormal: '—',
        roleCategory: 'Administrativo' as const,
        department: '—',
        schoolId: schedule.schoolId,
        admissionDate: '',
        contractType: 'Efetivo' as const,
        email: '',
      },
    }));
  });

  // Validação: só pode homologar se houver itens e se todos estiverem em 'Aguardando Homologação' ou 'Homologado'
  readonly canHomologate = computed(() => {
    const schs = this.vacationService.currentSchoolSchedules();
    if (schs.length === 0) return false;
    return schs.every((s) => s.status === 'Aguardando Homologação' || s.status === 'Homologado');
  });

  readonly isEntirelyHomologated = computed(() => {
    const schs = this.vacationService.currentSchoolSchedules();
    if (schs.length === 0) return false;
    return schs.every((s) => s.status === 'Homologado');
  });

  readonly latestAuditRecord = computed(() => {
    const schs = this.vacationService.currentSchoolSchedules();
    const homologated = schs.find((s) => s.auditHash);
    if (!homologated) return null;
    return {
      auditHash: homologated.auditHash || '—',
      directorSignature: homologated.directorSignature || '',
      approvedAt: homologated.approvedAt || new Date().toISOString(),
    };
  });

  async onHomologateSchool(): Promise<void> {
    const school = this.vacationService.currentSchool();
    const user = this.authService.currentUser();
    this.isHomologating.set(true);
    try {
      await this.vacationService.homologateEntireSchoolBatch(
        school.id,
        user?.name || school.director || 'Diretoria Escolar',
        user?.masp || ''
      );
    } finally {
      this.isHomologating.set(false);
    }
  }

  printReport(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  formatDisplayDate(dateStr: string | Date | null | undefined): string {
    return formatDateBr(dateStr);
  }

  getEffectiveReturnDate(schedule: { periods?: { returnDate?: string }[] }): string {
    if (!schedule.periods || schedule.periods.length === 0) return '—';
    const lastPeriod = schedule.periods[schedule.periods.length - 1];
    return lastPeriod?.returnDate || '';
  }

  formatDateTime(isoStr?: string): string {
    if (!isoStr) return '';
    const date = new Date(isoStr);
    if (isNaN(date.getTime())) return isoStr;
    const datePart = formatDateBr(date);
    const timePart = date.toLocaleTimeString('pt-BR');
    return `${datePart} às ${timePart}`;
  }
}

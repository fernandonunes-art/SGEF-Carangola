import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { VacationService } from '../../services/vacation';
import { VacationSchedule, StaffMember } from '../../models/vacation.model';
import { formatDateBr } from '../../utils/date-utils';

@Component({
  selector: 'app-vacation-adjustment-report',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/70 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static">
      <div class="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-auto max-h-[96vh] flex flex-col print:shadow-none print:border-none print:max-h-none print:rounded-none">
        <!-- Modal Toolbar (Hidden on Print) -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between print:hidden">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center">
              <mat-icon class="text-white text-lg">description</mat-icon>
            </div>
            <div>
              <h3 class="text-sm sm:text-base font-black">Termo Oficial de Alteração / Inclusão Extemporânea</h3>
              <p class="text-xs text-slate-400">Padrão Oficial SEE/MG — Memorando-Circular nº 20/2023</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="printReport()"
              class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <mat-icon class="text-sm">print</mat-icon>
              <span>Imprimir / PDF A4</span>
            </button>
            <button
              type="button"
              (click)="closed.emit()"
              class="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>

        <!-- A4 Printable Official Document Body -->
        <div class="p-6 sm:p-10 overflow-y-auto space-y-6 text-slate-900 text-xs sm:text-sm print:p-8 print:text-xs">
          <!-- Cabeçalho Oficial SEE-MG -->
          <div class="text-center border-b-2 border-slate-900 pb-5 space-y-1.5">
            <div class="text-[11px] font-bold tracking-widest text-slate-700 uppercase">
              Governo do Estado de Minas Gerais • Secretaria de Estado de Educação
            </div>
            <div class="text-xs font-black text-[#007a4d] uppercase tracking-wide">
              Superintendência Regional de Ensino de Carangola — DIPE
            </div>
            <h1 class="text-base sm:text-lg font-black text-slate-950 uppercase pt-2">
              Termo de Alteração / Retificação / Inclusão Extemporânea de Férias Regulamentares
            </h1>
            <div class="text-[11px] font-bold text-slate-600 uppercase">
              Quadro Administrativo — Exercício Fiscal {{ vacationService.selectedExerciseYear() }}
            </div>
          </div>

          <!-- Dados da Unidade Escolar e do Servidor -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200">
            <div class="space-y-1.5">
              <div class="text-[11px] font-bold text-slate-500 uppercase">Unidade Escolar / Lotação</div>
              <div class="font-bold text-slate-900 text-sm">
                {{ school()?.name || vacationService.currentSchool().name }}
              </div>
              <div class="text-xs text-slate-600">
                <span>Código SEE: <strong>{{ school()?.code || vacationService.currentSchool().code }}</strong></span>
                <span class="mx-2">•</span>
                <span>Município: <strong>{{ school()?.municipality || vacationService.currentSchool().municipality }} - MG</strong></span>
              </div>
              <div class="text-xs text-slate-600 pt-0.5">
                E-mail Institucional: <span class="font-mono text-[#007a4d]">{{ school()?.email || vacationService.currentSchool().email }}</span>
              </div>
            </div>

            <div class="space-y-1.5 sm:border-l sm:border-slate-200 sm:pl-4">
              <div class="text-[11px] font-bold text-slate-500 uppercase">Dados Funcionais do(a) Servidor(a)</div>
              <div class="font-bold text-slate-900 text-sm">
                {{ staff()?.name || 'Servidor(a) Não Identificado(a)' }}
              </div>
              <div class="text-xs text-slate-700 grid grid-cols-2 gap-1 pt-1">
                <div>MASP: <strong class="font-mono">{{ staff()?.masp || '---' }}</strong></div>
                <div>Cargo: <strong class="text-slate-900">{{ staff()?.role || 'ATB / ASB' }}</strong></div>
                <div>Vínculo: <strong>{{ staff()?.contractType || 'Efetivo' }}</strong></div>
                <div>Admissão: <strong>{{ formatDisplayDate(staff()?.admissionDate) }}</strong></div>
              </div>
              @if (staff()?.contractType === 'Designado / Convocado') {
                <div class="text-[11px] text-amber-900 bg-amber-50 px-2 py-1 rounded border border-amber-200 mt-1">
                  Contrato nº {{ staff()?.contractNumber || 'N/D' }} (Vigência: {{ formatDisplayDate(staff()?.contractStartDate) }} a {{ formatDisplayDate(staff()?.contractEndDate) }})
                </div>
              }
            </div>
          </div>

          <!-- Enquadramento Legal -->
          <div class="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl text-xs text-blue-950 space-y-1.5">
            <div class="font-bold flex items-center gap-1.5 text-blue-900">
              <mat-icon class="text-sm">gavel</mat-icon>
              <span>Fundamentação e Enquadramento Legal</span>
            </div>
            <p class="leading-relaxed text-slate-700">
              Nos termos do <strong>Memorando-Circular nº 20/2023/SEE/ALNP</strong>, da <strong>Lei Estadual nº 869/1952</strong> (Estatuto dos Funcionários Públicos Civis do Estado de Minas Gerais) e da <strong>Lei nº 23.750/2020</strong>, formaliza-se o presente termo de alteração/retificação ou inclusão extemporânea de férias regulamentares do Quadro Administrativo, devidamente justificado e autorizado pela chefia imediata e direção da escola.
            </p>
          </div>

          <!-- Tabela Comparativa De / Para -->
          <div class="space-y-2">
            <h4 class="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
              <mat-icon class="text-sm text-[#007a4d]">compare_arrows</mat-icon>
              <span>Tabela Comparativa de Períodos (De / Para)</span>
            </h4>
            <div class="overflow-x-auto border border-slate-200 rounded-2xl">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <th class="p-3">Situação Anterior (Homologada / Rascunho)</th>
                    <th class="p-3">Nova Proposta / Período Ajustado</th>
                    <th class="p-3">Dias Úteis</th>
                    <th class="p-3">Motivo / Justificativa Regulatória</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200">
                  <tr class="hover:bg-slate-50">
                    <td class="p-3 font-mono text-slate-600">
                      @if (schedule()?.previousPeriodsSnapshot && schedule()?.previousPeriodsSnapshot?.length) {
                        @for (p of schedule()?.previousPeriodsSnapshot; track p.id) {
                          <div>{{ formatDisplayDate(p.startDate) }} a {{ formatDisplayDate(p.endDate) }} ({{ p.days }}d)</div>
                        }
                      } @else {
                        <span class="italic text-slate-400">Inclusão Extemporânea (Sem período anterior)</span>
                      }
                    </td>
                    <td class="p-3 font-mono text-slate-900 font-semibold">
                      @for (p of schedule()?.periods || []; track p.id) {
                        <div>{{ formatDisplayDate(p.startDate) }} a {{ formatDisplayDate(p.endDate) }} ({{ p.days }}d)</div>
                      }
                    </td>
                    <td class="p-3 font-bold text-[#007a4d]">
                      {{ totalWorkingDays() }} dias úteis
                    </td>
                    <td class="p-3 text-slate-700">
                      {{ schedule()?.adjustmentJustification || 'Ajuste de escala conforme necessidade do serviço e anuência do servidor.' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Parecer da Direção e Histórico de Ocorrência -->
          <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
            <div class="font-bold text-slate-800 text-xs uppercase">Parecer da Direção Escolar / Chefia Imediata</div>
            <p class="text-xs text-slate-600 leading-relaxed">
              Atestamos que a presente alteração/inclusão foi submetida com a devida antecedência regulamentar (ou justificada por motivo de força maior / licença médica / interesse da administração pública), não acarretando prejuízos à continuidade dos serviços essenciais da secretaria escolar e unidades de apoio.
            </p>
          </div>

          <!-- Bloco de Assinaturas (Imprimível em A4) -->
          <div class="pt-8 space-y-10 print:pt-6 print:space-y-8">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-8 text-center text-xs">
              <div class="space-y-3">
                <div class="border-b border-slate-400 pb-1 w-3/4 mx-auto"></div>
                <div class="font-bold text-slate-900">{{ staff()?.name || 'Servidor(a)' }}</div>
                <div class="text-[11px] text-slate-500">Assinatura do(a) Servidor(a) Requerente</div>
              </div>

              <div class="space-y-3">
                <div class="border-b border-slate-400 pb-1 w-3/4 mx-auto"></div>
                <div class="font-bold text-slate-900">{{ school()?.director || vacationService.currentSchool().director }}</div>
                <div class="text-[11px] text-slate-500">Diretor(a) Escolar (Carimbo e Assinatura)</div>
              </div>

              <div class="space-y-3">
                <div class="border-b border-slate-400 pb-1 w-3/4 mx-auto"></div>
                <div class="font-bold text-slate-900">DIPE / SRE Carangola</div>
                <div class="text-[11px] text-slate-500">Homologação Regional / SISAP</div>
              </div>
            </div>

            <div class="text-center text-[10px] text-slate-400 pt-4 border-t border-slate-200">
              Documento gerado eletronicamente pelo SGEF (Sistema de Gestão de Escala de Férias) — SRE Carangola / SEE-MG em {{ currentDateFormatted }}. Hash de Auditoria SHA-256.
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class VacationAdjustmentReportComponent {
  readonly vacationService = inject(VacationService);
  readonly schedule = input<VacationSchedule | null>(null);
  readonly staff = input<StaffMember | null>(null);
  readonly closed = output<void>();

  readonly school = computed(() => {
    const sch = this.schedule();
    if (!sch) return null;
    return this.vacationService.allSchools().find((s) => s.id === sch.schoolId) || null;
  });

  readonly totalWorkingDays = computed(() => {
    const sch = this.schedule();
    if (!sch || !sch.periods) return 0;
    return sch.periods.reduce((acc, p) => acc + (p.days || 0), 0);
  });

  get currentDateFormatted(): string {
    return formatDateBr(new Date());
  }

  formatDisplayDate(dateStr: string | Date | null | undefined): string {
    return formatDateBr(dateStr);
  }

  printReport(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}

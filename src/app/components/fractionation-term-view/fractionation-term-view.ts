import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { formatDateBr } from '../../utils/date-utils';
import { VacationService } from '../../services/vacation';
import { AuthService } from '../../services/auth';
import { DbVacationSchedule, DbStaffMember, DbSchool, DbVacationPeriod } from '../../../server/db/schema';
import { MobileBottomSheet } from '../shared-mobile-components/mobile-bottom-sheet';

interface TermData {
  schedule: DbVacationSchedule & { periods: DbVacationPeriod[] };
  staff: DbStaffMember;
  school: DbSchool;
  isValid: boolean;
}

@Component({
  selector: 'app-fractionation-term-view',
  standalone: true,
  imports: [CommonModule, MatIconModule, FormsModule, MobileBottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-slate-50 py-3 px-3 sm:py-6 sm:px-4 md:py-8 md:px-8 overflow-x-hidden antialiased">
      <div class="max-w-3xl mx-auto bg-white p-4 sm:p-6 md:p-10 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200/90 print:shadow-none print:border-none print:p-0">
        
        @if (loading()) {
          <!-- Skeleton de Carregamento Suave Mobile -->
          <div class="space-y-5 animate-pulse py-6 sm:py-8">
            <div class="h-6 sm:h-7 bg-slate-200 rounded-lg w-3/4 mx-auto"></div>
            <div class="h-4 bg-slate-100 rounded-md w-1/2 mx-auto"></div>
            <div class="space-y-2.5 pt-4">
              <div class="h-4 bg-slate-100 rounded"></div>
              <div class="h-4 bg-slate-100 rounded"></div>
              <div class="h-4 bg-slate-100 rounded w-5/6"></div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-3">
              <div class="h-28 bg-slate-100 rounded-2xl"></div>
              <div class="h-28 bg-slate-100 rounded-2xl"></div>
            </div>
          </div>
        } @else if (data(); as term) {
          <!-- Top Tag Oficial e Brasão da SRE Carangola -->
          <div class="border-b border-slate-200 pb-4 sm:pb-5 mb-5 sm:mb-6 text-center">
            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-900 text-[11px] sm:text-xs font-bold mb-2.5">
              <mat-icon class="text-sm">verified</mat-icon>
              <span>Governo de Minas Gerais • SEE/MG</span>
            </div>
            <h1 class="text-lg sm:text-xl md:text-3xl font-black text-slate-950 uppercase tracking-tight leading-tight">
              Termo de Opção de Fracionamento
            </h1>
            <div class="flex items-center justify-center gap-2 mt-1">
              <p class="text-xs sm:text-sm font-semibold text-slate-600">
                Decreto Estadual nº 44.693/2007 • Mem.-Circ. 20/2023
              </p>
              <!-- Gatilho de Gaveta Mobile para Detalhes Legais -->
              <button
                type="button"
                (click)="openLegalDetailsDrawer()"
                class="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-blue-800 hover:text-blue-950 active:scale-95 transition-transform"
                title="Ver embasamento legal detalhado"
                aria-label="Ver embasamento legal detalhado"
              >
                <mat-icon class="text-base">info</mat-icon>
              </button>
            </div>
          </div>

          <!-- Dados do Servidor e Escola (Grid/Flexbox Responsivo) -->
          <div class="space-y-5 text-slate-800 leading-relaxed">
            <div class="p-3.5 sm:p-5 bg-slate-50/90 rounded-2xl border border-slate-200/90 text-xs sm:text-sm shadow-2xs space-y-2.5">
              <div class="font-bold text-blue-950 flex items-center justify-between">
                <div class="flex items-center gap-1.5">
                  <mat-icon class="text-base text-blue-900">badge</mat-icon>
                  <span>Identificação Funcional do Servidor:</span>
                </div>
                <span class="text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-950 px-2 py-0.5 rounded-full">
                  {{ term.staff.contractType }}
                </span>
              </div>
              
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1 text-slate-700">
                <div class="bg-white p-2.5 rounded-xl border border-slate-200/60">
                  <span class="block text-[11px] text-slate-400 font-semibold">Servidor(a):</span>
                  <strong class="text-slate-900 text-xs sm:text-sm truncate block">{{ term.staff.name }}</strong>
                </div>
                <div class="bg-white p-2.5 rounded-xl border border-slate-200/60">
                  <span class="block text-[11px] text-slate-400 font-semibold">MASP / Vínculo:</span>
                  <strong class="text-slate-900 text-xs sm:text-sm">{{ term.staff.masp }} (ADM {{ term.schedule.adm || '01' }})</strong>
                </div>
                <div class="bg-white p-2.5 rounded-xl border border-slate-200/60">
                  <span class="block text-[11px] text-slate-400 font-semibold">Cargo Formal:</span>
                  <strong class="text-slate-900 text-xs sm:text-sm truncate block">{{ term.staff.cargoFormal || term.staff.role }}</strong>
                </div>
                <div class="col-span-1 md:col-span-2 lg:col-span-3 bg-white p-2.5 rounded-xl border border-slate-200/60">
                  <span class="block text-[11px] text-slate-400 font-semibold">Unidade de Lotação & Circunscrição:</span>
                  <span class="text-slate-900 font-medium text-xs sm:text-sm">
                    {{ term.school.name }} — {{ term.school.municipality }}/MG (SRE Carangola)
                  </span>
                </div>
              </div>
            </div>

            <!-- Parágrafo Legal do Decreto -->
            <p class="text-justify text-slate-700 text-xs sm:text-sm md:text-base leading-relaxed">
              Eu, <strong>{{ term.staff.name }}</strong>, MASP <strong>{{ term.staff.masp }}</strong>, no exercício do cargo de <strong>{{ term.staff.cargoFormal || term.staff.role }}</strong> na escola estadual <strong>{{ term.school.name }}</strong>, manifesto formalmente perante a Chefia Imediata e a Superintendência Regional de Ensino de Carangola minha expressa opção pelo fracionamento das férias regulamentares do exercício <strong>{{ term.schedule.exerciseYear }}</strong> em 2 (dois) períodos, estando plenamente ciente de que o acréscimo de 1/3 (um terço) constitucional será pago integralmente no mês de fruição do primeiro período, conforme o §2º do art. 2º do Decreto nº 44.693/2007.
            </p>

            <!-- Cards de Período Empilháveis (Mobile-First: flex-col em celular, grid em telas md+) -->
            <div class="space-y-3 pt-1">
              <div class="flex items-center justify-between">
                <h4 class="font-bold text-xs sm:text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <mat-icon class="text-blue-900 text-base">date_range</mat-icon>
                  <span>Frações de Férias Solicitadas:</span>
                </h4>
                <span class="text-[11px] text-slate-500 font-medium">Total: {{ term.schedule.totalDays }} dias úteis</span>
              </div>

              <div class="flex flex-col md:grid md:grid-cols-2 gap-3 sm:gap-4">
                @for (p of term.schedule.periods; track p.id) {
                  <div class="bg-gradient-to-br from-white to-slate-50/80 border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs hover:border-blue-300 transition-all">
                    <div class="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100">
                      <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-950 font-black text-xs">
                        {{ p.periodNumber }}ª Fração
                      </span>
                      <span class="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                        {{ p.days }} dias úteis
                      </span>
                    </div>

                    <div class="space-y-2 text-xs sm:text-sm text-slate-700">
                      <div class="flex justify-between items-center">
                        <span class="text-slate-500">Início do Gozo:</span>
                        <strong class="text-slate-900 text-xs sm:text-sm">{{ formatDateBr(p.startDate) }}</strong>
                      </div>
                      <div class="flex justify-between items-center">
                        <span class="text-slate-500">Término das Férias:</span>
                        <strong class="text-slate-900 text-xs sm:text-sm">{{ formatDateBr(p.endDate) }}</strong>
                      </div>
                      <div class="flex justify-between items-center pt-2 border-t border-slate-100 text-emerald-800 font-bold">
                        <span>Retorno Efetivo:</span>
                        <span>{{ formatDateBr(p.returnDate) }}</span>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- Assinatura e Validação Touch-Friendly (WCAG 48x48px min-targets) -->
          <div class="mt-7 pt-5 border-t border-slate-200 print:hidden space-y-4">
            
            <!-- Checkbox acessível com área de toque mínima de 48px -->
            <label class="flex items-start sm:items-center gap-3.5 cursor-pointer select-none p-3.5 rounded-xl bg-slate-50/70 hover:bg-slate-100 border border-slate-200/60 active:scale-98 transition-all touch-target">
              <input
                type="checkbox"
                [(ngModel)]="accepted"
                class="w-6 h-6 rounded-lg border-2 border-slate-300 text-blue-900 focus:ring-blue-600 focus:ring-offset-2 shrink-0 cursor-pointer mt-0.5 sm:mt-0"
              />
              <span class="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                Declaro que li, concordo e valido os períodos da escala de fracionamento de férias acima discriminados.
              </span>
            </label>

            <!-- Ações Principais e Recusa -->
            @if (!showRejectForm()) {
              <div class="flex flex-col sm:flex-row gap-3 pt-1">
                <!-- Botão de Confirmação com Feedback de Carregamento e Área Touch WCAG -->
                <button
                  type="button"
                  (click)="validate()"
                  [disabled]="!accepted || validating()"
                  class="flex-1 min-h-[48px] px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 active:bg-emerald-800 disabled:opacity-50 text-white font-bold rounded-xl text-sm sm:text-base flex items-center justify-center gap-2 shadow-md shadow-emerald-950/10 transition-transform cursor-pointer"
                >
                  @if (validating()) {
                    <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Gravando Aceite...</span>
                  } @else {
                    <mat-icon class="text-lg">check_circle</mat-icon>
                    <span>Enviar Validação</span>
                  }
                </button>

                <!-- Botão de Solicitar Correção / Recusa com Target Touch de 48px -->
                <button
                  type="button"
                  (click)="openRejectForm()"
                  [disabled]="validating()"
                  class="min-h-[48px] px-5 py-3.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 active:scale-95 active:bg-rose-100 font-bold rounded-xl text-sm sm:text-base flex items-center justify-center gap-2 transition-transform cursor-pointer"
                >
                  <mat-icon class="text-lg text-rose-600">cancel</mat-icon>
                  <span>Recusar Período</span>
                </button>

                <!-- Botão Imprimir Termo -->
                <button
                  type="button"
                  (click)="print()"
                  class="min-h-[48px] px-5 py-3.5 bg-slate-800 hover:bg-slate-900 active:scale-95 active:bg-slate-950 text-white font-bold rounded-xl text-sm sm:text-base flex items-center justify-center gap-2 transition-transform cursor-pointer"
                >
                  <mat-icon class="text-lg">print</mat-icon>
                  <span class="hidden sm:inline">Imprimir Termo</span>
                </button>
              </div>
            } @else {
              <!-- Formulário Ergonômico de Justificativa de Recusa para Polegar -->
              <div class="bg-rose-50/80 border border-rose-200 rounded-2xl p-4 sm:p-5 space-y-3 animate-in fade-in transition-all">
                <div class="flex items-center justify-between">
                  <div class="font-bold text-xs sm:text-sm text-rose-900 flex items-center gap-1.5">
                    <mat-icon class="text-base text-rose-600">edit_note</mat-icon>
                    <span>Justificativa da Solicitação de Alteração:</span>
                  </div>
                  <button
                    type="button"
                    (click)="showRejectForm.set(false)"
                    class="text-xs text-slate-500 hover:text-slate-800 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center active:scale-95"
                  >
                    Voltar
                  </button>
                </div>

                <textarea
                  [(ngModel)]="rejectReason"
                  rows="3"
                  placeholder="Descreva a alteração necessária nas datas (ex: solicito inversão da 1ª fração para agosto por interesse particular)..."
                  class="w-full bg-white border border-rose-300 rounded-xl p-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600 transition-all"
                ></textarea>

                <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    (click)="submitRejection()"
                    [disabled]="!rejectReason.trim() || validating()"
                    class="flex-1 min-h-[48px] px-6 py-3 bg-rose-600 hover:bg-rose-700 active:scale-95 active:bg-rose-800 disabled:opacity-50 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-transform cursor-pointer"
                  >
                    @if (validating()) {
                      <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Enviando Recusa...</span>
                    } @else {
                      <mat-icon class="text-base">send</mat-icon>
                      <span>Enviar Justificativa à Direção</span>
                    }
                  </button>

                  <button
                    type="button"
                    (click)="showRejectForm.set(false)"
                    class="min-h-[48px] px-5 py-3 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 active:scale-95 font-semibold rounded-xl text-sm transition-transform"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            }

          </div>
        } @else {
          <div class="text-center py-16 text-slate-500 font-bold space-y-2">
            <mat-icon class="text-4xl text-slate-400">hourglass_disabled</mat-icon>
            <p>Agendamento não encontrado ou link indisponível.</p>
          </div>
        }
      </div>

      <!-- Gaveta Deslizante (Bottom Sheet) para Visualização em Telas Mobile -->
      <app-mobile-bottom-sheet
        [isOpen]="showLegalDrawer()"
        [title]="'Embasamento Legal do Fracionamento'"
        [icon]="'gavel'"
        (sheetClosed)="showLegalDrawer.set(false)"
      >
        <div class="space-y-3 text-xs sm:text-sm text-slate-700">
          <div class="p-3 bg-blue-50 border border-blue-100 rounded-xl">
            <strong class="text-blue-900 block mb-1">Decreto Estadual nº 44.693/2007 (Art. 2º, §2º):</strong>
            <p>
              As férias regulamentares dos servidores públicos estaduais poderão ser parceladas em até 2 (dois) períodos, a pedido do servidor e no interesse da administração, não podendo qualquer um deles ser inferior a 10 (dez) dias úteis.
            </p>
          </div>

          <div class="p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
            <strong class="text-emerald-900 block mb-1">Adicional Constitucional de 1/3:</strong>
            <p>
              O adicional de 1/3 constitucional de férias será creditado integralmente na folha de pagamento do mês antecedente ou coincidente ao gozo do 1º período.
            </p>
          </div>

          <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <strong class="text-slate-800 block mb-1">Memorando-Circular nº 20/2023/SEE/ALNP:</strong>
            <p>
              A homologação eletrônica pelo Diretor Escolar e a validação individual pelo servidor via link seguro garantem a integridade da grade escolar para envio tempestivo à Superintendência Regional de Ensino de Carangola.
            </p>
          </div>
        </div>
      </app-mobile-bottom-sheet>
    </div>
  `,
})
export class FractionationTermView implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private vacationService = inject(VacationService);

  readonly data = signal<TermData | null>(null);
  readonly loading = signal(true);
  readonly validating = signal(false);
  readonly showRejectForm = signal(false);
  readonly showLegalDrawer = signal(false);

  accepted = false;
  rejectReason = '';

  formatDateBr = formatDateBr;

  async ngOnInit() {
    const id = this.route.snapshot.params['scheduleId'];
    if (id) {
      try {
        const res = await fetch(`/api/vacations/${encodeURIComponent(id)}/fractionation-term`, {
          headers: AuthService.getAuthHeaders(),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          this.data.set(json.data);
        }
      } catch {
        this.vacationService.showToast('Não foi possível carregar os dados do termo.', 'error');
      } finally {
        this.loading.set(false);
      }
    } else {
      this.loading.set(false);
    }
  }

  openRejectForm(): void {
    this.showRejectForm.set(true);
  }

  openLegalDetailsDrawer(): void {
    this.showLegalDrawer.set(true);
  }

  async validate(): Promise<void> {
    const id = this.route.snapshot.params['scheduleId'];
    if (!id) return;
    this.validating.set(true);
    try {
      const res = await fetch(`/api/vacations/${encodeURIComponent(id)}/validate-fraction`, {
        method: 'PATCH',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ acceptedConstitutionalThird: this.accepted }),
      });
      if (res.ok) {
        this.vacationService.showToast('Termo de fracionamento assinado e validado com sucesso!', 'success');
        void this.vacationService.reloadCurrentSchoolFromServer();
        void this.router.navigate(['/']);
      } else {
        const err = await res.json().catch(() => null);
        this.vacationService.showToast(err?.message || 'Não foi possível validar o termo de fracionamento.', 'error');
      }
    } catch {
      this.vacationService.showToast('Erro de conexão ao validar o termo.', 'error');
    } finally {
      this.validating.set(false);
    }
  }

  async submitRejection(): Promise<void> {
    const id = this.route.snapshot.params['scheduleId'];
    if (!id || !this.rejectReason.trim()) return;

    this.validating.set(true);
    try {
      const res = await fetch(`/api/vacations/${encodeURIComponent(id)}/reject-fraction`, {
        method: 'POST',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          justificativa: this.rejectReason.trim(),
        }),
      });

      if (res.ok) {
        this.vacationService.showToast('Solicitação de alteração enviada à Direção Escolar.', 'info');
        void this.vacationService.reloadCurrentSchoolFromServer();
        void this.router.navigate(['/']);
      } else {
        const err = await res.json().catch(() => null);
        this.vacationService.showToast(err?.message || 'Não foi possível registrar a recusa.', 'error');
      }
    } catch {
      this.vacationService.showToast('Erro de comunicação com o servidor.', 'error');
    } finally {
      this.validating.set(false);
    }
  }

  print(): void {
    window.print();
  }
}

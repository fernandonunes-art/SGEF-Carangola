import { ChangeDetectionStrategy, Component, inject, signal, OnInit, computed } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { formatDateBr } from '../../utils/date-utils';
import { DbSchool, DbStaffMember, DbVacationPeriod, DbVacationSchedule } from '../../../server/db/schema';
import { AuthService } from '../../services/auth';
import { VacationService } from '../../services/vacation';

export interface PayrollScheduleItem extends DbVacationSchedule {
  staff?: DbStaffMember;
  periods?: DbVacationPeriod[];
}

interface PayrollClosureData {
  school: DbSchool;
  payrollData: PayrollScheduleItem[];
}

@Component({
  selector: 'app-payroll-closure-view',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-slate-50 p-6">
      <div class="max-w-6xl mx-auto">
        <h2 class="text-2xl font-bold text-slate-900 mb-6">Fechamento de Taxação e Homologação — {{ data()?.school?.name }}</h2>

        @if (feedbackMessage(); as msg) {
          <div
            role="alert"
            [class]="msg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'"
            class="mb-6 p-4 rounded-xl border text-sm font-semibold"
          >
            {{ msg.text }}
          </div>
        }
        
        @if (data(); as term) {
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <p class="text-sm text-slate-500">Total Servidores</p>
                <p class="text-3xl font-black text-slate-900">{{ term.payrollData.length }}</p>
            </div>
            <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <p class="text-sm text-slate-500">Escalas Validadas</p>
                <p class="text-3xl font-black text-[#007a4d]">{{ homologatedCount() }}</p>
            </div>
            <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <p class="text-sm text-slate-500">Alertas de Pendência</p>
                <p class="text-3xl font-black text-red-600">{{ pendingCount() }}</p>
            </div>
          </div>

          <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table class="w-full text-sm text-left">
              <thead class="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th class="p-4">Servidor (MASP)</th>
                  <th class="p-4">Cargo Formal</th>
                  <th class="p-4">Frações</th>
                  <th class="p-4">Status</th>
                </tr>
              </thead>
              <tbody>
                @for (p of term.payrollData; track p.id) {
                  <tr class="border-t border-slate-100">
                    <td class="p-4 font-medium">{{ p.staff?.name }} ({{ p.staff?.masp }})</td>
                    <td class="p-4">{{ p.staff?.cargoFormal }}</td>
                    <td class="p-4">
                      @for (f of p.periods; track f.id) {
                        <div class="text-xs">{{ f.periodNumber }}ª: {{ formatDateBr(f.startDate) }} a {{ formatDateBr(f.endDate) }}</div>
                      }
                    </td>
                    <td class="p-4">
                      @switch(p.status) {
                        @case ('Homologado') { <span class="px-2 py-1 bg-emerald-100 text-emerald-800 rounded-full font-bold">Homologado</span> }
                        @case ('Aguardando Homologação') { <span class="px-2 py-1 bg-green-100 text-green-800 rounded-full font-bold">Aguardando</span> }
                        @case ('Rascunho') { <span class="px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full font-bold">Rascunho</span> }
                        @default { <span class="px-2 py-1 bg-red-100 text-red-800 rounded-full font-bold" [title]="p.observation || ''">{{ p.status }}</span> }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="mt-8 flex justify-end">
            <button (click)="homologate()" [disabled]="pendingCount() > 0 || homologating()" 
              class="px-6 py-3 bg-[#007a4d] text-white font-bold rounded-xl disabled:opacity-50 transition-all cursor-pointer">
              {{ homologating() ? 'Homologando...' : 'Homologar Escala Anual e Enviar para SRE' }}
            </button>
          </div>
        } @else {
            <p class="text-sm text-slate-500">Carregando dados da escola...</p>
        }
      </div>
    </div>
  `,
})
export class PayrollClosureView implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly vacationService = inject(VacationService);

  readonly data = signal<PayrollClosureData | null>(null);
  readonly homologating = signal(false);
  readonly feedbackMessage = signal<{ text: string; type: 'success' | 'error' } | null>(null);

  readonly homologatedCount = computed(() =>
    this.data()?.payrollData.filter((p) => p.status === 'Homologado' || p.status === 'Aguardando Homologação').length || 0
  );
  readonly pendingCount = computed(() =>
    this.data()?.payrollData.filter((p) => p.status !== 'Homologado' && p.status !== 'Aguardando Homologação').length || 0
  );

  formatDateBr = formatDateBr;

  async ngOnInit() {
    const id = this.route.snapshot.params['schoolId'];
    if (id) {
      try {
        const year = this.vacationService.selectedExerciseYear();
        const res = await fetch(`/api/schools/${encodeURIComponent(id)}/payroll?year=${year}`, {
          headers: AuthService.getAuthHeaders(),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          this.data.set(json.data);
        } else {
          this.feedbackMessage.set({
            text: json?.message || 'Não foi possível carregar os dados da folha escolar.',
            type: 'error',
          });
        }
      } catch {
        this.feedbackMessage.set({
          text: 'Falha de comunicação ao carregar a folha escolar.',
          type: 'error',
        });
      }
    }
  }

  async homologate() {
    const id = this.route.snapshot.params['schoolId'];
    if (!id) return;
    this.homologating.set(true);
    this.feedbackMessage.set(null);
    try {
      const directorMasp = this.authService.currentUser()?.masp || '';
      const exerciseYear = this.vacationService.selectedExerciseYear();
      const res = await fetch(`/api/schools/${encodeURIComponent(id)}/homologate-payroll`, {
        method: 'POST',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ directorMasp, exerciseYear }),
      });

      if (res.ok) {
        this.feedbackMessage.set({ text: 'Escala Oficial Homologada com Sucesso!', type: 'success' });
        await this.ngOnInit();
      } else {
        const err = await res.json().catch(() => null);
        this.feedbackMessage.set({ text: err?.message || 'Erro ao homologar escala.', type: 'error' });
      }
    } catch {
      this.feedbackMessage.set({ text: 'Falha de comunicação ao homologar a folha escolar.', type: 'error' });
    } finally {
      this.homologating.set(false);
    }
  }
}

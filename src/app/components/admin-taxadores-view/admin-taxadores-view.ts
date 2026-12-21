import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService, TaxadorAssignment } from '../../services/auth';
import { VacationService } from '../../services/vacation';

@Component({
  selector: 'app-admin-taxadores-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="space-y-6">
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
              <mat-icon class="text-sm" aria-hidden="true">admin_panel_settings</mat-icon>
              <span>Painel do Administrador Geral SGEF</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Gestão de Taxadores Autorizados
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Cadastre e vincule servidores da DIPE ou gestores regionais com permissão de taxador para validar e visualizar as Escalas de Férias Regulamentares nas unidades escolares.
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="isResetConfirmOpen.set(true)"
              class="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-2 cursor-pointer transition-all"
              title="Restaura os dados de base do ambiente"
            >
              <mat-icon class="text-sm" aria-hidden="true">restart_alt</mat-icon>
              <span>Zerar / Limpar Banco</span>
            </button>
            <button
              type="button"
              (click)="openAddModal()"
              class="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-2 cursor-pointer transition-all"
            >
              <mat-icon class="text-sm" aria-hidden="true">person_add</mat-icon>
              <span>Novo Taxador</span>
            </button>
          </div>
        </div>

        <!-- Lista de Taxadores Cadastrados -->
        <div class="mt-6 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th class="p-3.5">Nome do Taxador / Analista</th>
                <th class="p-3.5">E-mail Institucional</th>
                <th class="p-3.5">Escolas Vinculadas</th>
                <th class="p-3.5">Status</th>
                <th class="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (tax of authService.taxadores(); track tax.id) {
                <tr class="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td class="p-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <div class="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
                      {{ tax.name.substring(0, 2).toUpperCase() }}
                    </div>
                    <span>{{ tax.name }}</span>
                  </td>
                  <td class="p-3.5 font-mono text-slate-600 dark:text-slate-300">{{ tax.email }}</td>
                  <td class="p-3.5">
                    @if (tax.assignedSchoolIds.length === 0) {
                      <span class="bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 px-2 py-0.5 rounded-full font-bold text-[10px]">
                        Todas as 30 Escolas (Regional)
                      </span>
                    } @else {
                      <span class="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold text-[10px]">
                        {{ tax.assignedSchoolIds.length }} Escola(s) Específica(s)
                      </span>
                    }
                  </td>
                  <td class="p-3.5">
                    @if (tax.active) {
                      <span class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                        <span class="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true"></span>
                        <span>Ativo</span>
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1 text-slate-400 font-bold">
                        <span class="w-2 h-2 rounded-full bg-slate-400" aria-hidden="true"></span>
                        <span>Inativo</span>
                      </span>
                    }
                  </td>
                  <td class="p-3.5 text-right space-x-2">
                    <button
                      type="button"
                      (click)="openEditModal(tax)"
                      class="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      (click)="pendingDeleteTaxador.set(tax)"
                      class="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 rounded-lg font-semibold cursor-pointer"
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="p-8 text-center text-slate-500">
                    Nenhum taxador cadastrado no sistema.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal de Cadastro / Edição de Taxador -->
      @if (isModalOpen()) {
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="taxadorModalTitle"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in"
        >
          <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl text-slate-100 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              aria-label="Fechar janela de cadastro de taxador"
              class="absolute top-5 right-5 text-slate-400 hover:text-white cursor-pointer"
              (click)="isModalOpen.set(false)"
            >
              <mat-icon>close</mat-icon>
            </button>

            <h3 id="taxadorModalTitle" class="text-lg font-black text-white mb-1 flex items-center gap-2">
              <mat-icon class="text-emerald-400" aria-hidden="true">person_add</mat-icon>
              <span>{{ editingId() ? 'Editar Taxador' : 'Novo Taxador Autorizado' }}</span>
            </h3>
            <p class="text-xs text-slate-400 mb-6">
              Configure as credenciais e o escopo de atuação do taxador no SGEF.
            </p>

            <div class="space-y-4 text-xs">
              <div>
                <label for="taxName" class="block font-bold text-slate-300 mb-1">Nome Completo</label>
                <input
                  id="taxName"
                  type="text"
                  [(ngModel)]="formName"
                  placeholder="Ex: Maria José de Oliveira"
                  class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label for="taxEmail" class="block font-bold text-slate-300 mb-1">E-mail Institucional</label>
                <input
                  id="taxEmail"
                  type="email"
                  [(ngModel)]="formEmail"
                  placeholder="taxador&#64;educacao.mg.gov.br"
                  class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              @if (!editingId()) {
                <div>
                  <label for="taxPassword" class="block font-bold text-slate-300 mb-1">Senha Inicial (opcional, mín. 8 caracteres)</label>
                  <input
                    id="taxPassword"
                    type="password"
                    [(ngModel)]="formInitialPassword"
                    placeholder="Deixe vazio para senha gerada no servidor"
                    class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              }

              <div>
                <span class="block font-bold text-slate-300 mb-1.5">Escopo de Unidades Escolares</span>
                <label for="taxAllSchools" class="flex items-center gap-2 cursor-pointer mb-2">
                  <input
                    id="taxAllSchools"
                    type="checkbox"
                    [(ngModel)]="formAllSchools"
                    class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-800 border-slate-700"
                  />
                  <span class="text-slate-300 font-semibold">Todas as 30 Escolas da Circunscrição (Regional)</span>
                </label>

                @if (!formAllSchools) {
                  <div class="max-h-40 overflow-y-auto bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1">
                    @for (sch of vacationService.allSchools(); track sch.id) {
                      <label class="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          [checked]="isSchoolSelected(sch.id)"
                          (change)="toggleSchoolSelection(sch.id)"
                          class="w-3.5 h-3.5 rounded text-emerald-600 bg-slate-900 border-slate-600"
                        />
                        <span class="truncate">{{ sch.municipality }}: {{ sch.name }} ({{ sch.code }})</span>
                      </label>
                    }
                  </div>
                }
              </div>

              <div>
                <span class="block font-bold text-slate-300 mb-1">Status da Conta</span>
                <label for="taxActive" class="flex items-center gap-2 cursor-pointer mt-1">
                  <input
                    id="taxActive"
                    type="checkbox"
                    [(ngModel)]="formActive"
                    class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-800 border-slate-700"
                  />
                  <span class="text-slate-300 font-semibold">Taxador ativo com permissão de acesso ao sistema</span>
                </label>
              </div>

              <div class="flex items-center justify-end gap-2 pt-4">
                <button
                  type="button"
                  (click)="isModalOpen.set(false)"
                  class="px-4 py-2 rounded-xl text-slate-400 hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  (click)="saveTaxador()"
                  class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md cursor-pointer"
                >
                  Salvar Taxador
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Modal de Confirmação: Remover Taxador -->
      @if (pendingDeleteTaxador(); as taxToRemove) {
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteTaxadorConfirmTitle"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-100">
            <h3 id="deleteTaxadorConfirmTitle" class="text-base font-black text-white mb-2">
              Confirmar Remoção de Taxador
            </h3>
            <p class="text-xs text-slate-300 mb-5 leading-relaxed">
              Deseja realmente remover o acesso de <strong>{{ taxToRemove.name }}</strong> ({{ taxToRemove.email }})? Esta ação revogará as permissões deste taxador.
            </p>
            <div class="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                (click)="pendingDeleteTaxador.set(null)"
                class="px-4 py-2 rounded-xl text-slate-300 hover:bg-slate-800 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmDeleteTaxador()"
                class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Remover Taxador
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Modal de Confirmação: Zerar Banco -->
      @if (isResetConfirmOpen()) {
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resetDbConfirmTitle"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-100">
            <h3 id="resetDbConfirmTitle" class="text-base font-black text-rose-400 mb-2 flex items-center gap-2">
              <mat-icon aria-hidden="true">warning</mat-icon>
              <span>Confirmar Reinicialização do Banco</span>
            </h3>
            <p class="text-xs text-slate-300 mb-5 leading-relaxed">
              Tem certeza que deseja limpar e restaurar a base de dados do ambiente atual? Todas as escalas e servidores lançados manualmente serão redefinidos.
            </p>
            <div class="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                (click)="isResetConfirmOpen.set(false)"
                class="px-4 py-2 rounded-xl text-slate-300 hover:bg-slate-800 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmResetDatabase()"
                class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Confirmar Limpeza
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminTaxadoresView implements OnInit {
  readonly authService = inject(AuthService);
  readonly vacationService = inject(VacationService);

  readonly isModalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly pendingDeleteTaxador = signal<TaxadorAssignment | null>(null);
  readonly isResetConfirmOpen = signal(false);

  formName = '';
  formEmail = '';
  formInitialPassword = '';
  formAllSchools = true;
  formAssignedSchoolIds: string[] = [];
  formActive = true;

  ngOnInit(): void {
    void this.authService.loadTaxadores();
  }

  openAddModal(): void {
    this.editingId.set(null);
    this.formName = '';
    this.formEmail = '';
    this.formInitialPassword = '';
    this.formAllSchools = true;
    this.formAssignedSchoolIds = [];
    this.formActive = true;
    this.isModalOpen.set(true);
  }

  openEditModal(tax: TaxadorAssignment): void {
    this.editingId.set(tax.id);
    this.formName = tax.name;
    this.formEmail = tax.email;
    this.formInitialPassword = '';
    this.formAssignedSchoolIds = [...tax.assignedSchoolIds];
    this.formAllSchools = tax.assignedSchoolIds.length === 0;
    this.formActive = tax.active;
    this.isModalOpen.set(true);
  }

  isSchoolSelected(schoolId: string): boolean {
    return this.formAssignedSchoolIds.includes(schoolId);
  }

  toggleSchoolSelection(schoolId: string): void {
    if (this.formAssignedSchoolIds.includes(schoolId)) {
      this.formAssignedSchoolIds = this.formAssignedSchoolIds.filter((id) => id !== schoolId);
    } else {
      this.formAssignedSchoolIds = [...this.formAssignedSchoolIds, schoolId];
    }
  }

  async saveTaxador(): Promise<void> {
    if (!this.formName.trim() || !this.formEmail.trim()) {
      this.vacationService.showToast('Preencha o nome e o e-mail do taxador.', 'error');
      return;
    }

    if (!this.formAllSchools && this.formAssignedSchoolIds.length === 0) {
      this.vacationService.showToast(
        'Selecione pelo menos uma escola ou marque todas as escolas.',
        'error'
      );
      return;
    }

    const assignedSchoolIds = this.formAllSchools ? [] : [...this.formAssignedSchoolIds];

    let ok = false;
    if (this.editingId()) {
      ok = await this.authService.updateTaxador({
        id: this.editingId()!,
        name: this.formName.trim(),
        email: this.formEmail.trim(),
        assignedSchoolIds,
        active: this.formActive,
      });
    } else {
      if (this.formInitialPassword && this.formInitialPassword.length < 8) {
        this.vacationService.showToast(
          'A senha inicial deve ter no mínimo 8 caracteres.',
          'error'
        );
        return;
      }
      ok = await this.authService.addTaxador({
        name: this.formName.trim(),
        email: this.formEmail.trim(),
        assignedSchoolIds,
        active: this.formActive,
        initialPassword: this.formInitialPassword || undefined,
      });
    }

    if (ok) {
      this.isModalOpen.set(false);
    }
  }

  async confirmDeleteTaxador(): Promise<void> {
    const target = this.pendingDeleteTaxador();
    if (!target) return;
    await this.authService.deleteTaxador(target.id);
    this.pendingDeleteTaxador.set(null);
  }

  async confirmResetDatabase(): Promise<void> {
    this.isResetConfirmOpen.set(false);
    await this.vacationService.resetDatabase();
  }
}

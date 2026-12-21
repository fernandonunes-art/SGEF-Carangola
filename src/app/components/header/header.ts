import { ChangeDetectionStrategy, Component, HostListener, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VacationService } from '../../services/vacation';
import { AuthService } from '../../services/auth';
import { ThemeService } from '../../services/theme';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, FormsModule],
  template: `
    <header class="bg-slate-950 text-white shadow-md sticky top-0 z-40 border-b border-slate-800 print:hidden">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        
        <!-- Parte Superior Horizontal: Nome do Sistema e da Escola -->
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-white/10 border border-white/20 overflow-hidden flex items-center justify-center text-white shrink-0 shadow-sm">
            <img
              src="/assets/aistudio/image_91f0b60b.png"
              alt="SGEF SRE Carangola"
              class="w-full h-full object-cover"
              referrerpolicy="no-referrer"
            />
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-black tracking-wider text-sm sm:text-base text-white">SGEF</span>
              <span class="text-[10px] bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                SRE Carangola
              </span>
            </div>
            <div class="text-xs text-slate-300 font-medium truncate flex items-center gap-1.5">
              <span class="text-white font-semibold truncate">{{ vacationService.currentSchool().name }}</span>
              <span class="opacity-40" aria-hidden="true">•</span>
              <span class="text-emerald-400 font-mono text-[11px]">Cód. {{ vacationService.currentSchool().code }}</span>
            </div>
          </div>
        </div>

        <!-- Seletor de Escola (Para Admin) e Consulta de Exercício -->
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5">
            <mat-icon class="text-sm text-emerald-400" aria-hidden="true">calendar_today</mat-icon>
            <label for="headerExerciseYear" class="sr-only">Exercício em Consulta</label>
            <select
              id="headerExerciseYear"
              [value]="vacationService.selectedExerciseYear()"
              (change)="onExerciseYearChange($event)"
              title="Consultar exercício anterior ou atual"
              class="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer"
            >
              @for (yr of exerciseYearOptions; track yr) {
                <option [value]="yr" class="bg-slate-900 text-white">
                  Exercício {{ yr }}
                </option>
              }
            </select>
          </div>

          @if (authService.isAdmin()) {
            <div class="hidden md:block relative">
              <label for="headerSchoolSelect" class="sr-only">Unidade Escolar</label>
              <select
                id="headerSchoolSelect"
                [value]="vacationService.selectedSchoolId()"
                (change)="onSchoolChange($event)"
                class="bg-slate-900 border border-slate-700 text-white text-xs font-semibold rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer max-w-[240px] truncate"
              >
                @for (school of vacationService.allSchools(); track school.id) {
                  <option [value]="school.id" class="bg-slate-900 text-white">
                    {{ school.municipality }}: {{ school.name }}
                  </option>
                }
              </select>
            </div>
          }
        </div>

        <!-- Parte Superior Horizontal Direita: Nome do Diretor/Usuário em Cascata para Senha e Sair -->
        <div class="flex items-center gap-3 relative">
          
          <!-- Botão de Ação Rápida: Lançar Férias (Disponível para perfil escolar) -->
          @if (!authService.isTaxador()) {
            <button
              type="button"
              (click)="newSchedule.emit()"
              class="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer active:scale-95"
            >
              <mat-icon class="text-sm" aria-hidden="true">add</mat-icon>
              <span>Lançar Férias</span>
            </button>
          }

          <!-- Menu Cascata (Dropdown do Perfil) -->
          <div class="relative">
            <button
              type="button"
              (click)="toggleUserDropdown()"
              [attr.aria-expanded]="showUserDropdown()"
              aria-haspopup="menu"
              class="flex items-center gap-2.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 px-3 py-2 rounded-xl text-xs text-white transition-all cursor-pointer shadow-xs"
            >
              <div class="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center shrink-0">
                <mat-icon class="text-sm" aria-hidden="true">person</mat-icon>
              </div>
              <div class="text-left hidden sm:block max-w-[150px]">
                <div class="font-bold text-white truncate">
                  {{ authService.currentUser()?.name || 'Usuário' }}
                </div>
                <div class="text-[10px] text-emerald-400 font-semibold truncate">
                  {{ authService.currentUser()?.roleLabel || 'Perfil SGEF' }}
                </div>
              </div>
              <mat-icon class="text-slate-400 text-base" aria-hidden="true">arrow_drop_down</mat-icon>
            </button>

            <!-- Dropdown em Cascata -->
            @if (showUserDropdown()) {
              <div
                role="menu"
                class="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl py-2 z-50 text-xs text-slate-200 divide-y divide-slate-800"
              >
                <div class="px-4 py-3">
                  <p class="font-bold text-white truncate">{{ authService.currentUser()?.name }}</p>
                  <p class="text-[11px] text-slate-400 truncate mt-0.5">{{ authService.currentUser()?.email }}</p>
                  <span class="inline-block mt-1.5 text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-bold uppercase">
                    {{ authService.currentUser()?.roleLabel }}
                  </span>
                </div>

                <div class="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    (click)="openChangePasswordModal(); showUserDropdown.set(false)"
                    class="w-full text-left px-4 py-2.5 hover:bg-slate-800 flex items-center gap-2.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <mat-icon class="text-sm text-amber-400" aria-hidden="true">lock_reset</mat-icon>
                    <span>Alterar Senha de Acesso</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    (click)="openManualsTab.emit(); showUserDropdown.set(false)"
                    class="w-full text-left px-4 py-2.5 hover:bg-slate-800 flex items-center gap-2.5 text-slate-300 hover:text-white transition-colors cursor-pointer sm:hidden"
                  >
                    <mat-icon class="text-sm text-blue-400" aria-hidden="true">menu_book</mat-icon>
                    <span>Manuais de Uso</span>
                  </button>
                </div>

                <div class="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    (click)="authService.logout(); showUserDropdown.set(false)"
                    class="w-full text-left px-4 py-2.5 hover:bg-rose-950/40 flex items-center gap-2.5 text-rose-300 hover:text-rose-200 transition-colors cursor-pointer"
                  >
                    <mat-icon class="text-sm" aria-hidden="true">logout</mat-icon>
                    <span>Encerrar Sessão (Sair)</span>
                  </button>
                </div>
              </div>
            }
          </div>

        </div>
      </div>
    </header>

    <!-- Modal de Alteração de Senha -->
    @if (isPasswordModalOpen()) {
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="changePasswordModalTitle"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in print:hidden"
      >
        <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-slate-100 relative">
          <button
            type="button"
            (click)="isPasswordModalOpen.set(false)"
            aria-label="Fechar janela de alteração de senha"
            class="absolute top-5 right-5 text-slate-400 hover:text-white cursor-pointer"
          >
            <mat-icon>close</mat-icon>
          </button>

          <h3 id="changePasswordModalTitle" class="text-lg font-black text-white mb-1 flex items-center gap-2">
            <mat-icon class="text-amber-400" aria-hidden="true">lock_reset</mat-icon>
            <span>Alterar Senha Institucional</span>
          </h3>
          <p class="text-xs text-slate-400 mb-4">
            Atualize sua credencial de acesso corporativo no SGEF.
          </p>

          @if (passwordError(); as pErr) {
            <div role="alert" class="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs font-semibold text-rose-300 flex items-center gap-2">
              <mat-icon class="text-sm shrink-0" aria-hidden="true">error</mat-icon>
              <span>{{ pErr }}</span>
            </div>
          }

          <div class="space-y-4 text-xs">
            <div>
              <label for="currentPass" class="block font-bold text-slate-300 mb-1">Senha Atual</label>
              <input
                id="currentPass"
                type="password"
                [(ngModel)]="currentPassword"
                placeholder="Digite a senha atual"
                class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label for="newPass" class="block font-bold text-slate-300 mb-1">Nova Senha Institucional</label>
              <input
                id="newPass"
                type="password"
                [(ngModel)]="newPassword"
                placeholder="Mínimo de 8 caracteres"
                class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label for="confirmPass" class="block font-bold text-slate-300 mb-1">Confirmar Nova Senha</label>
              <input
                id="confirmPass"
                type="password"
                [(ngModel)]="confirmPassword"
                placeholder="Repita a nova senha"
                class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-4">
              <button
                type="button"
                (click)="isPasswordModalOpen.set(false)"
                class="px-4 py-2 rounded-xl text-slate-400 hover:bg-slate-800 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                [disabled]="isChangingPassword()"
                (click)="submitPasswordChange()"
                class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md cursor-pointer disabled:opacity-50"
              >
                {{ isChangingPassword() ? 'Salvando...' : 'Salvar Nova Senha' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class Header {
  readonly vacationService = inject(VacationService);
  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);

  readonly newSchedule = output<void>();
  readonly openNotificationsTab = output<void>();
  readonly openManualsTab = output<void>();

  readonly showUserDropdown = signal(false);
  readonly isPasswordModalOpen = signal(false);
  readonly isChangingPassword = signal(false);
  readonly passwordError = signal<string | null>(null);
  readonly exerciseYearOptions = [2026, 2027, 2028, 2029, 2030];

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.showUserDropdown.set(false);
    this.isPasswordModalOpen.set(false);
  }

  toggleUserDropdown(): void {
    this.showUserDropdown.update((v) => !v);
  }

  openChangePasswordModal(): void {
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmPassword = '';
    this.passwordError.set(null);
    this.isPasswordModalOpen.set(true);
  }

  async submitPasswordChange(): Promise<void> {
    this.passwordError.set(null);

    if (!this.currentPassword) {
      this.passwordError.set('Informe sua senha atual.');
      return;
    }
    if (this.newPassword.length < 8) {
      this.passwordError.set('A nova senha deve conter no mínimo 8 caracteres.');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.passwordError.set('A confirmação não confere com a nova senha.');
      return;
    }

    this.isChangingPassword.set(true);
    try {
      const result = await this.authService.changePassword(this.currentPassword, this.newPassword);
      if (result.success) {
        this.isPasswordModalOpen.set(false);
      } else {
        this.passwordError.set(result.message);
      }
    } finally {
      this.isChangingPassword.set(false);
    }
  }

  onSchoolChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target && target.value) {
      this.vacationService.setSchool(target.value);
    }
  }

  onExerciseYearChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    if (target && target.value) {
      this.vacationService.setExerciseYear(parseInt(target.value, 10));
    }
  }
}

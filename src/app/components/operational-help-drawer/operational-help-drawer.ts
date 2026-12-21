import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VacationService } from '../../services/vacation';

@Component({
  selector: 'app-operational-help-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <!-- Backdrop Container -->
    <div
      class="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex justify-end transition-opacity duration-300"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      tabindex="-1"
      (keydown.escape)="closeDrawer.emit()"
    >
      <!-- Clickable backdrop button -->
      <button
        type="button"
        class="fixed inset-0 w-full h-full bg-transparent border-none cursor-default"
        (click)="closeDrawer.emit()"
        aria-label="Fechar gaveta"
      ></button>

      <!-- Drawer Container -->
      <div
        class="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300 z-10"
      >
        <!-- Header -->
        <div class="bg-blue-900 text-white px-6 py-5 flex items-center justify-between border-b border-blue-950">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-amber-300">
              <mat-icon>menu_book</mat-icon>
            </div>
            <div>
              <div class="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                SRE Carangola • Diretoria de Pessoal (DIPE)
              </div>
              <h2 id="drawer-title" class="text-base font-black tracking-tight text-white">
                Manual Operacional & Checklist Regulamentar
              </h2>
            </div>
          </div>

          <button
            type="button"
            (click)="closeDrawer.emit()"
            class="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Fechar Manual"
            aria-label="Fechar Manual"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Navigation Tabs -->
        <div class="bg-slate-100 p-2 border-b border-slate-200 flex gap-2">
          <button
            type="button"
            (click)="activeTab.set('regras')"
            [class]="activeTab() === 'regras'
              ? 'bg-white text-blue-900 font-bold shadow-xs border-b-2 border-blue-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200 font-medium'"
            class="flex-1 py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <mat-icon class="text-sm">gavel</mat-icon>
            <span>Regras Legais</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('passo')"
            [class]="activeTab() === 'passo'
              ? 'bg-white text-blue-900 font-bold shadow-xs border-b-2 border-blue-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200 font-medium'"
            class="flex-1 py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <mat-icon class="text-sm">format_list_numbered</mat-icon>
            <span>Passo a Passo</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('checklist')"
            [class]="activeTab() === 'checklist'
              ? 'bg-white text-blue-900 font-bold shadow-xs border-b-2 border-blue-900'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200 font-medium'"
            class="flex-1 py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer relative"
          >
            <mat-icon class="text-sm">checklist</mat-icon>
            <span>Checklist Digital</span>
            @if (!isAllChecked()) {
              <span class="w-2 h-2 rounded-full bg-amber-500 absolute top-2 right-2"></span>
            }
          </button>
        </div>

        <!-- Body Content -->
        <div class="flex-1 overflow-y-auto p-6 space-y-6 text-slate-800 text-xs">
          <!-- TAB 1: REGRAS LEGAIS -->
          @if (activeTab() === 'regras') {
            <div class="space-y-5">
              <div class="p-4 bg-blue-50 border border-blue-200 rounded-xl">
                <div class="font-bold text-blue-950 text-sm flex items-center gap-1.5 mb-1">
                  <mat-icon class="text-blue-900 text-base">verified_user</mat-icon>
                  <span>Marco Legal das Férias Regulamentares (SEE/MG)</span>
                </div>
                <p class="text-blue-900 leading-relaxed">
                  A gestão de escalas de férias do Quadro Administrativo das Escolas Estaduais é regida pela 
                  <strong>Lei Estadual nº 869/1952</strong> (Estatuto dos Servidores Públicos Civis de MG), pela 
                  <strong>Lei Estadual nº 23.750/2020</strong> (Contratações Temporárias), pelo 
                  <strong>Memorando-Circular nº 20/2023/SEE/ALNP</strong> e pela 
                  <strong>Orientação de Serviço SEPLAG/SCAP nº 10/2014</strong>.
                </p>
              </div>

              <!-- Regra 1: 25 Dias Úteis -->
              <div class="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-2">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-xs">1</span>
                  <h3 class="font-bold text-slate-900 text-sm">Escala em Dias Úteis (25 Dias)</h3>
                </div>
                <p class="text-slate-600 leading-relaxed">
                  Os servidores das carreiras do Quadro Administrativo (ATB, ASB e Secretário de Escola) têm direito ao gozo de 
                  <strong>25 dias úteis</strong> de férias regulamentares por ano de exercício funcional. Sábados, domingos e feriados 
                  (nacionais, estaduais e municipais de Carangola e região) <strong>não são deduzidos</strong> da contagem dos dias úteis.
                </p>
                <div class="text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700">
                  <span class="font-bold text-blue-900">Determinação da data de retorno:</span> O retorno ao exercício funcional dar-se-á, 
                  obrigatoriamente, no primeiro dia útil subsequente ao término do período concedido.
                </div>
              </div>

              <!-- Regra 2: Piso de 10 Dias Úteis por Fração -->
              <div class="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-2">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-xs">2</span>
                  <h3 class="font-bold text-slate-900 text-sm">Fracionamento em até 2 Períodos (Piso de 10 Dias Úteis)</h3>
                </div>
                <p class="text-slate-600 leading-relaxed">
                  É admitido o fracionamento das férias em no <strong>máximo 2 (duas) frações</strong> ao longo do exercício fiscal, 
                  desde que <strong>nenhuma das frações seja inferior a 10 (dez) dias úteis</strong>.
                </p>
                <div class="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold pt-1">
                  <div class="bg-emerald-50 text-emerald-800 border border-emerald-200 p-2 rounded-lg">
                    15 + 10 dias úteis
                  </div>
                  <div class="bg-emerald-50 text-emerald-800 border border-emerald-200 p-2 rounded-lg">
                    10 + 15 dias úteis
                  </div>
                  <div class="bg-emerald-50 text-emerald-800 border border-emerald-200 p-2 rounded-lg">
                    12 + 13 dias úteis
                  </div>
                </div>
                <p class="text-[11px] text-rose-700 font-medium">
                  * É terminantemente vedado o fracionamento em 3 etapas para o quadro administrativo escolar.
                </p>
              </div>

              <!-- Regra 3: Carência de 11 Meses e Contratados Temporários -->
              <div class="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-2">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-xs">3</span>
                  <h3 class="font-bold text-slate-900 text-sm">Carência de 11 Meses e Quebra de Vínculo</h3>
                </div>
                <p class="text-slate-600 leading-relaxed">
                  Para o primeiro período de gozo de férias, exige-se o cumprimento ininterrupto de 
                  <strong>11 meses de efetivo exercício</strong>.
                </p>
                <div class="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-amber-900 text-[11px] leading-relaxed">
                  <strong>Servidores Contratados/Convocados (Lei 23.750/2020):</strong> A interrupção de vínculo (mesmo lapso de 1 dia entre dispensa em 31/12 e nova admissão em 02/01) zera a contagem aquisitiva. O gozo somente é devido após novos 11 meses de efetivo exercício contínuo.
                </div>
              </div>

              <!-- Regra 4: Adicional de 1/3 Constitucional -->
              <div class="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-2">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-xs">4</span>
                  <h3 class="font-bold text-slate-900 text-sm">1/3 Constitucional (Decreto nº 44.693/2007)</h3>
                </div>
                <p class="text-slate-600 leading-relaxed">
                  Havendo fracionamento de férias, a totalidade do adicional de 1/3 constitucional da remuneração é 
                  creditada integralmente por ocasião do <strong>gozo da 1ª fração</strong>.
                </p>
              </div>
            </div>
          }

          <!-- TAB 2: PASSO A PASSO -->
          @if (activeTab() === 'passo') {
            <div class="space-y-4">
              <div class="p-3 bg-slate-100 rounded-xl text-slate-700 text-xs">
                Roteiro oficial de elaboração, validação funcional e fechamento de folha de férias escolares na SRE Carangola:
              </div>

              <div class="space-y-3">
                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">1</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Cadastro do Vínculo & Cargo</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      Informe MASP, nome oficial, número de admissão (ADM) e o cargo formal (ASBD1/A, ATBD1/A, etc.). Verifique a data de admissão e última dispensa.
                    </p>
                  </div>
                </div>

                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">2</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Planejamento das Frações & Revezamento Setorial</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      Defina os períodos observando que no mínimo 1/3 do quadro administrativo deve permanecer em exercício para não interromper o atendimento ao público e à comunidade escolar.
                    </p>
                  </div>
                </div>

                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">3</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Cálculo Determinístico de Dias Úteis</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      O SGEF projeta de forma imediata a data final de fruição e o dia de retorno funcional, descontando sábados, domingos e a tabela oficial de feriados.
                    </p>
                  </div>
                </div>

                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">4</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Envio do Link de Aceite Funcional (72 Horas)</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      Dispare a notificação para o e-mail institucional do servidor (&#64;educacao.mg.gov.br). O servidor valida em tela touch-friendly com token cifrado em 72h.
                    </p>
                  </div>
                </div>

                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">5</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Fechamento de Folha & Homologação Digital</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      Com todos os servidores validados e sem rascunhos pendentes, o(a) Diretor(a) Escolar assina digitalmente a folha e gera o Selo Criptográfico SHA-256 para auditoria regional.
                    </p>
                  </div>
                </div>

                <div class="flex gap-3 p-3.5 border border-slate-200 rounded-xl bg-white shadow-2xs">
                  <div class="w-7 h-7 rounded-full bg-blue-900 text-white font-black flex items-center justify-center shrink-0 text-xs">6</div>
                  <div>
                    <h4 class="font-bold text-slate-900">Ciclo de Vida: Remarcações & Escalas Extemporâneas</h4>
                    <p class="text-slate-600 mt-0.5 leading-relaxed">
                      Afastamentos legais supervenientes (LTS, licença maternidade) ou novas admissões no exercício são processados via remanejamento ad-hoc com registro de mutação isolado.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- TAB 3: CHECKLIST INTERATIVO -->
          @if (activeTab() === 'checklist') {
            <div class="space-y-5">
              <!-- Banner Geral de Status -->
              @if (isAllChecked()) {
                <div class="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-950 flex items-start gap-3">
                  <mat-icon class="text-emerald-700 text-xl shrink-0 mt-0.5">task_alt</mat-icon>
                  <div>
                    <h4 class="font-bold text-sm">Escola 100% Conforme para Homologação</h4>
                    <p class="text-xs text-emerald-800 mt-1">
                      Todos os critérios regulamentares do Memorando-Circular nº 20/2023/SEE/ALNP foram validados. A escala está apta para assinatura e transmissão à DIPE / SRE Carangola.
                    </p>
                  </div>
                </div>
              } @else {
                <div class="p-4 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 flex items-start gap-3">
                  <mat-icon class="text-amber-700 text-xl shrink-0 mt-0.5">warning</mat-icon>
                  <div>
                    <h4 class="font-bold text-sm">Atenção: Itens Pendentes no Checklist</h4>
                    <p class="text-xs text-amber-900 mt-1">
                      Existem itens não concluídos no checklist regulamentar. Conforme normas da SEE/MG, a folha não deve ser homologada até a resolução de todas as pendências.
                    </p>
                  </div>
                </div>
              }

              <div class="space-y-3">
                <div class="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Validações Manuais da Direção Escolar:
                </div>

                <!-- Checkbox 1: Revezamento 1/3 do Setor -->
                <label class="flex items-start gap-3 p-3.5 border rounded-xl bg-white cursor-pointer transition-colors"
                  [class]="checkRevezamentoSetor() ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200 hover:bg-slate-50'">
                  <input
                    type="checkbox"
                    [checked]="checkRevezamentoSetor()"
                    (change)="toggleRevezamentoSetor()"
                    class="mt-1 w-4 h-4 text-blue-900 rounded focus:ring-blue-900 cursor-pointer"
                  />
                  <div>
                    <span class="font-bold text-slate-900">Revezamento de 1/3 do setor administrativo assegurado</span>
                    <p class="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                      Garante que a secretaria e dependências escolares permaneçam com contingente mínimo para atendimento contínuo.
                    </p>
                  </div>
                </label>

                <!-- Checkbox 2: Vigência do Contrato Temporário -->
                <label class="flex items-start gap-3 p-3.5 border rounded-xl bg-white cursor-pointer transition-colors"
                  [class]="checkVigenciaContrato() ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200 hover:bg-slate-50'">
                  <input
                    type="checkbox"
                    [checked]="checkVigenciaContrato()"
                    (change)="toggleVigenciaContrato()"
                    class="mt-1 w-4 h-4 text-blue-900 rounded focus:ring-blue-900 cursor-pointer"
                  />
                  <div>
                    <span class="font-bold text-slate-900">Gozo programado estritamente dentro da vigência do contrato</span>
                    <p class="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                      Para designados/convocados da Lei nº 23.750/2020, as férias devem ser fruídas antes do término do termo de contratação.
                    </p>
                  </div>
                </label>

                <!-- Checkbox 3: Revezamento de Assinatura -->
                <label class="flex items-start gap-3 p-3.5 border rounded-xl bg-white cursor-pointer transition-colors"
                  [class]="checkRevezamentoAssinatura() ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200 hover:bg-slate-50'">
                  <input
                    type="checkbox"
                    [checked]="checkRevezamentoAssinatura()"
                    (change)="toggleRevezamentoAssinatura()"
                    class="mt-1 w-4 h-4 text-blue-900 rounded focus:ring-blue-900 cursor-pointer"
                  />
                  <div>
                    <span class="font-bold text-slate-900">Revezamento de assinatura entre Diretor, Vice-Diretor e Secretário</span>
                    <p class="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                      Evita que toda a equipe gestora com competência de assinatura goze férias simultaneamente, resguardando a escola.
                    </p>
                  </div>
                </label>

                <div class="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2">
                  Validações Automáticas do Sistema (Signals):
                </div>

                <!-- Check Automático 4: Zero Rascunhos -->
                <div class="flex items-start gap-3 p-3.5 border rounded-xl bg-white"
                  [class]="zeroRascunho() ? 'border-emerald-300 bg-emerald-50/30' : 'border-rose-300 bg-rose-50/30'">
                  <mat-icon [class]="zeroRascunho() ? 'text-emerald-700' : 'text-rose-600'" class="mt-0.5">
                    {{ zeroRascunho() ? 'check_circle' : 'cancel' }}
                  </mat-icon>
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-slate-900">Zero agendamentos em 'Rascunho' ou cancelados</span>
                      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        [class]="zeroRascunho() ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'">
                        {{ vacationService.currentSchoolDraftCount() }} pendente(s)
                      </span>
                    </div>
                    <p class="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                      {{ zeroRascunho() ? 'Todos os servidores cadastrados receberam o link e validaram suas escalas.' : 'Existem servidores que ainda não responderam ao link de validação institucional.' }}
                    </p>
                  </div>
                </div>

                <!-- Check Automático 5: Zero Alertas de Carência -->
                <div class="flex items-start gap-3 p-3.5 border rounded-xl bg-white"
                  [class]="zeroCarencia() ? 'border-emerald-300 bg-emerald-50/30' : 'border-amber-300 bg-amber-50/30'">
                  <mat-icon [class]="zeroCarencia() ? 'text-emerald-700' : 'text-amber-600'" class="mt-0.5">
                    {{ zeroCarencia() ? 'check_circle' : 'error' }}
                  </mat-icon>
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-slate-900">Zero alertas de carência (&lt; 11 meses de efetivo exercício)</span>
                      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        [class]="zeroCarencia() ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'">
                        {{ vacationService.currentSchoolCarenciaAlertsCount() }} alerta(s)
                      </span>
                    </div>
                    <p class="text-slate-500 text-[11px] mt-0.5 leading-relaxed">
                      {{ zeroCarencia() ? 'Todos os servidores agendados possuem 11 meses ou mais de exercício ininterrupto.' : 'Há servidores com menos de 11 meses de exercício até a data programada.' }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          }
        </div>

        <!-- Footer -->
        <div class="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between">
          <div class="text-[11px] text-slate-500">
            Escola: <strong class="text-slate-800">{{ vacationService.currentSchool().name }}</strong>
          </div>
          <button
            type="button"
            (click)="closeDrawer.emit()"
            class="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Entendido / Fechar
          </button>
        </div>
      </div>
    </div>
  `,
})
export class OperationalHelpDrawer {
  readonly vacationService = inject(VacationService);
  readonly closeDrawer = output<void>();

  readonly activeTab = signal<'regras' | 'passo' | 'checklist'>('checklist');

  // Checkboxes manuais (devem ser explicitamente conferidos pela direção escolar)
  readonly checkRevezamentoSetor = signal<boolean>(false);
  readonly checkVigenciaContrato = signal<boolean>(false);
  readonly checkRevezamentoAssinatura = signal<boolean>(false);

  // Checks automáticos
  readonly zeroRascunho = computed(() => this.vacationService.currentSchoolDraftCount() === 0);
  readonly zeroCarencia = computed(() => this.vacationService.currentSchoolCarenciaAlertsCount() === 0);

  // Status global
  readonly isAllChecked = computed(() => {
    return (
      this.checkRevezamentoSetor() &&
      this.checkVigenciaContrato() &&
      this.checkRevezamentoAssinatura() &&
      this.zeroRascunho() &&
      this.zeroCarencia()
    );
  });

  toggleRevezamentoSetor(): void {
    this.checkRevezamentoSetor.update((v) => !v);
  }

  toggleVigenciaContrato(): void {
    this.checkVigenciaContrato.update((v) => !v);
  }

  toggleRevezamentoAssinatura(): void {
    this.checkRevezamentoAssinatura.update((v) => !v);
  }
}

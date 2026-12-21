import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-sgef-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="relative bg-white rounded-2xl shadow-md border border-slate-200/80 overflow-hidden max-w-sm w-full transition-all hover:shadow-lg">
      <!-- Top green bar accent -->
      <div class="h-1.5 w-full bg-[#007a4d]"></div>

      <div class="p-5 flex flex-col justify-between">
        <div>
          <!-- Header icon & badge -->
          <div class="flex items-center justify-between gap-2 mb-4">
            <div class="w-12 h-12 rounded-2xl bg-[#007a4d] flex items-center justify-center text-white shadow-sm shadow-[#007a4d]/20">
              <mat-icon class="text-2xl">event_available</mat-icon>
            </div>
            <span class="text-[10px] font-bold tracking-wider text-[#007a4d] bg-[#007a4d]/10 px-2.5 py-1 rounded-full uppercase">
              RECURSOS HUMANOS & GESTÃO ESCOLAR
            </span>
          </div>

          <!-- Titles -->
          <div class="mb-3">
            <span class="text-xs font-semibold text-slate-400 tracking-wider">SGEF</span>
            <h3 class="text-xl font-bold text-slate-900 leading-tight">Escala de Férias</h3>
            <p class="text-xs font-medium text-slate-600">Escala de Férias Regulamentares</p>
          </div>

          <!-- Description -->
          <p class="text-xs leading-relaxed text-slate-600 mb-4">
            Planejamento, controle e homologação da escala anual de férias dos servidores do quadro administrativo e unidades escolares de Minas Gerais.
          </p>

          <!-- Dotted divider -->
          <div class="border-t border-dashed border-slate-200 my-3"></div>

          <!-- Features List with green checkmarks -->
          <ul class="space-y-2 mb-5">
            <li class="flex items-start gap-2 text-xs text-slate-700">
              <mat-icon class="text-[#007a4d] text-base leading-none">check</mat-icon>
              <span>Lançamento por escola e homologação de períodos</span>
            </li>
            <li class="flex items-start gap-2 text-xs text-slate-700">
              <mat-icon class="text-[#007a4d] text-base leading-none">check</mat-icon>
              <span>Controle de afastamentos e histórico de gozo</span>
            </li>
            <li class="flex items-start gap-2 text-xs text-slate-700">
              <mat-icon class="text-[#007a4d] text-base leading-none">check</mat-icon>
              <span>Exportação e emissão oficial de relatórios em PDF</span>
            </li>
          </ul>
        </div>

        <div>
          <!-- Main Action Button -->
          <button
            type="button"
            (click)="access.emit()"
            class="w-full bg-[#007a4d] hover:bg-[#00633e] text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm shadow-[#007a4d]/30 active:scale-[0.98] cursor-pointer"
          >
            <span>Acessar Escala de Férias</span>
            <mat-icon class="text-lg">arrow_forward</mat-icon>
          </button>

          <!-- Institutional footer -->
          <div class="flex items-center justify-between text-xs text-slate-500 mt-3 pt-2">
            <div class="flex items-center gap-1.5 font-medium text-[#007a4d]">
              <mat-icon class="text-sm">verified</mat-icon>
              <span>Portal Institucional</span>
            </div>
            <span class="text-[11px] text-slate-500 font-medium">SEE/MG</span>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SgefCard {
  readonly access = output<void>();
}

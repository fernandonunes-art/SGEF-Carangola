import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-mobile-bottom-sheet',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isOpen()) {
      <!-- Backdrop escurecido com botão para fechar acessível -->
      <button
        type="button"
        class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200 border-none w-full h-full cursor-default"
        (click)="closeSheet()"
        aria-label="Fechar gaveta"
      ></button>

      <!-- Gaveta Deslizante de Baixo para Cima (Bottom Sheet) -->
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-x-0 bottom-0 z-50 max-h-[90vh] bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-300 antialiased"
      >
        <!-- Puxador tátil (Handle indicator) acessível via teclado -->
        <button
          type="button"
          class="w-full pt-3 pb-2 flex justify-center cursor-pointer select-none bg-transparent border-none"
          (click)="closeSheet()"
          aria-label="Puxador para fechar gaveta"
        >
          <span class="w-12 h-1.5 bg-slate-300 rounded-full block"></span>
        </button>

        <!-- Cabeçalho da Gaveta -->
        <div class="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
              <mat-icon class="text-base">{{ icon() }}</mat-icon>
            </span>
            <h3 class="text-base font-bold text-slate-900">{{ title() }}</h3>
          </div>
          <button
            type="button"
            (click)="closeSheet()"
            class="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 active:scale-95 transition-transform cursor-pointer"
            aria-label="Fechar gaveta"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Conteúdo Rolável -->
        <div class="p-5 overflow-y-auto space-y-4 text-sm text-slate-700 leading-relaxed">
          <ng-content />
        </div>

        <!-- Barra de Ação Inferior (Ergonomia para o Polegar) -->
        <div class="p-4 bg-slate-50 border-t border-slate-100 flex gap-3">
          <button
            type="button"
            (click)="closeSheet()"
            class="w-full min-h-[48px] px-6 py-3 bg-blue-900 hover:bg-blue-950 active:scale-95 active:bg-blue-950 text-white font-bold rounded-xl text-sm transition-transform flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span>Entendi e Fechar</span>
          </button>
        </div>
      </div>
    }
  `,
})
export class MobileBottomSheet {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('Informações');
  readonly icon = input<string>('info');
  readonly sheetClosed = output<void>();

  closeSheet(): void {
    this.sheetClosed.emit();
  }
}

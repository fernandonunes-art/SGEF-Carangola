import { Injectable, computed, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY_THEME = 'sgef_crg_theme_mode_v1';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  readonly themeMode = signal<ThemeMode>('system');
  private readonly systemPrefersDark = signal<boolean>(false);

  readonly isDarkMode = computed(() => {
    const mode = this.themeMode();
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    return this.systemPrefersDark();
  });

  constructor() {
    this.initTheme();
  }

  private initTheme(): void {
    if (typeof window === 'undefined') return;

    // Detecta preferência nativa do sistema operacional / navegador
    try {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemPrefersDark.set(mediaQuery.matches);
      mediaQuery.addEventListener('change', (e) => {
        this.systemPrefersDark.set(e.matches);
        this.applyThemeToDom();
      });
    } catch {
      // Ignora erro em navegadores antigos
    }

    // Restaura preferência salva pelo usuário
    try {
      const stored = localStorage.getItem(STORAGE_KEY_THEME) as ThemeMode | null;
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        this.themeMode.set(stored);
      }
    } catch {
      // Ignora erro de acesso ao localStorage
    }

    this.applyThemeToDom();
  }

  setTheme(mode: ThemeMode): void {
    this.themeMode.set(mode);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_THEME, mode);
      }
    } catch {
      // Ignora erro ao salvar preferência no localStorage
    }
    this.applyThemeToDom();
  }

  toggleTheme(): void {
    const nextMode: ThemeMode = this.isDarkMode() ? 'light' : 'dark';
    this.setTheme(nextMode);
  }

  cycleTheme(): void {
    const current = this.themeMode();
    if (current === 'system') this.setTheme('light');
    else if (current === 'light') this.setTheme('dark');
    else this.setTheme('system');
  }

  private applyThemeToDom(): void {
    if (typeof document === 'undefined') return;
    const isDark = this.isDarkMode();
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }
}

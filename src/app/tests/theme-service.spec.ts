import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ThemeService } from '../services/theme';

describe('ThemeService (Design System SGEF SRE Carangola)', () => {
  let service: ThemeService;
  let mockStorage: Record<string, string> = {};
  let classListMock: Set<string>;

  beforeEach(() => {
    mockStorage = {};
    classListMock = new Set<string>();

    const mockClassList = {
      add: vi.fn((cls: string) => classListMock.add(cls)),
      remove: vi.fn((cls: string) => classListMock.delete(cls)),
      contains: vi.fn((cls: string) => classListMock.has(cls)),
    };

    const mockDocument = {
      documentElement: {
        classList: mockClassList,
      },
    };

    const mockWindow = {
      matchMedia: vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
      }),
      localStorage: {
        getItem: vi.fn((k: string) => mockStorage[k] || null),
        setItem: vi.fn((k: string, v: string) => {
          mockStorage[k] = v;
        }),
      },
    };

    // Define in globalThis for node testing without explicit any
    const globalContext = globalThis as unknown as Record<string, unknown>;
    globalContext['window'] = mockWindow;
    globalContext['document'] = mockDocument;
    globalContext['localStorage'] = mockWindow.localStorage;

    service = new ThemeService();
  });

  afterEach(() => {
    const globalContext = globalThis as unknown as Record<string, unknown>;
    delete globalContext['window'];
    delete globalContext['document'];
    delete globalContext['localStorage'];
    vi.restoreAllMocks();
  });

  it('deve inicializar com o modo de tema "system" por padrão', () => {
    expect(service.themeMode()).toBe('system');
  });

  it('deve alternar para tema "dark" e adicionar a classe .dark ao documento', () => {
    service.setTheme('dark');
    expect(service.themeMode()).toBe('dark');
    expect(service.isDarkMode()).toBe(true);
    expect(classListMock.has('dark')).toBe(true);
    expect(mockStorage['sgef_crg_theme_mode_v1']).toBe('dark');
  });

  it('deve alternar para tema "light" e remover a classe .dark do documento', () => {
    service.setTheme('dark');
    expect(classListMock.has('dark')).toBe(true);

    service.setTheme('light');
    expect(service.themeMode()).toBe('light');
    expect(service.isDarkMode()).toBe(false);
    expect(classListMock.has('dark')).toBe(false);
    expect(mockStorage['sgef_crg_theme_mode_v1']).toBe('light');
  });

  it('deve ciclar entre os temas de forma previsível: system -> light -> dark -> system', () => {
    service.setTheme('system');
    expect(service.themeMode()).toBe('system');

    service.cycleTheme();
    expect(service.themeMode()).toBe('light');

    service.cycleTheme();
    expect(service.themeMode()).toBe('dark');

    service.cycleTheme();
    expect(service.themeMode()).toBe('system');
  });

  it('deve inverter o tema com toggleTheme() com base no estado atual', () => {
    service.setTheme('light');
    expect(service.isDarkMode()).toBe(false);

    service.toggleTheme();
    expect(service.themeMode()).toBe('dark');
    expect(service.isDarkMode()).toBe(true);

    service.toggleTheme();
    expect(service.themeMode()).toBe('light');
    expect(service.isDarkMode()).toBe(false);
  });
});

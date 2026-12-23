import { Injectable, computed, inject, signal } from '@angular/core';
import { VacationService } from './vacation';

export type UserRole =
  | 'ESCOLA'
  | 'TAXADOR'
  | 'ADMIN'
  | 'ESCOLA_DIRECAO'
  | 'DIPE_ADMIN'
  | 'ADMIN_TI';

export interface TaxadorAssignment {
  id: string;
  name: string;
  email: string;
  assignedSchoolIds: string[]; // Vazio = Todas as escolas; senão, lista específica
  active: boolean;
  masp?: string;
}

export interface UserSession {
  id?: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  schoolId?: string;
  schoolName?: string;
  schoolCode?: string;
  municipality?: string;
  directorName?: string;
  masp?: string;
  loginTime: string;
  token?: string;
  assignedSchoolIds?: string[];
}

export type User = UserSession;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private static activeSession: UserSession | null = null;

  static getActiveSession(): UserSession | null {
    return AuthService.activeSession;
  }

  static getAuthToken(): string | null {
    return AuthService.activeSession?.token || null;
  }

  static getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = AuthService.getAuthToken();
    return {
      ...(extra || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  private readonly vacationService = inject(VacationService);

  readonly currentUser = signal<UserSession | null>(null);
  readonly needsSetup = signal<boolean>(false);
  readonly supabaseEnabled = signal<boolean>(false);
  readonly oauthError = signal<string | null>(null);
  readonly isCompletingOAuth = signal<boolean>(false);
  readonly isCheckingAuth = signal<boolean>(false);
  readonly taxadores = signal<TaxadorAssignment[]>([]);

  readonly currentSession = computed(() => this.currentUser());
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  readonly isAdmin = computed(() => {
    const role = this.currentUser()?.role;
    return role === 'ADMIN' || role === 'ADMIN_TI';
  });

  readonly isTaxador = computed(() => {
    const role = this.currentUser()?.role;
    return role === 'TAXADOR' || role === 'DIPE_ADMIN' || role === 'ADMIN' || role === 'ADMIN_TI';
  });

  readonly isEscola = computed(() => {
    const role = this.currentUser()?.role;
    return role === 'ESCOLA' || role === 'ESCOLA_DIRECAO';
  });

  readonly isDipeAdmin = computed(() => this.isTaxador());
  readonly isAdminTi = computed(() => this.isAdmin());
  readonly isEscolaDirecao = computed(() => this.isEscola());

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('sgef_crg_auth_session_v2');
        localStorage.removeItem('sgef_crg_taxadores_v1');
      } catch {
        // Ignora indisponibilidade de storage
      }
      if (typeof fetch === 'function') {
        this.handleOAuthCallbackHashIfPresent();
        void this.checkAuthStatus();
      }
    }
  }

  private async parseJsonResponse<T>(res: Response): Promise<T> {
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!contentType.toLowerCase().includes('application/json')) {
      const trimmed = text.trimStart();
      if (trimmed.startsWith('<')) {
        throw new Error(
          `O servidor retornou uma página HTML em vez de JSON (HTTP ${res.status}). Verifique se o backend da API está ativo e tente novamente.`
        );
      }
      throw new Error(
        `Resposta inesperada do servidor (HTTP ${res.status}). Tente novamente em alguns instantes.`
      );
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(
        `Não foi possível interpretar a resposta JSON do servidor (HTTP ${res.status}).`
      );
    }
  }

  async checkAuthStatus(): Promise<void> {
    if (typeof fetch !== 'function') return;
    this.isCheckingAuth.set(true);
    try {
      const res = await fetch('/api/auth/status', {
        headers: AuthService.getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = await this.parseJsonResponse<{
        needsSetup?: boolean;
        supabaseEnabled?: boolean;
        authenticated?: boolean;
        user?: UserSession | null;
      }>(res);
      this.needsSetup.set(Boolean(data.needsSetup));
      this.supabaseEnabled.set(Boolean(data.supabaseEnabled));
      if (data.authenticated && data.user) {
        const currentToken = AuthService.getAuthToken() || undefined;
        const nextSession: UserSession = { ...data.user, token: currentToken };
        AuthService.activeSession = nextSession;
        this.currentUser.set(nextSession);
      } else if (!data.authenticated && AuthService.activeSession) {
        AuthService.activeSession = null;
        this.currentUser.set(null);
      }
    } catch {
      // Ambiente offline ou inicialização de testes
    } finally {
      this.isCheckingAuth.set(false);
    }
  }

  async completeInitialSetup(params: {
    password: string;
    adminEmail?: string;
    adminName?: string;
  }): Promise<UserSession> {
    const res = await fetch('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await this.parseJsonResponse<{
      success?: boolean;
      message?: string;
      user?: UserSession;
      token?: string;
    }>(res);

    if (!res.ok || !data.success || !data.user || !data.token) {
      throw new Error(data.message || 'Falha ao concluir a configuração inicial do SGEF.');
    }

    const session: UserSession = {
      ...data.user,
      token: data.token,
    };

    this.needsSetup.set(false);
    AuthService.activeSession = session;
    this.currentUser.set(session);

    if (this.isAdmin()) {
      void this.loadTaxadores();
    }

    this.vacationService.showToast(
      `Ambiente SGEF ativado com sucesso! Bem-vindo(a), ${session.name}.`,
      'success'
    );
    return session;
  }

  async loginWithCredentials(
    emailInput: string,
    passwordInput: string,
    schoolIdInput?: string
  ): Promise<UserSession> {
    const email = emailInput.trim().toLowerCase();
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: passwordInput,
        schoolId: schoolIdInput || undefined,
      }),
    });

    const data = await this.parseJsonResponse<{
      success?: boolean;
      message?: string;
      user?: UserSession;
      token?: string;
    }>(res);

    if (!res.ok || !data.success || !data.user || !data.token) {
      if (res.status === 503) {
        this.needsSetup.set(true);
      }
      throw new Error(data.message || 'Credenciais inválidas ou acesso não autorizado.');
    }

    const session: UserSession = {
      ...data.user,
      token: data.token,
    };

    return this.applyAuthenticatedSession(session);
  }

  private applyAuthenticatedSession(session: UserSession): UserSession {
    AuthService.activeSession = session;
    this.oauthError.set(null);
    this.currentUser.set(session);

    if (session.schoolId && (session.role === 'ESCOLA' || session.role === 'ESCOLA_DIRECAO')) {
      this.vacationService.setSchool(session.schoolId);
    } else if (session.assignedSchoolIds && session.assignedSchoolIds.length > 0) {
      this.vacationService.setSchool(session.assignedSchoolIds[0]);
    } else {
      void this.vacationService.reloadCurrentSchoolFromServer();
    }

    if (this.isAdmin()) {
      void this.loadTaxadores();
    }

    this.vacationService.showToast(
      `Autenticado com sucesso: ${session.name} (${session.roleLabel})`,
      'success'
    );
    return session;
  }

  private handleOAuthCallbackHashIfPresent(): void {
    const rawHash = window.location.hash;
    if (!rawHash || rawHash.length < 2) return;

    const params = new URLSearchParams(rawHash.slice(1));
    const accessToken = params.get('access_token');
    const errorDescription = params.get('error_description') || params.get('error');

    if (!accessToken && !errorDescription) return;

    // Remove imediatamente o fragmento com token da URL e do histórico do navegador
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // Ignora erro caso history não esteja disponível
    }

    if (errorDescription) {
      const safeMsg = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
      this.oauthError.set(`Falha ao concluir login com Google: ${safeMsg}`);
      return;
    }

    if (accessToken) {
      void this.completeSupabaseOAuth(accessToken);
    }
  }

  async completeSupabaseOAuth(accessToken: string, schoolIdInput?: string): Promise<UserSession | null> {
    this.isCompletingOAuth.set(true);
    this.oauthError.set(null);
    try {
      const res = await fetch('/api/auth/supabase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken,
          schoolId: schoolIdInput || undefined,
        }),
      });

      const data = await this.parseJsonResponse<{
        success?: boolean;
        message?: string;
        user?: UserSession;
        token?: string;
      }>(res);

      if (!res.ok || !data.success || !data.user || !data.token) {
        const msg =
          data.message ||
          'Seu e-mail Google não pôde ser autenticado ou não está pré-cadastrado no SGEF.';
        this.oauthError.set(msg);
        this.vacationService.showToast(msg, 'error');
        return null;
      }

      return this.applyAuthenticatedSession({
        ...data.user,
        token: data.token,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao validar autenticação Google no servidor.';
      this.oauthError.set(msg);
      this.vacationService.showToast(msg, 'error');
      return null;
    } finally {
      this.isCompletingOAuth.set(false);
    }
  }

  async signInWithGoogleViaSupabase(): Promise<void> {
    this.oauthError.set(null);
    const configRes = await fetch('/api/auth/supabase/config');
    const config = await this.parseJsonResponse<{
      enabled?: boolean;
      url?: string | null;
      anonKey?: string | null;
    }>(configRes);

    if (!configRes.ok || !config.enabled || !config.url || !config.anonKey) {
      this.supabaseEnabled.set(false);
      throw new Error(
        'O login com Google (Supabase) ainda não está configurado neste ambiente. Defina SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis de ambiente do Render e ative o provedor Google no Supabase.'
      );
    }

    this.supabaseEnabled.set(true);
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: 'implicit',
      },
    });

    const redirectTo = `${window.location.origin}/`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      throw new Error(error.message || 'Não foi possível iniciar o login com Google.');
    }
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await this.parseJsonResponse<{ success?: boolean; message?: string }>(res);
    const success = Boolean(res.ok && data.success);
    const message =
      data.message ||
      (success
        ? 'Senha institucional alterada com sucesso.'
        : 'Não foi possível alterar a senha institucional.');

    this.vacationService.showToast(message, success ? 'success' : 'error');
    return { success, message };
  }

  async loadTaxadores(): Promise<void> {
    if (!this.isAdmin() || typeof fetch !== 'function') return;
    try {
      const res = await fetch('/api/admin/taxadores', {
        headers: AuthService.getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = await this.parseJsonResponse<{ success?: boolean; data?: TaxadorAssignment[] }>(res);
      if (data.success && Array.isArray(data.data)) {
        this.taxadores.set(data.data);
      }
    } catch {
      // Ignora erro transitório
    }
  }

  async addTaxador(
    taxador: Omit<TaxadorAssignment, 'id'> & { initialPassword?: string }
  ): Promise<boolean> {
    try {
      const res = await fetch('/api/admin/taxadores', {
        method: 'POST',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(taxador),
      });
      const data = await this.parseJsonResponse<{
        success?: boolean;
        message?: string;
        data?: TaxadorAssignment;
      }>(res);
      if (!res.ok || !data.success || !data.data) {
        this.vacationService.showToast(data.message || 'Erro ao cadastrar taxador.', 'error');
        return false;
      }
      this.taxadores.update((prev) => [...prev, data.data!]);
      this.vacationService.showToast(
        `Taxador(a) ${data.data.name} cadastrado(a) com sucesso!`,
        'success'
      );
      return true;
    } catch {
      this.vacationService.showToast('Falha de comunicação ao cadastrar taxador.', 'error');
      return false;
    }
  }

  async updateTaxador(updated: TaxadorAssignment): Promise<boolean> {
    try {
      const res = await fetch(`/api/admin/taxadores/${encodeURIComponent(updated.id)}`, {
        method: 'PUT',
        headers: AuthService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updated),
      });
      const data = await this.parseJsonResponse<{
        success?: boolean;
        message?: string;
        data?: TaxadorAssignment;
      }>(res);
      if (!res.ok || !data.success || !data.data) {
        this.vacationService.showToast(data.message || 'Erro ao atualizar taxador.', 'error');
        return false;
      }
      this.taxadores.update((prev) =>
        prev.map((t) => (t.id === updated.id ? data.data! : t))
      );
      this.vacationService.showToast(`Dados de ${data.data.name} atualizados.`, 'success');
      return true;
    } catch {
      this.vacationService.showToast('Falha de comunicação ao atualizar taxador.', 'error');
      return false;
    }
  }

  async deleteTaxador(id: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/admin/taxadores/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: AuthService.getAuthHeaders(),
      });
      if (!res.ok) {
        this.vacationService.showToast('Não foi possível remover o taxador.', 'error');
        return false;
      }
      this.taxadores.update((prev) => prev.filter((t) => t.id !== id));
      this.vacationService.showToast('Taxador removido do sistema.', 'info');
      return true;
    } catch {
      this.vacationService.showToast('Falha de comunicação ao remover taxador.', 'error');
      return false;
    }
  }

  /**
   * Orientação institucional para redefinição de credenciais
   */
  async requestPasswordRecovery(
    emailInput: string
  ): Promise<{ success: boolean; message: string; maskedEmail: string }> {
    const email = emailInput.trim().toLowerCase();
    const [userPart = '', domain = 'educacao.mg.gov.br'] = email.split('@');
    const maskedUser =
      userPart.length > 2 ? `${userPart[0]}***${userPart[userPart.length - 1]}` : `${userPart}***`;
    const maskedEmail = `${maskedUser}@${domain}`;

    return {
      success: true,
      maskedEmail,
      message: `As redefinições de senha para ${maskedEmail} devem ser solicitadas diretamente à administração do SGEF / DIPE Carangola pelo e-mail institucional sre.carangola.dipe@educacao.mg.gov.br.`,
    };
  }

  logout(): void {
    const name = this.currentUser()?.name;
    const token = AuthService.activeSession?.token;

    AuthService.activeSession = null;
    this.currentUser.set(null);
    this.oauthError.set(null);
    this.taxadores.set([]);

    if (typeof window !== 'undefined') {
      this.vacationService.clearSensitiveMemory();
    }

    if (token && typeof fetch === 'function') {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }

    if (name) {
      this.vacationService.showToast(`Sessão finalizada (${name}). Até logo!`, 'info');
    }
  }
}

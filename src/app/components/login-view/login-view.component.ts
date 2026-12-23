import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../services/auth';
import { VacationService } from '../../services/vacation';
import { ThemeService } from '../../services/theme';

@Component({
  selector: 'app-login-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './login-view.component.html',
})
export class LoginViewComponent {
  readonly authService = inject(AuthService);
  readonly vacationService = inject(VacationService);
  readonly themeService = inject(ThemeService);

  readonly showPassword = signal(false);
  readonly showSetupPassword = signal(false);
  readonly loginStep = signal<'email' | 'password'>('email');
  readonly isSubmitting = signal(false);
  readonly isStartingGoogle = signal(false);
  readonly isSettingUp = signal(false);
  readonly isRecovering = signal(false);
  readonly isForgotModalOpen = signal(false);
  readonly recoverySuccessMessage = signal<string | null>(null);
  readonly loginError = signal<string | null>(null);
  readonly googleNotice = signal<string | null>(null);
  readonly setupError = signal<string | null>(null);

  readonly loginForm = new FormGroup({
    email: new FormControl('', [
      Validators.required,
      Validators.email,
    ]),
    password: new FormControl('', [
      Validators.required,
      Validators.minLength(8),
    ]),
    schoolId: new FormControl(''),
  });

  readonly setupForm = new FormGroup({
    adminName: new FormControl('Administrador SGEF / SRE Carangola', [
      Validators.required,
      Validators.minLength(3),
    ]),
    adminEmail: new FormControl('admin.sgef@educacao.mg.gov.br', [
      Validators.required,
      Validators.email,
    ]),
    password: new FormControl('', [
      Validators.required,
      Validators.minLength(8),
    ]),
    confirmPassword: new FormControl('', [
      Validators.required,
      Validators.minLength(8),
    ]),
  });

  readonly forgotForm = new FormGroup({
    recoveryEmail: new FormControl('', [
      Validators.required,
      Validators.email,
    ]),
  });

  readonly emailValue = signal('');
  readonly schoolIdValue = signal('');

  readonly isInstitutionalEmail = computed(() => {
    const email = this.emailValue().trim();
    return email.toLowerCase().endsWith('@educacao.mg.gov.br');
  });

  readonly selectedSchoolPreview = computed(() => {
    const currentSchoolId = this.schoolIdValue();
    if (!currentSchoolId) return null;
    return this.vacationService.allSchools().find((s) => s.id === currentSchoolId) || null;
  });

  constructor() {
    this.loginForm.controls.email.valueChanges.subscribe((email) => {
      this.emailValue.set(email || '');
      if (this.loginError()) {
        this.loginError.set(null);
      }
      if (this.googleNotice()) {
        this.googleNotice.set(null);
      }
    });

    this.loginForm.controls.schoolId.valueChanges.subscribe((schId) => {
      this.schoolIdValue.set(schId || '');
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  toggleSetupPasswordVisibility(): void {
    this.showSetupPassword.update((v) => !v);
  }

  isEmailInvalid(): boolean {
    const ctrl = this.loginForm.controls.email;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  isPasswordInvalid(): boolean {
    const ctrl = this.loginForm.controls.password;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  onContinueWithEmail(): void {
    this.loginError.set(null);
    this.googleNotice.set(null);
    const emailCtrl = this.loginForm.controls.email;
    emailCtrl.markAsTouched();
    emailCtrl.markAsDirty();
    if (emailCtrl.invalid) {
      return;
    }
    this.loginStep.set('password');
  }

  onBackToEmailStep(): void {
    this.loginError.set(null);
    this.loginStep.set('email');
  }

  async onGoogleSignInClick(): Promise<void> {
    this.loginError.set(null);
    this.googleNotice.set(null);
    this.authService.oauthError.set(null);

    if (!this.authService.supabaseEnabled()) {
      this.googleNotice.set(
        'Para ativar o login com Google, configure SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis de ambiente do Render e habilite o provedor Google no painel do Supabase. Enquanto isso, acesse com seu e-mail pré-cadastrado e senha acima.'
      );
      return;
    }

    this.isStartingGoogle.set(true);
    try {
      await this.authService.signInWithGoogleViaSupabase();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o login com Google.';
      this.googleNotice.set(msg);
      this.vacationService.showToast(msg, 'error');
    } finally {
      this.isStartingGoogle.set(false);
    }
  }

  async onSubmitSetup(): Promise<void> {
    this.setupError.set(null);
    if (this.setupForm.invalid) {
      this.setupForm.markAllAsTouched();
      return;
    }

    const { adminName, adminEmail, password, confirmPassword } = this.setupForm.getRawValue();
    if (!password || password !== confirmPassword) {
      this.setupError.set('A confirmação da senha não confere com a senha informada.');
      return;
    }

    this.isSettingUp.set(true);
    try {
      await this.authService.completeInitialSetup({
        password,
        adminEmail: adminEmail || undefined,
        adminName: adminName || undefined,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a configuração inicial.';
      this.setupError.set(msg);
      this.vacationService.showToast(msg, 'error');
    } finally {
      this.isSettingUp.set(false);
    }
  }

  async onSubmitLogin(): Promise<void> {
    this.loginError.set(null);
    if (this.loginStep() === 'email') {
      this.onContinueWithEmail();
      return;
    }

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { email, password, schoolId } = this.loginForm.getRawValue();
    if (!email || !password) return;

    this.isSubmitting.set(true);
    try {
      await this.authService.loginWithCredentials(
        email,
        password,
        schoolId || undefined
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao autenticar. Verifique suas credenciais.';
      this.loginError.set(msg);
      this.vacationService.showToast(msg, 'error');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  openForgotPasswordModal(): void {
    const currentEmail = this.loginForm.controls.email.value || '';
    this.forgotForm.controls.recoveryEmail.setValue(currentEmail);
    this.recoverySuccessMessage.set(null);
    this.isForgotModalOpen.set(true);
  }

  closeForgotPasswordModal(): void {
    this.isForgotModalOpen.set(false);
    this.recoverySuccessMessage.set(null);
  }

  async onSubmitForgotPassword(): Promise<void> {
    if (this.forgotForm.invalid) {
      this.forgotForm.markAllAsTouched();
      return;
    }

    const email = this.forgotForm.controls.recoveryEmail.value;
    if (!email) return;

    this.isRecovering.set(true);
    try {
      const result = await this.authService.requestPasswordRecovery(email);
      this.recoverySuccessMessage.set(result.message);
    } catch {
      this.vacationService.showToast('Erro ao processar solicitação de recuperação.', 'error');
    } finally {
      this.isRecovering.set(false);
    }
  }
}

// Retrocompatibilidade de exportação
export { LoginViewComponent as LoginView };

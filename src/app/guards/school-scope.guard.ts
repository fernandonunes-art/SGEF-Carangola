import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';

/**
 * Functional Route Guard para isolamento estrito de contexto por Unidade Escolar (RBAC / Tenant Guard).
 * Opera em fail-closed: se houver dúvida de vínculo ou registro ausente para o perfil restrito, bloqueia a rota.
 */
export const schoolScopeGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const vacationService = inject(VacationService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/']);
  }

  const session = authService.currentUser();
  if (!session) {
    return router.createUrlTree(['/']);
  }

  const paramSchoolId = route.params['schoolId'] as string | undefined;
  const paramScheduleId = route.params['scheduleId'] as string | undefined;

  if (session.role === 'ESCOLA' || session.role === 'ESCOLA_DIRECAO') {
    if (!session.schoolId) {
      vacationService.showToast(
        'Acesso negado: sua conta não possui unidade escolar vinculada.',
        'error'
      );
      return router.createUrlTree(['/']);
    }

    if (paramSchoolId && paramSchoolId !== session.schoolId) {
      vacationService.showToast(
        'Acesso negado: o perfil Direção Escolar não pode alternar para outra unidade pela URL. Encerre a sessão para trocar de escola.',
        'error'
      );
      return router.createUrlTree(['/']);
    }

    if (paramScheduleId) {
      const targetSchedule = vacationService.schedules().find((s) => s.id === paramScheduleId);
      if (!targetSchedule || targetSchedule.schoolId !== session.schoolId) {
        vacationService.showToast(
          'Acesso negado: escala não encontrada ou vinculada a outra unidade escolar.',
          'error'
        );
        return router.createUrlTree(['/']);
      }
    }
  } else if (session.role === 'TAXADOR' || session.role === 'DIPE_ADMIN') {
    const allowed = session.assignedSchoolIds;
    if (allowed && allowed.length > 0) {
      if (paramSchoolId && !allowed.includes(paramSchoolId)) {
        vacationService.showToast(
          'Acesso negado: unidade escolar fora das atribuições deste taxador.',
          'error'
        );
        return router.createUrlTree(['/']);
      }
      if (paramScheduleId) {
        const targetSchedule = vacationService.schedules().find((s) => s.id === paramScheduleId);
        if (!targetSchedule || !allowed.includes(targetSchedule.schoolId)) {
          vacationService.showToast(
            'Acesso negado: escala fora das atribuições deste taxador.',
            'error'
          );
          return router.createUrlTree(['/']);
        }
      }
    }
  }

  return true;
};

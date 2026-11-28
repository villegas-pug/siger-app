// Guards de ruta: sesión, cambio de contraseña pendiente, módulo permitido y administrador.
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ModuleKey } from '../../domain/models/access.model';
import { ToastService } from '../ui/toast.service';
import { SessionService } from './session.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (!session.session()) await session.restore();
  if (!session.session()) return router.createUrlTree(['/login'], { queryParams: { next: state.url } });
  if (session.mustChangePassword() && !state.url.startsWith('/cuenta')) return router.createUrlTree(['/cuenta/cambiar-password']);
  return true;
};

export function moduleGuard(key: ModuleKey): CanActivateFn {
  return () => {
    const session = inject(SessionService);
    if (session.can(key)) return true;
    inject(ToastService).error('Acceso denegado: su perfil no tiene permiso para este módulo.');
    return inject(Router).createUrlTree([session.home()]);
  };
}

export const adminGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  if (session.isAdmin()) return true;
  inject(ToastService).error('Solo el Administrador puede gestionar usuarios.');
  return inject(Router).createUrlTree([session.home()]);
};

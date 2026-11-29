import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthenticationService } from '../services/authentication';

export const authGuard: CanActivateChildFn = () => {
  const router = inject(Router);
  return inject(AuthenticationService)
    .checkSession()
    .pipe(map((isAuthenticated) => isAuthenticated || router.createUrlTree(['/login'])));
};

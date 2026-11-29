/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/** App pages need a valid session; otherwise the sign-in page, and back here afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { next: state.url } });
};

/** Someone with a temporary PIN can only open Change PIN. */
export const pinChangedGuard: CanActivateChildFn = (_route, state) => {
  const auth = inject(AuthService);
  if (!auth.user()?.mustChangePin || state.url.startsWith('/portal/change-pin')) return true;
  return inject(Router).createUrlTree(['/portal/change-pin']);
};

/** Pages behind a menu: data.menu (or any of data.menus) must be in my menu access; otherwise home. */
export const menuGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const codes = (route.data['menus'] as string[] | undefined) ?? [route.data['menu'] as string];
  return auth.ensureAccess().pipe(map(() => codes.some((c) => auth.can(c)) || router.createUrlTree(['/portal/home'])));
};

/** Already signed in: skip the sign-in page. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.isLoggedIn() || inject(Router).createUrlTree(['/portal']);
};

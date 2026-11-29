/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { CompanyService } from './company.service';
import { API_BASE } from './portal.config';

/**
 * Adds "Authorization: asd <token>" and the active company (X-Brand-Id) to backend calls, and takes the person to the
 * sign-in page when the backend rejects the token.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE)) return next(req);
  const auth = inject(AuthService);
  const company = inject(CompanyService);
  const token = auth.token();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `asd ${token}`;
  const brand = company.activeId();
  if (brand && !req.headers.has('X-Brand-Id')) headers['X-Brand-Id'] = String(brand);
  return next(req.clone({ setHeaders: headers })).pipe(
    catchError((err: unknown) => {
      if (token && err instanceof HttpErrorResponse && err.status === 401) auth.expireNow();
      return throwError(() => err);
    }),
  );
};

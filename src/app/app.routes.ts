/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    // the product's public page, with Request demo / Sign in
    path: '',
    pathMatch: 'full',
    title: 'Ledgiq · Smarter Business. Simplified Accounting.',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  // the app itself: its own chunks, so the landing page never loads it
  { path: 'login', loadChildren: () => import('./portal/portal.routes').then((m) => m.LOGIN_ROUTES) },
  { path: 'portal', loadChildren: () => import('./portal/portal.routes').then((m) => m.PORTAL_ROUTES) },
  { path: '**', redirectTo: '' },
];

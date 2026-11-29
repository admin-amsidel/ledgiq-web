/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';
import { authGuard, guestGuard, menuGuard, pinChangedGuard } from './portal.guards';
import { providePortalUi } from './portal-ui';

/** Home: the dashboard for those who have it, else the first page they may open. */
const homeRedirect: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureAccess().pipe(
    map(() => router.createUrlTree([auth.can('DASHBOARD') ? '/portal/dashboard' : (auth.pages()[0]?.path ?? '/portal/change-pin')])),
    catchError(() => of(router.createUrlTree(['/portal/change-pin']))),
  );
};

const page = (path: string, menu: string | string[], title: string, load: () => Promise<unknown>) => ({
  path,
  title: `${title} · Ledgiq`,
  canActivate: [menuGuard],
  data: Array.isArray(menu) ? { menus: menu } : { menu },
  loadComponent: load as never,
});

export const LOGIN_ROUTES: Routes = [
  {
    path: '',
    title: 'Sign in · Ledgiq',
    canActivate: [guestGuard],
    providers: [providePortalUi()],
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
];

const VOUCHER_MENUS = ['VCH_SALES', 'VCH_PURCHASE', 'VCH_RECEIPT', 'VCH_PAYMENT', 'VCH_JOURNAL', 'VCH_CONTRA', 'VCH_CREDIT_NOTE', 'VCH_DEBIT_NOTE', 'VCH_QUOTATION'];

export const PORTAL_ROUTES: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [pinChangedGuard],
    providers: [providePortalUi()],
    loadComponent: () => import('./shell/portal-shell').then((m) => m.PortalShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      { path: 'home', canActivate: [homeRedirect], children: [] },
      { path: 'change-pin', title: 'Change PIN · Ledgiq', loadComponent: () => import('./pages/change-pin').then((m) => m.ChangePin) },
      page('dashboard', 'DASHBOARD', 'Dashboard', () => import('./dashboard/dashboard').then((m) => m.DashboardPage)),

      page('masters/ledgers', 'LEDGERS', 'Ledgers', () => import('./masters/ledgers').then((m) => m.LedgersPage)),
      page('masters/groups', 'GROUPS', 'Account groups', () => import('./masters/groups').then((m) => m.GroupsPage)),
      page('masters/items', 'ITEMS', 'Items', () => import('./masters/items').then((m) => m.ItemsPage)),
      page('masters/units', 'UNITS', 'Units', () => import('./masters/units').then((m) => m.UnitsPage)),

      page('vouchers', ['DAY_BOOK'], 'Day book', () => import('./vouchers/day-book').then((m) => m.DayBook)),
      page('vouchers/new/:type', VOUCHER_MENUS, 'New entry', () => import('./vouchers/voucher-entry').then((m) => m.VoucherEntry)),
      page('vouchers/:id/edit', VOUCHER_MENUS, 'Change entry', () => import('./vouchers/voucher-entry').then((m) => m.VoucherEntry)),
      page('vouchers/:id', ['DAY_BOOK', 'LEDGER_REPORT', ...VOUCHER_MENUS], 'Entry', () => import('./vouchers/voucher-view').then((m) => m.VoucherViewPage)),

      page('reports/trial-balance', 'TRIAL_BALANCE', 'Trial balance', () => import('./reports/trial-balance').then((m) => m.TrialBalancePage)),
      page('reports/profit-loss', 'PROFIT_LOSS', 'Profit & loss', () => import('./reports/profit-loss').then((m) => m.ProfitLossPage)),
      page('reports/balance-sheet', 'BALANCE_SHEET', 'Balance sheet', () => import('./reports/balance-sheet').then((m) => m.BalanceSheetPage)),
      page('reports/ledger', ['LEDGER_REPORT', 'OUTSTANDING'], 'Ledger statement', () => import('./reports/ledger-statement').then((m) => m.LedgerStatementPage)),
      page('reports/stock', 'STOCK_SUMMARY', 'Stock summary', () => import('./reports/stock-summary').then((m) => m.StockSummaryPage)),
      page('reports/outstanding', 'OUTSTANDING', 'Money to collect & pay', () => import('./reports/outstanding').then((m) => m.OutstandingPage)),
      page('reports/gst', 'GST_SUMMARY', 'GST summary', () => import('./reports/gst-summary').then((m) => m.GstSummaryPage)),

      page('admin/companies', 'COMPANIES', 'Companies', () => import('./admin/companies').then((m) => m.CompaniesPage)),
      page('admin/users', 'USERS', 'Users', () => import('./admin/users').then((m) => m.UsersPage)),
      page('admin/menu-access', 'MENU_ACCESS', 'Menu access', () => import('./admin/menu-access').then((m) => m.MenuAccessPage)),
      page('admin/audit', 'AUDIT_LOG', 'Edit log', () => import('./admin/audit-log').then((m) => m.AuditLogPage)),
    ],
  },
];

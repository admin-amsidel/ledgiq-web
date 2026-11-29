/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AuditEntry, BalanceSheet, Brand, Dashboard, Group, GstSummary, Item, Ledger, LedgerStatement, MenuDef, Outstanding,
  ProfitLoss, StockSummary, TrialBalance, Unit, User, Voucher, VoucherClass, VoucherRequest, VoucherSummary,
} from './models';
import { API_BASE } from './portal.config';

/** Every ledgiq-backend call the pages make, typed. The active company goes along as X-Brand-Id (auth.interceptor.ts). */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/api`;

  // masters
  groups = () => this.http.get<Group[]>(`${this.base}/groups`);
  saveGroup = (g: { name: string; parentId: number }, id?: number) =>
    id ? this.http.put<Group>(`${this.base}/groups/${id}`, g) : this.http.post<Group>(`${this.base}/groups`, g);
  deleteGroup = (id: number) => this.http.delete<void>(`${this.base}/groups/${id}`);

  ledgers = () => this.http.get<Ledger[]>(`${this.base}/ledgers`);
  saveLedger = (l: Partial<Ledger>, id?: number) =>
    id ? this.http.put<Ledger>(`${this.base}/ledgers/${id}`, l) : this.http.post<Ledger>(`${this.base}/ledgers`, l);
  deleteLedger = (id: number) => this.http.delete<void>(`${this.base}/ledgers/${id}`);

  units = () => this.http.get<Unit[]>(`${this.base}/units`);
  saveUnit = (u: Partial<Unit>, id?: number) =>
    id ? this.http.put<Unit>(`${this.base}/units/${id}`, u) : this.http.post<Unit>(`${this.base}/units`, u);
  deleteUnit = (id: number) => this.http.delete<void>(`${this.base}/units/${id}`);

  items = () => this.http.get<Item[]>(`${this.base}/items`);
  saveItem = (i: Partial<Item>, id?: number) =>
    id ? this.http.put<Item>(`${this.base}/items/${id}`, i) : this.http.post<Item>(`${this.base}/items`, i);
  deleteItem = (id: number) => this.http.delete<void>(`${this.base}/items/${id}`);

  // vouchers
  vouchers = (from: string, to: string, type?: VoucherClass | null) => {
    let params = new HttpParams().set('from', from).set('to', to);
    if (type) params = params.set('type', type);
    return this.http.get<VoucherSummary[]>(`${this.base}/vouchers`, { params });
  };
  voucher = (id: number) => this.http.get<Voucher>(`${this.base}/vouchers/${id}`);
  saveVoucher = (v: VoucherRequest, id?: number) =>
    id ? this.http.put<Voucher>(`${this.base}/vouchers/${id}`, v) : this.http.post<Voucher>(`${this.base}/vouchers`, v);
  cancelVoucher = (id: number) => this.http.post<Voucher>(`${this.base}/vouchers/${id}/cancel`, {});

  // reports
  dashboard = () => this.http.get<Dashboard>(`${this.base}/reports/dashboard`);
  trialBalance = (asOf: string) => this.http.get<TrialBalance>(`${this.base}/reports/trial-balance`, { params: { asOf } });
  profitLoss = (from: string, to: string) => this.http.get<ProfitLoss>(`${this.base}/reports/profit-loss`, { params: { from, to } });
  balanceSheet = (asOf: string) => this.http.get<BalanceSheet>(`${this.base}/reports/balance-sheet`, { params: { asOf } });
  ledgerStatement = (id: number, from: string, to: string) =>
    this.http.get<LedgerStatement>(`${this.base}/reports/ledger/${id}`, { params: { from, to } });
  stock = (from: string, to: string) => this.http.get<StockSummary>(`${this.base}/reports/stock`, { params: { from, to } });
  outstanding = (asOf: string) => this.http.get<Outstanding>(`${this.base}/reports/outstanding`, { params: { asOf } });
  gst = (from: string, to: string) => this.http.get<GstSummary>(`${this.base}/reports/gst`, { params: { from, to } });

  // administration
  brands = () => this.http.get<Brand[]>(`${this.base}/brands`);
  saveBrand = (b: Partial<Brand>, id?: number) =>
    id ? this.http.put<Brand>(`${this.base}/brands/${id}`, b) : this.http.post<Brand>(`${this.base}/brands`, b);
  brandLogo = (id: number) => this.http.get<{ dataUrl: string | null }>(`${this.base}/brands/${id}/logo`);
  /** A data URL sets the logo; null removes it. */
  saveBrandLogo = (id: number, dataUrl: string | null) => this.http.put<Brand>(`${this.base}/brands/${id}/logo`, { dataUrl: dataUrl ?? '' });
  users = () => this.http.get<User[]>(`${this.base}/users`);
  saveUser = (u: Partial<User> & { pin?: string }, id?: number) =>
    id ? this.http.put<User>(`${this.base}/users/${id}`, u) : this.http.post<User>(`${this.base}/users`, u);
  resetPin = (id: number, newPin: string) => this.http.post<void>(`${this.base}/users/${id}/reset-pin`, { newPin });
  menuDefs = () => this.http.get<MenuDef[]>(`${this.base}/menu-access/menus`);
  ticks = (type: 'USER' | 'ROLE', key: string) =>
    this.http.get<{ checkpoints: string[] }>(`${this.base}/menu-access/${type}/${encodeURIComponent(key)}`);
  saveTicks = (type: 'USER' | 'ROLE', key: string, checkpoints: string[]): Observable<{ checkpoints: string[] }> =>
    this.http.put<{ checkpoints: string[] }>(`${this.base}/menu-access/${type}/${encodeURIComponent(key)}`, { subjectType: type, subjectKey: key, checkpoints });
  audit = () => this.http.get<AuditEntry[]>(`${this.base}/audit`);
}

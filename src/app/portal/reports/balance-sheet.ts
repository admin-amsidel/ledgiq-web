/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DayPipe, fyStart, MoneyPipe, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { BalanceSheet } from '../models';
import { SectionsTable } from './statement-sections';

/** What the business owes (liabilities, with the profit so far) and owns (assets, with closing stock) on a date. */
@Component({
  selector: 'app-balance-sheet',
  imports: [FormsModule, ButtonModule, InputTextModule, MoneyPipe, DayPipe, SectionsTable],
  template: `
    <div class="p-head"><div><h1>Balance sheet</h1><p>Both sides always agree; a difference means opening balances need a look.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="bs-on">As on</label><input pInputText id="bs-on" type="date" [(ngModel)]="asOf" (change)="load()" /></div>
        <span class="grow"></span><p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (bs(); as bs) {
        <div class="report-head"><h2>{{ company.active()?.name }}</h2><p>Balance sheet as on {{ bs.asOf | day }}</p></div>
        <div class="two-col">
          <div><h3>Liabilities</h3>
            <app-sections [sections]="bs.liabilities" [after]="liabExtra()" (ledger)="open($event)" /></div>
          <div><h3>Assets</h3>
            <app-sections [sections]="bs.assets" [after]="assetExtra()" (ledger)="open($event)" /></div>
        </div>
        <table class="tbl totals"><tfoot><tr><td>Total liabilities ₹{{ bs.totalLiabilities | money }}</td>
          <td class="num">Total assets ₹{{ bs.totalAssets | money }}</td></tr></tfoot></table>
      }
    </section>
  `,
  styles: `.totals { margin-top: 0; }`,
})
export class BalanceSheetPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  protected asOf = today();
  protected readonly bs = signal<BalanceSheet | null>(null);
  protected readonly error = signal('');

  protected readonly liabExtra = computed(() => {
    const b = this.bs();
    if (!b) return [];
    const out = [{ name: b.profit < 0 ? 'Profit & loss (loss so far)' : 'Profit & loss (profit so far)', amount: b.profit, strong: true }];
    if (b.openingDifference > 0) out.push({ name: 'Difference in opening balances', amount: b.openingDifference, strong: false });
    return out;
  });
  protected readonly assetExtra = computed(() => {
    const b = this.bs();
    if (!b) return [];
    const out = [{ name: 'Closing stock', amount: b.closingStock, strong: false }];
    if (b.openingDifference < 0) out.push({ name: 'Difference in opening balances', amount: -b.openingDifference, strong: false });
    return out;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.balanceSheet(this.asOf).subscribe({ next: (b) => this.bs.set(b), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected open(ledger: number): void {
    const from = fyStart(new Date(this.asOf), this.company.active()?.fyStartMonth ?? 4);
    this.router.navigate(['/portal/reports/ledger'], { queryParams: { ledger, from, to: this.asOf } });
  }

  protected print(): void {
    printAs(`Balance sheet as on ${this.asOf}`);
  }
}

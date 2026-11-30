/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DayPipe, downloadCsv, fyStart, MoneyPipe, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { TrialBalance } from '../models';

/** Every ledger's balance on a date, grouped under its primary group; a click opens the ledger's statement. */
@Component({
  selector: 'app-trial-balance',
  imports: [FormsModule, ButtonModule, InputTextModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head"><div><h1>Trial balance</h1><p>Debits must equal credits. Click a ledger to see its entries.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="tb-on">As on</label><input pInputText id="tb-on" type="date" [(ngModel)]="asOf" (change)="load()" /></div>
        <span class="grow"></span>
        <p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (tb(); as tb) {
        <div class="report-head"><h2>{{ company.active()?.name }}</h2><p>Trial balance as on {{ tb.asOf | day }}</p></div>
        <table class="tbl">
          <thead><tr><th>Particulars</th><th class="num">Debit (₹)</th><th class="num">Credit (₹)</th></tr></thead>
          <tbody>
            @for (g of grouped(); track g.name) {
              <tr class="group"><td>{{ g.name }}</td><td class="num">{{ g.dr | money }}</td><td class="num">{{ g.cr | money }}</td></tr>
              @for (r of g.rows; track r.ledgerId) {
                <tr class="sub" [class.row-link]="r.ledgerId" [attr.tabindex]="r.ledgerId ? 0 : null" (click)="open(r.ledgerId)" (keydown.enter)="open(r.ledgerId)">
                  <td>{{ r.ledgerName }}</td><td class="num">{{ r.debit | money }}</td><td class="num">{{ r.credit | money }}</td></tr>
              }
            }
          </tbody>
          <tfoot>
            <tr><td>Total</td><td class="num">{{ tb.totalDebit | money }}</td><td class="num">{{ tb.totalCredit | money }}</td></tr>
            @if (tb.difference) { <tr><td class="neg" colspan="3">Difference in opening balances: ₹{{ abs(tb.difference) | money }}. Check the opening balances of your ledgers.</td></tr> }
          </tfoot>
        </table>
      }
    </section>
  `,
})
export class TrialBalancePage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  protected asOf = today();
  protected readonly tb = signal<TrialBalance | null>(null);
  protected readonly error = signal('');
  protected readonly abs = Math.abs;

  protected readonly grouped = computed(() => {
    const out: { name: string; dr: number; cr: number; rows: TrialBalance['rows'] }[] = [];
    for (const r of this.tb()?.rows ?? []) {
      let g = out.find((x) => x.name === r.primaryName);
      if (!g) out.push((g = { name: r.primaryName, dr: 0, cr: 0, rows: [] }));
      g.rows.push(r);
      g.dr += r.debit ?? 0;
      g.cr += r.credit ?? 0;
    }
    return out;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.trialBalance(this.asOf).subscribe({ next: (t) => this.tb.set(t), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected open(ledger: number | null): void {
    if (!ledger) return; // the items' opening stock: no ledger behind it
    const from = fyStart(new Date(this.asOf), this.company.active()?.fyStartMonth ?? 4);
    this.router.navigate(['/portal/reports/ledger'], { queryParams: { ledger, from, to: this.asOf } });
  }

  protected print(): void {
    printAs(`Trial balance as on ${this.asOf}`);
  }

  protected export(): void {
    downloadCsv(`trial-balance-${this.asOf}`, ['Group', 'Ledger', 'Debit', 'Credit'],
      (this.tb()?.rows ?? []).map((r) => [r.primaryName, r.ledgerName, r.debit, r.credit]));
  }
}

/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DayPipe, fyStart, MoneyPipe, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { ProfitLoss } from '../models';
import { SectionsTable } from './statement-sections';

/** Trading account to gross profit, then indirect incomes and expenses to the net profit, for any period. */
@Component({
  selector: 'app-profit-loss',
  imports: [FormsModule, ButtonModule, InputTextModule, MoneyPipe, DayPipe, SectionsTable],
  template: `
    <div class="p-head"><div><h1>Profit &amp; loss</h1><p>Click a group to see its ledgers, a ledger to see its entries.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="pl-from">From</label><input pInputText id="pl-from" type="date" [(ngModel)]="from" (change)="load()" /></div>
        <div class="pf"><label for="pl-to">To</label><input pInputText id="pl-to" type="date" [(ngModel)]="to" (change)="load()" /></div>
        <span class="grow"></span><p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (pl(); as pl) {
        <div class="report-head"><h2>{{ company.active()?.name }}</h2><p>Profit &amp; loss for {{ pl.from | day }} to {{ pl.to | day }}</p></div>
        <div class="verdict" [class.loss]="pl.netProfit < 0">{{ pl.netProfit < 0 ? 'Net loss' : 'Net profit' }} <b>₹{{ abs(pl.netProfit) | money }}</b>
          <span>Gross profit ₹{{ pl.grossProfit | money }}</span></div>
        <div class="two-col">
          <div><h3>Expenses</h3>
            <app-sections [sections]="pl.tradingDebit" [before]="[{ name: 'Opening stock', amount: pl.openingStock }]"
                          [after]="[{ name: 'Gross profit', amount: pl.grossProfit, strong: true }]" (ledger)="open($event)" />
            <app-sections [sections]="pl.indirectExpenses" [after]="[{ name: pl.netProfit < 0 ? 'Net loss' : 'Net profit', amount: pl.netProfit, strong: true }]" (ledger)="open($event)" /></div>
          <div><h3>Income</h3>
            <app-sections [sections]="pl.tradingCredit" [after]="[{ name: 'Closing stock', amount: pl.closingStock }]" (ledger)="open($event)" />
            <app-sections [sections]="pl.indirectIncomes" (ledger)="open($event)" /></div>
        </div>
      }
    </section>
  `,
  styles: `
    .verdict { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; padding: 12px 16px; border-radius: 10px; margin-bottom: 14px;
      background: #dcfce7; color: #14532d; font-weight: 600; }
    .verdict b { font-size: 1.3rem; } .verdict span { margin-left: auto; font-weight: 500; }
    .verdict.loss { background: #fee2e2; color: #7f1d1d; }
  `,
})
export class ProfitLossPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  protected from = fyStart(new Date(), this.company.active()?.fyStartMonth ?? 4);
  protected to = today();
  protected readonly pl = signal<ProfitLoss | null>(null);
  protected readonly error = signal('');
  protected readonly abs = Math.abs;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.profitLoss(this.from, this.to).subscribe({ next: (p) => this.pl.set(p), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected open(ledger: number): void {
    this.router.navigate(['/portal/reports/ledger'], { queryParams: { ledger, from: this.from, to: this.to } });
  }

  protected print(): void {
    printAs(`Profit and loss ${this.from} to ${this.to}`);
  }
}

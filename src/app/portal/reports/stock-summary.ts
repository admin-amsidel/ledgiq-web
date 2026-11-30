/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { DayPipe, downloadCsv, fyStart, MoneyPipe, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { StockSummary } from '../models';

/** Each item's opening, in, out and closing quantity and value (weighted average cost) for a period. */
@Component({
  selector: 'app-stock-summary',
  imports: [FormsModule, ButtonModule, CheckboxModule, InputTextModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head"><div><h1>Stock summary</h1><p>Valued at weighted average cost.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="ss-from">From</label><input pInputText id="ss-from" type="date" [(ngModel)]="from" (change)="load()" /></div>
        <div class="pf"><label for="ss-to">To</label><input pInputText id="ss-to" type="date" [(ngModel)]="to" (change)="load()" /></div>
        <div class="pf grow"><label for="ss-q">Search</label><input pInputText id="ss-q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Item name" /></div>
        <label class="check"><p-checkbox [ngModel]="lowOnly()" (ngModelChange)="lowOnly.set($event)" [binary]="true" /> To reorder</label>
        <p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (s(); as s) {
        <div class="report-head"><h2>{{ company.active()?.name }}</h2><p>Stock summary {{ s.from | day }} to {{ s.to | day }}</p></div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Item</th><th class="num">Opening</th><th class="num">In</th><th class="num">Out</th><th class="num">Closing</th>
              <th class="num">Rate (₹)</th><th class="num">Value (₹)</th></tr></thead>
            <tbody>
              @for (r of rows(); track r.itemId) {
                <tr><td>{{ r.name }} @if (r.belowReorder) { <span class="badge warn">Reorder</span> }</td>
                  <td class="num">{{ r.openingQty }} {{ r.unit }}</td><td class="num">{{ r.inQty }}</td><td class="num">{{ r.outQty }}</td>
                  <td class="num" [class.neg]="r.closingQty < 0"><b>{{ r.closingQty }} {{ r.unit }}</b></td>
                  <td class="num">{{ r.rate | money }}</td><td class="num">{{ r.closingValue | money }}</td></tr>
              } @empty { <tr><td colspan="7" class="p-empty">No goods items.</td></tr> }
            </tbody>
            <tfoot><tr><td colspan="6">Closing value (opening ₹{{ s.openingValue | money }})</td><td class="num">{{ s.closingValue | money }}</td></tr></tfoot>
          </table>
        </div>
      }
    </section>
  `,
})
export class StockSummaryPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  protected from = fyStart(new Date(), this.company.active()?.fyStartMonth ?? 4);
  protected to = today();
  protected readonly s = signal<StockSummary | null>(null);
  protected readonly q = signal('');
  protected readonly lowOnly = signal(false);
  protected readonly error = signal('');
  protected readonly rows = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    return (this.s()?.rows ?? []).filter((r) => (!this.lowOnly() || r.belowReorder) && words.every((w) => r.name.toLowerCase().includes(w)));
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.stock(this.from, this.to).subscribe({ next: (s) => this.s.set(s), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected print(): void {
    printAs(`Stock summary ${this.from} to ${this.to}`);
  }

  protected export(): void {
    downloadCsv(`stock-${this.from}-to-${this.to}`, ['Item', 'Unit', 'Opening qty', 'Opening value', 'In qty', 'In value', 'Out qty', 'Closing qty', 'Rate', 'Closing value'],
      this.rows().map((r) => [r.name, r.unit, r.openingQty, r.openingValue, r.inQty, r.inValue, r.outQty, r.closingQty, r.rate, r.closingValue]));
  }
}

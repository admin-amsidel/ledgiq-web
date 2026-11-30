/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DayPipe, downloadCsv, MoneyPipe, monthStart, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { GstSummary } from '../models';

/**
 * GST for a period, ready for the monthly returns: output tax on sales (less sales returns), input tax on purchases
 * (less purchase returns), the net to pay or carry, and the HSN-wise summary of outward supplies.
 */
@Component({
  selector: 'app-gst-summary',
  imports: [FormsModule, ButtonModule, InputTextModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head"><div><h1>GST summary</h1><p>Figures for GSTR-1 and GSTR-3B. File them on the GST portal.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="g-from">From</label><input pInputText id="g-from" type="date" [(ngModel)]="from" (change)="load()" /></div>
        <div class="pf"><label for="g-to">To</label><input pInputText id="g-to" type="date" [(ngModel)]="to" (change)="load()" /></div>
        <span class="grow"></span>
        <p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
        <p-button icon="pi pi-file-excel" label="HSN Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (g(); as g) {
        <div class="report-head"><h2>{{ company.active()?.name }} · GSTIN {{ company.active()?.gstNumber || 'not set' }}</h2>
          <p>{{ g.from | day }} to {{ g.to | day }}</p></div>
        <table class="tbl">
          <thead><tr><th></th><th class="num">Taxable (₹)</th><th class="num">CGST</th><th class="num">SGST</th><th class="num">IGST</th><th class="num">Total tax</th></tr></thead>
          <tbody>
            <tr><td>Output tax (sales less returns)</td><td class="num">{{ g.outward.taxable | money }}</td><td class="num">{{ g.outward.cgst | money }}</td>
              <td class="num">{{ g.outward.sgst | money }}</td><td class="num">{{ g.outward.igst | money }}</td><td class="num">{{ g.outward.total | money }}</td></tr>
            <tr><td>Input tax credit (purchases less returns)</td><td class="num">{{ g.inward.taxable | money }}</td><td class="num">{{ g.inward.cgst | money }}</td>
              <td class="num">{{ g.inward.sgst | money }}</td><td class="num">{{ g.inward.igst | money }}</td><td class="num">{{ g.inward.total | money }}</td></tr>
          </tbody>
          <tfoot><tr [class.pos]="g.payable.total <= 0"><td>{{ g.payable.total > 0 ? 'GST to pay' : 'Credit to carry forward' }}</td><td></td>
            <td class="num">{{ g.payable.cgst | money }}</td><td class="num">{{ g.payable.sgst | money }}</td><td class="num">{{ g.payable.igst | money }}</td>
            <td class="num">{{ g.payable.total | money }}</td></tr></tfoot>
        </table>
        <p class="muted small">Set-off order (IGST credit first, then CGST and SGST) is applied when you file; amounts here are before set-off.</p>

        <h2 class="hsn-h">HSN / SAC summary of outward supplies</h2>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>HSN/SAC</th><th>Description</th><th>UQC</th><th class="num">Qty</th><th class="num">Rate %</th><th class="num">Taxable (₹)</th>
              <th class="num">CGST</th><th class="num">SGST</th><th class="num">IGST</th></tr></thead>
            <tbody>
              @for (h of g.hsn; track $index) {
                <tr><td>{{ h.hsnSac }}</td><td>{{ h.description }}</td><td>{{ h.unit }}</td><td class="num">{{ h.qty }}</td><td class="num">{{ h.gstRate }}</td>
                  <td class="num">{{ h.taxable | money }}</td><td class="num">{{ h.cgst | money }}</td><td class="num">{{ h.sgst | money }}</td><td class="num">{{ h.igst | money }}</td></tr>
              } @empty { <tr><td colspan="9" class="p-empty">No sales in this period.</td></tr> }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
  styles: `.hsn-h { margin: 24px 0 10px; font-size: 1.05rem; } .small { font-size: .8rem; margin: 8px 0 0; }`,
})
export class GstSummaryPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  protected from = monthStart();
  protected to = today();
  protected readonly g = signal<GstSummary | null>(null);
  protected readonly error = signal('');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.gst(this.from, this.to).subscribe({ next: (g) => this.g.set(g), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected print(): void {
    printAs(`GST summary ${this.from} to ${this.to}`);
  }

  protected export(): void {
    downloadCsv(`hsn-summary-${this.from}-to-${this.to}`, ['HSN/SAC', 'Description', 'UQC', 'Total quantity', 'Rate', 'Taxable value', 'Central tax', 'State/UT tax', 'Integrated tax'],
      (this.g()?.hsn ?? []).map((h) => [h.hsnSac, h.description, h.unit, h.qty, h.gstRate, h.taxable, h.cgst, h.sgst, h.igst]));
  }
}

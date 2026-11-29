/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { DayPipe, downloadCsv, MoneyPipe, monthStart, today } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { VOUCHER_LOOK, VoucherClass, VoucherSummary } from '../models';

/** Every entry in a period, newest last like a book; Enter or a click opens one, the type filter narrows it. */
@Component({
  selector: 'app-day-book',
  imports: [FormsModule, RouterLink, ButtonModule, InputTextModule, SelectModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head">
      <div><h1>Day book</h1><p>Every entry by date. Click or press Enter on a row to open it.</p></div>
      <div class="head-actions">
        @for (t of newTypes(); track t.type) { <a class="p-button p-button-sm p-button-outlined new" [routerLink]="'/portal/vouchers/new/' + t.type">+ {{ t.title }}</a> }
      </div>
    </div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="db-from">From</label><input pInputText id="db-from" type="date" [(ngModel)]="from" (change)="load()" /></div>
        <div class="pf"><label for="db-to">To</label><input pInputText id="db-to" type="date" [(ngModel)]="to" (change)="load()" /></div>
        <div class="pf"><label for="db-type">Type</label>
          <p-select inputId="db-type" [options]="types" optionLabel="label" optionValue="value" [ngModel]="typeFilter()" (ngModelChange)="typeFilter.set($event); load()" [showClear]="true" placeholder="All types" /></div>
        <div class="pf grow"><label for="db-q">Search</label><input pInputText id="db-q" placeholder="Number, party or narration" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Party / account</th><th>Narration</th><th class="num">Amount (₹)</th></tr></thead>
          <tbody>
            @for (v of shown(); track v.id) {
              <tr class="row-link" tabindex="0" [class.cancelled]="v.status === 'CANCELLED'" (click)="open(v)" (keydown.enter)="open(v)">
                <td>{{ v.voucherDate | day }}</td><td>{{ look[v.voucherClass].title }}</td><td>{{ v.voucherNumber }}</td>
                <td>{{ v.partyName }}</td><td class="muted">{{ v.narration }}</td><td class="num">{{ v.grandTotal | money }}</td>
              </tr>
            } @empty { <tr><td colspan="6" class="p-empty">No entries in this period.</td></tr> }
          </tbody>
          @if (shown().length) {
            <tfoot><tr><td colspan="5">{{ shown().length }} entries (cancelled ones not counted in the total)</td><td class="num">{{ total() | money }}</td></tr></tfoot>
          }
        </table>
      </div>
    </section>
  `,
  styles: `.new { text-decoration: none; }`,
})
export class DayBook {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  /** ?type=SALES from the dashboard tiles. */
  readonly type = input<string>();
  protected readonly look = VOUCHER_LOOK;
  protected readonly types = (Object.keys(VOUCHER_LOOK) as VoucherClass[]).map((k) => ({ value: k, label: VOUCHER_LOOK[k].title }));
  protected from = monthStart();
  protected to = today();
  protected readonly typeFilter = signal<VoucherClass | null>(null);
  protected readonly q = signal('');
  protected readonly rows = signal<VoucherSummary[]>([]);
  protected readonly error = signal('');

  protected readonly newTypes = computed(() => (['QUOTATION', 'SALES', 'PURCHASE', 'RECEIPT', 'PAYMENT'] as VoucherClass[])
    .filter((t) => this.auth.can(VOUCHER_LOOK[t].menu)).map((type) => ({ type, title: VOUCHER_LOOK[type].title })));
  protected readonly shown = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    return this.rows().filter((v) => words.every((w) => `${v.voucherNumber} ${v.partyName ?? ''} ${v.narration ?? ''}`.toLowerCase().includes(w)));
  });
  protected readonly total = computed(() => this.shown().filter((v) => v.status === 'POSTED').reduce((a, v) => a + v.grandTotal, 0));

  ngOnInit(): void {
    if (this.type() && this.type()! in VOUCHER_LOOK) this.typeFilter.set(this.type() as VoucherClass);
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.vouchers(this.from, this.to, this.typeFilter()).subscribe({
      next: (r) => this.rows.set(r),
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected open(v: VoucherSummary): void {
    this.router.navigateByUrl(`/portal/vouchers/${v.id}`);
  }

  protected export(): void {
    downloadCsv(`day-book-${this.from}-to-${this.to}`, ['Date', 'Type', 'Number', 'Party', 'Narration', 'Amount', 'Status'],
      this.shown().map((v) => [v.voucherDate, VOUCHER_LOOK[v.voucherClass].title, v.voucherNumber, v.partyName, v.narration, v.grandTotal, v.status]));
  }
}

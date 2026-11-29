/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DayPipe, money, MoneyPipe, shortMoney } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { CompanyService } from '../company.service';
import { Dashboard, VOUCHER_LOOK, VoucherClass } from '../models';

/**
 * Business dashboard: this year's sales and purchases, money to collect and pay, cash, bank, stock and GST due, the
 * sales trend by month, best sellers and the latest entries, with one-key buttons for the daily work.
 */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, ButtonModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head">
      <div>
        <h1>Business dashboard</h1>
        <p>{{ company.active()?.name }} · financial year from {{ d()?.fyFrom | day }}</p>
      </div>
      <div class="head-actions">
        @for (a of quick(); track a.type) {
          <a class="quick" [routerLink]="'/portal/vouchers/new/' + a.type"><i class="pi {{ a.icon }}" aria-hidden="true"></i>{{ a.label }}<kbd>{{ a.key }}</kbd></a>
        }
      </div>
    </div>

    @if (error()) { <section class="p-card"><p class="muted">{{ error() }}</p></section> }
    @if (d(); as d) {
      <section class="tiles">
        <a class="tile" routerLink="/portal/vouchers" [queryParams]="{ type: 'SALES' }">
          <span class="ic ic--violet"><i class="pi pi-shopping-cart"></i></span><small>Total sales (this year)</small>
          <b>{{ short(d.salesThisYear) }}</b><em>This month {{ short(d.salesThisMonth) }}</em></a>
        <a class="tile" routerLink="/portal/vouchers" [queryParams]="{ type: 'PURCHASE' }">
          <span class="ic ic--pink"><i class="pi pi-shopping-bag"></i></span><small>Total purchase (this year)</small>
          <b>{{ short(d.purchasesThisYear) }}</b><em>Before GST</em></a>
        <a class="tile" routerLink="/portal/reports/stock">
          <span class="ic ic--green"><i class="pi pi-box"></i></span><small>Stock value</small>
          <b>{{ short(d.stockValue) }}</b><em [class.warn]="d.lowStockItems">{{ d.lowStockItems ? d.lowStockItems + ' items below reorder level' : 'All items above reorder level' }}</em></a>
        <a class="tile" routerLink="/portal/reports/outstanding">
          <span class="ic ic--amber"><i class="pi pi-wallet"></i></span><small>Receivables</small>
          <b>{{ short(d.receivables) }}</b><em>To pay suppliers {{ short(d.payables) }}</em></a>
        <a class="tile" routerLink="/portal/reports/ledger">
          <span class="ic ic--blue"><i class="pi pi-building-columns"></i></span><small>Cash & bank</small>
          <b>{{ short(d.cashInHand + d.bankBalance) }}</b><em>Cash {{ short(d.cashInHand) }} · Bank {{ short(d.bankBalance) }}</em></a>
        <a class="tile" routerLink="/portal/reports/gst">
          <span class="ic ic--teal"><i class="pi pi-percentage"></i></span><small>GST payable (this month)</small>
          <b>{{ short(max0(d.gstPayableThisMonth)) }}</b><em>{{ d.gstPayableThisMonth < 0 ? 'Input credit ' + short(-d.gstPayableThisMonth) : 'Output less input' }}</em></a>
      </section>

      <section class="grid2">
        <div class="p-card">
          <h2>Sales trend</h2>
          <p class="muted small">Net sales by month, before GST · {{ d.netProfitThisYear < 0 ? 'loss' : 'profit' }} this year <b [class.neg]="d.netProfitThisYear < 0">₹{{ abs(d.netProfitThisYear) | money }}</b></p>
          <svg class="chart" viewBox="0 0 600 220" role="img" [attr.aria-label]="'Sales by month: ' + trendText()">
            @for (t of ticks(); track t.y) {
              <line x1="48" [attr.x2]="584" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" />
              <text x="42" [attr.y]="t.y + 4" class="axis" text-anchor="end">{{ t.label }}</text>
            }
            <path [attr.d]="area()" class="area" />
            <path [attr.d]="line()" class="line" />
            @for (p of points(); track p.label) {
              <circle [attr.cx]="p.x" [attr.cy]="p.y" r="4" class="dot"><title>{{ p.label }}: ₹{{ p.value | money }}</title></circle>
              <text [attr.x]="p.x" y="212" class="axis" text-anchor="middle">{{ p.short }}</text>
            }
          </svg>
        </div>
        <div class="p-card">
          <h2>Best sellers</h2>
          @if (d.topItems.length) {
            <ul class="bars">
              @for (t of d.topItems; track t.itemId) {
                <li><span class="bars__name">{{ t.name }}</span><span class="bars__val">₹{{ t.value | money }}</span>
                  <span class="bars__track"><span class="bars__fill" [style.width.%]="share(t.value)"></span></span></li>
              }
            </ul>
          } @else { <p class="p-empty">No sales yet this year. Press <kbd>F8</kbd> to raise your first invoice.</p> }
        </div>
      </section>

      <section class="p-card">
        <div class="card-head"><h2>Latest entries</h2><a routerLink="/portal/vouchers">Open day book <kbd>Alt+Y</kbd></a></div>
        @if (d.recent.length) {
          <table class="tbl">
            <thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Party / account</th><th class="num">Amount (₹)</th></tr></thead>
            <tbody>
              @for (v of d.recent; track v.id) {
                <tr class="row-link" [routerLink]="'/portal/vouchers/' + v.id" [class.cancelled]="v.status === 'CANCELLED'">
                  <td>{{ v.voucherDate | day }}</td><td>{{ look[v.voucherClass].title }}</td><td>{{ v.voucherNumber }}</td>
                  <td>{{ v.partyName }}</td><td class="num">{{ v.grandTotal | money }}</td></tr>
              }
            </tbody>
          </table>
        } @else { <p class="p-empty">No entries yet. Start with a sale (F8), a purchase (F9) or money received (F6).</p> }
      </section>
    }
  `,
  styles: `
    .quick { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: #fff; border: 1px solid var(--line);
      color: var(--pine); text-decoration: none; font: 600 .84rem var(--body); box-shadow: 0 1px 3px rgba(23,59,99,.06); }
    .quick:hover { border-color: var(--accent-line); color: var(--brass-dark); }
    .quick i { color: var(--brass); }
    kbd { font: 600 .66rem/1 var(--body); padding: 3px 6px; border-radius: 5px; border: 1px solid var(--line); background: var(--soft); color: var(--muted); }
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .tile { display: grid; gap: 4px; padding: 18px; border-radius: 14px; background: #fff; border: 1px solid var(--line); box-shadow: var(--shadow);
      color: var(--ink); text-decoration: none; transition: transform .15s, border-color .15s; }
    .tile:hover { transform: translateY(-2px); border-color: var(--accent-line); }
    .tile small { color: var(--muted); font-size: .8rem; font-weight: 600; }
    .tile b { font-size: 1.55rem; font-family: var(--display); letter-spacing: -.01em; }
    .tile em { font-style: normal; font-size: .78rem; color: var(--muted); }
    .tile em.warn { color: #b45309; }
    .ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; margin-bottom: 6px; }
    .ic--violet { background: #ede9fe; color: #6a4bf0; } .ic--pink { background: #fce7f3; color: #db2777; }
    .ic--green { background: #dcfce7; color: #16a34a; } .ic--amber { background: #fef3c7; color: #d97706; }
    .ic--blue { background: #dbeafe; color: #2563eb; } .ic--teal { background: #ccfbf1; color: #0d9488; }
    .grid2 { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 20px; margin-bottom: 20px; }
    .grid2 > .p-card + .p-card { margin-top: 0; }
    .small { font-size: .82rem; margin: -10px 0 10px; }
    .neg { color: #b3261e; }
    .chart { width: 100%; height: auto; }
    .chart .grid { stroke: var(--line); }
    .chart .axis { font: 500 11px var(--body); fill: var(--muted); }
    .chart .line { fill: none; stroke: var(--brass); stroke-width: 2.5; stroke-linejoin: round; }
    .chart .area { fill: var(--accent-soft); opacity: .8; }
    .chart .dot { fill: #fff; stroke: var(--brass); stroke-width: 2; }
    .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .bars li { display: grid; grid-template-columns: 1fr auto; gap: 4px 10px; font-size: .88rem; }
    .bars__name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bars__val { font-variant-numeric: tabular-nums; color: var(--muted); }
    .bars__track { grid-column: 1 / -1; height: 8px; border-radius: 8px; background: var(--accent-softer); overflow: hidden; }
    .bars__fill { display: block; height: 100%; border-radius: 8px; background: linear-gradient(90deg, var(--brass), #3b82f6); }
    .card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 12px; }
    .card-head h2 { margin: 0; }
    .card-head a { color: var(--brass-dark); text-decoration: none; font-size: .85rem; font-weight: 600; }
    @media (max-width: 900px) { .grid2 { grid-template-columns: 1fr; } }
  `,
})
export class DashboardPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  private readonly auth = inject(AuthService);
  protected readonly look = VOUCHER_LOOK;
  protected readonly d = signal<Dashboard | null>(null);
  protected readonly error = signal('');
  protected readonly short = shortMoney;
  protected readonly abs = Math.abs;

  protected readonly quick = computed(() =>
    ([['SALES', 'F8', 'New sale'], ['PURCHASE', 'F9', 'New purchase'], ['RECEIPT', 'F6', 'Money in'], ['PAYMENT', 'F5', 'Money out']] as [VoucherClass, string, string][])
      .filter(([t]) => this.auth.can(VOUCHER_LOOK[t].menu))
      .map(([type, key, label]) => ({ type, key, label, icon: VOUCHER_LOOK[type].icon })));

  /** The chart: a point per month of the year so far. */
  protected readonly points = computed(() => {
    const t = this.d()?.trend ?? [];
    const top = this.scaleTop();
    const step = t.length > 1 ? 536 / (t.length - 1) : 0;
    return t.map((m, i) => ({ x: 48 + i * step, y: 190 - (Math.max(0, m.sales) / top) * 170, value: m.sales, label: m.month, short: m.month.slice(0, 3) }));
  });
  private readonly scaleTop = computed(() => {
    // at least ₹10,000, so a quiet start does not label the axis 0, 1, 1
    const max = Math.max(10000, ...(this.d()?.trend ?? []).map((m) => m.sales));
    const pow = 10 ** Math.floor(Math.log10(max));
    return Math.ceil(max / pow) * pow;
  });
  protected readonly ticks = computed(() => [0, 0.5, 1].map((f) => ({ y: 190 - f * 170, label: shortMoney(this.scaleTop() * f).replace('₹', '') })));
  protected readonly line = computed(() => this.points().map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' '));
  protected readonly area = computed(() => {
    const p = this.points();
    return p.length ? `${this.line()} L${p[p.length - 1].x},190 L${p[0].x},190 Z` : '';
  });
  protected readonly trendText = computed(() => (this.d()?.trend ?? []).map((m) => `${m.month} ₹${money(m.sales)}`).join(', '));

  constructor() {
    this.api.dashboard().subscribe({ next: (d) => this.d.set(d), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected share(v: number): number {
    const top = this.d()?.topItems[0]?.value ?? 1;
    return top > 0 ? Math.max(4, (v / top) * 100) : 0;
  }

  protected max0(v: number): number {
    return Math.max(0, v);
  }
}

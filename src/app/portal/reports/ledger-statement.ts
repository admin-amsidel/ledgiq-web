/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { DayPipe, downloadCsv, drCr, DrCrPipe, fyStart, MoneyPipe, today, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { Ledger, LedgerStatement, VOUCHER_LOOK } from '../models';

/** One account's entries with a running balance: a customer's account to share, a bank book, the cash book. */
@Component({
  selector: 'app-ledger-statement',
  imports: [FormsModule, ButtonModule, InputTextModule, SelectModule, MoneyPipe, DayPipe, DrCrPipe],
  template: `
    <div class="p-head"><div><h1>Ledger statement</h1><p>Choose an account; Enter on an entry opens it.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf grow"><label for="ls-l">Ledger</label>
          <p-select inputId="ls-l" [options]="ledgers()" optionLabel="name" optionValue="id" [(ngModel)]="ledgerId" (ngModelChange)="load()"
                    [filter]="true" filterBy="name,alias,groupName" placeholder="Type a ledger name" [autofocusFilter]="true" /></div>
        <div class="pf"><label for="ls-from">From</label><input pInputText id="ls-from" type="date" [(ngModel)]="from" (change)="load()" /></div>
        <div class="pf"><label for="ls-to">To</label><input pInputText id="ls-to" type="date" [(ngModel)]="to" (change)="load()" /></div>
        <p-button icon="pi pi-print" label="Print" [text]="true" (onClick)="print()" />
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (st(); as st) {
        <div class="report-head"><h2>{{ st.ledgerName }}</h2><p>{{ company.active()?.name }} · {{ st.groupName }} · {{ st.from | day }} to {{ st.to | day }}</p></div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>No.</th><th class="num">Debit (₹)</th><th class="num">Credit (₹)</th><th class="num">Balance</th></tr></thead>
            <tbody>
              <tr class="group"><td>{{ st.from | day }}</td><td colspan="5">Opening balance</td><td class="num">{{ st.opening | drcr }}</td></tr>
              @for (r of st.rows; track $index) {
                <tr class="row-link" tabindex="0" (click)="openVoucher(r.voucherId)" (keydown.enter)="openVoucher(r.voucherId)">
                  <td>{{ r.date | day }}</td><td>{{ r.particulars }}@if (r.narration) { <br /><small class="muted">{{ r.narration }}</small> }</td>
                  <td>{{ look[r.voucherClass].title }}</td><td>{{ r.voucherNumber }}</td>
                  <td class="num">{{ r.debit | money }}</td><td class="num">{{ r.credit | money }}</td><td class="num">{{ r.balance | drcr }}</td></tr>
              }
            </tbody>
            <tfoot><tr><td colspan="4">Closing balance</td><td class="num">{{ st.totalDebit | money }}</td><td class="num">{{ st.totalCredit | money }}</td>
              <td class="num">{{ st.closing | drcr }}</td></tr></tfoot>
          </table>
        </div>
      } @else if (!ledgerId) { <p class="p-empty">Choose a ledger above.</p> }
    </section>
  `,
})
export class LedgerStatementPage {
  private readonly api = inject(ApiService);
  protected readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  /** ?ledger=&from=&to= from other reports and the ledger list. */
  readonly ledger = input<string>();
  readonly fromParam = input<string>(undefined, { alias: 'from' });
  readonly toParam = input<string>(undefined, { alias: 'to' });

  protected readonly look = VOUCHER_LOOK;
  protected readonly ledgers = signal<Ledger[]>([]);
  protected readonly st = signal<LedgerStatement | null>(null);
  protected readonly error = signal('');
  protected ledgerId: number | null = null;
  protected from = fyStart(new Date(), this.company.active()?.fyStartMonth ?? 4);
  protected to = today();

  ngOnInit(): void {
    if (this.fromParam()) this.from = this.fromParam()!;
    if (this.toParam()) this.to = this.toParam()!;
    this.api.ledgers().subscribe((l) => {
      this.ledgers.set(l);
      this.ledgerId = this.ledger() ? Number(this.ledger()) : (l.find((x) => x.kind === 'CASH')?.id ?? null);
      this.load();
    });
  }

  protected load(): void {
    if (!this.ledgerId) return;
    this.error.set('');
    this.api.ledgerStatement(this.ledgerId, this.from, this.to).subscribe({ next: (s) => this.st.set(s), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected openVoucher(id: number): void {
    this.router.navigateByUrl(`/portal/vouchers/${id}`);
  }

  protected print(): void {
    printAs(`${this.st()?.ledgerName ?? 'Ledger'} statement ${this.st()?.from ?? this.from} to ${this.st()?.to ?? this.to}`);
  }

  protected export(): void {
    const s = this.st();
    if (!s) return;
    downloadCsv(`${s.ledgerName}-${s.from}-to-${s.to}`, ['Date', 'Particulars', 'Type', 'Number', 'Debit', 'Credit', 'Balance'],
      [[s.from, 'Opening balance', '', '', '', '', drCr(s.opening)],
        ...s.rows.map((r) => [r.date, r.particulars, VOUCHER_LOOK[r.voucherClass].title, r.voucherNumber, r.debit, r.credit, drCr(r.balance)])]);
  }
}

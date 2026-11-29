/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TabsModule } from 'primeng/tabs';
import { DayPipe, downloadCsv, money, MoneyPipe, today } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { CompanyService } from '../company.service';
import { Outstanding, PartyBalance } from '../models';

/** Customers who owe you and suppliers you owe, largest first, with a WhatsApp reminder for each customer. */
@Component({
  selector: 'app-outstanding',
  imports: [NgTemplateOutlet, FormsModule, ButtonModule, InputTextModule, TabsModule, MoneyPipe, DayPipe],
  template: `
    <div class="p-head"><div><h1>Money to collect &amp; pay</h1><p>Enter on a row opens the party's statement.</p></div></div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf"><label for="os-on">As on</label><input pInputText id="os-on" type="date" [(ngModel)]="asOf" (change)="load()" /></div>
        <span class="grow"></span>
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      @if (error()) { <p class="neg">{{ error() }}</p> }
      @if (o(); as o) {
        <p-tabs value="in">
          <p-tablist><p-tab value="in">To collect · ₹{{ o.totalReceivable | money }}</p-tab><p-tab value="out">To pay · ₹{{ o.totalPayable | money }}</p-tab></p-tablist>
          <p-tabpanels>
            <p-tabpanel value="in">
              <ng-container *ngTemplateOutlet="list; context: { rows: o.receivables, collect: true }" />
            </p-tabpanel>
            <p-tabpanel value="out">
              <ng-container *ngTemplateOutlet="list; context: { rows: o.payables, collect: false }" />
            </p-tabpanel>
          </p-tabpanels>
        </p-tabs>
      }
    </section>
    <ng-template #list let-rows="rows" let-collect="collect">
      <table class="tbl">
        <thead><tr><th>Party</th><th>Phone</th><th>Last entry</th><th class="num">Amount (₹)</th><th></th></tr></thead>
        <tbody>
          @for (p of rows; track p.ledgerId) {
            <tr class="row-link" tabindex="0" (click)="open(p)" (keydown.enter)="open(p)">
              <td><b>{{ p.name }}</b>@if (p.overLimit) { <span class="badge bad">Over credit limit</span> }</td><td>{{ p.phone }}</td>
              <td>{{ p.lastEntry | day }}</td><td class="num" [class.neg]="p.balance < 0">{{ p.balance | money }}</td>
              <td class="num">@if (collect && p.phone && p.balance > 0) {
                <a class="remind" [href]="whatsapp(p)" target="_blank" rel="noopener" (click)="$event.stopPropagation()"><i class="pi pi-whatsapp"></i> Remind</a> }</td></tr>
          } @empty { <tr><td colspan="5" class="p-empty">Nothing outstanding.</td></tr> }
        </tbody>
      </table>
    </ng-template>
  `,
  styles: `.remind { color: #15803d; text-decoration: none; font-weight: 600; font-size: .82rem; }`,
})
export class OutstandingPage {
  private readonly api = inject(ApiService);
  private readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  protected asOf = today();
  protected readonly o = signal<Outstanding | null>(null);
  protected readonly error = signal('');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set('');
    this.api.outstanding(this.asOf).subscribe({ next: (o) => this.o.set(o), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected open(p: PartyBalance): void {
    this.router.navigate(['/portal/reports/ledger'], { queryParams: { ledger: p.ledgerId } });
  }

  /** A polite WhatsApp message with the amount, opened in WhatsApp for the person to send. */
  protected whatsapp(p: PartyBalance): string {
    const phone = (p.phone ?? '').replace(/\D/g, '');
    const to = phone.length === 10 ? '91' + phone : phone;
    const text = `Dear ${p.name}, a gentle reminder from ${this.company.active()?.name}: ₹${money(p.balance)} is due as of ${this.asOf}. Thank you.`;
    return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
  }

  protected export(): void {
    const o = this.o();
    if (!o) return;
    downloadCsv(`outstanding-${this.asOf}`, ['Kind', 'Party', 'Phone', 'GSTIN', 'Last entry', 'Amount'],
      [...o.receivables.map((p) => ['To collect', p.name, p.phone, p.gstin, p.lastEntry, p.balance]),
        ...o.payables.map((p) => ['To pay', p.name, p.phone, p.gstin, p.lastEntry, p.balance])]);
  }
}

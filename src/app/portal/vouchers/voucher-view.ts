/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, effect, HostListener, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { DayPipe, fileDate, MoneyPipe, printAs } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { CompanyService } from '../company.service';
import { PrintStyle, STATES, Voucher, VOUCHER_LOOK, VoucherClass } from '../models';
import { keyName } from '../shortcuts.service';
import { CostingPrint } from './print/costing-print';
import { DesignDoc } from './print/design-doc';
import { discountOf, docColors, introParts, PrintDoc, printLines, qtyWithPieces } from './print/print-doc';
import { TableDoc } from './print/table-doc';

const STYLE_KEY = 'ledgiq.printStyle.';
const STYLES: { value: PrintStyle; label: string; icon: string }[] = [
  { value: 'CLASSIC', label: 'Classic', icon: 'pi pi-file' },
  { value: 'TABLE', label: 'Table', icon: 'pi pi-table' },
  { value: 'DESIGN', label: 'Design', icon: 'pi pi-objects-column' },
];

/**
 * One entry, laid out as the printed document: a tax invoice for sales (with the company's GSTIN, bank and UPI), a
 * quotation, a bill or note for the others, and a voucher with its accounts for money entries. Item entries print with
 * the company logo in one of three styles: Classic, Table (a ruled table) or Design (door / window drawings with their
 * sizes and top views). Ctrl+P prints (or saves a PDF), Alt+E changes it.
 */
@Component({
  selector: 'app-voucher-view',
  imports: [FormsModule, RouterLink, ButtonModule, MessageModule, SelectButtonModule, MoneyPipe, DayPipe, TableDoc, DesignDoc, CostingPrint],
  template: `
    @if (v(); as v) {
      <div class="p-head no-print">
        <div><a class="back" routerLink="/portal/vouchers">← Day book</a>
          <h1>{{ look().title }} {{ v.voucherNumber }}</h1>
          <p>{{ v.voucherDate | day }} · entered by {{ v.createdBy }}</p></div>
        <div class="head-actions">
          @if (look().trade) {
            <p-selectbutton [options]="styles" optionLabel="label" optionValue="value" [ngModel]="style()" (ngModelChange)="setStyle($event)"
                            [allowEmpty]="false" ariaLabel="Print style">
              <ng-template #item let-o><i [class]="o.icon" aria-hidden="true"></i>&nbsp;{{ o.label }}</ng-template>
            </p-selectbutton>
          }
          <p-button label="Print / Save PDF" icon="pi pi-print" (onClick)="print()" />
          @if (v.voucherClass === 'QUOTATION' && v.status === 'POSTED' && auth.can('VCH_SALES')) {
            <p-button label="Make sales invoice" icon="pi pi-arrow-right" [outlined]="true" (onClick)="toInvoice()" />
          }
          @if (v.status === 'POSTED' && auth.can(look().menu)) {
            <p-button label="Change" icon="pi pi-pencil" [outlined]="true" [routerLink]="'/portal/vouchers/' + v.id + '/edit'" />
          }
          @if (v.status === 'POSTED' && auth.can('VCH_CANCEL')) {
            <p-button label="Cancel entry" icon="pi pi-ban" severity="danger" [text]="true" (onClick)="cancel()" />
          }
        </div>
      </div>
      @if (v.status === 'CANCELLED') { <p-message severity="warn" styleClass="page-message no-print">This entry is cancelled: it keeps its number and posts nothing.</p-message> }
      @if (v.voucherClass === 'QUOTATION' && v.status === 'POSTED') {
        <p-message severity="secondary" styleClass="page-message no-print">A quotation is an offer: it posts nothing to the books and moves no stock.</p-message>
      }
      @if (look().trade && !company.logo() && company.active()) {
        <p class="no-print logo-hint">No logo yet: add the company logo under <a routerLink="/portal/admin/companies">Administration › Companies</a> to print it here.</p>
      }

      @if (look().trade && style() === 'TABLE') {
        <app-table-doc [doc]="printDoc()!" />
      } @else if (look().trade && style() === 'DESIGN') {
        <app-design-doc [doc]="printDoc()!" />
      } @else {
      <article class="p-card doc">
        <header class="doc__head">
          @if (company.logo(); as logo) { <img class="doc__logo" [src]="logo" alt="" /> }
          <div class="doc__co">
            <h2>{{ company.active()?.legalName || company.active()?.name }}</h2>
            <p>{{ company.active()?.address }}</p>
            @if (company.active()?.gstNumber) { <p>GSTIN <b>{{ company.active()?.gstNumber }}</b> · State {{ stateName(company.active()?.stateCode) }}</p> }
            @if (company.active()?.contactNumber || company.active()?.email) { <p>{{ company.active()?.contactNumber }} {{ company.active()?.email }}</p> }
          </div>
          <div class="doc__title">
            <h3>{{ docTitle() }}</h3>
            <p>No. <b>{{ v.voucherNumber }}</b></p><p>Date <b>{{ v.voucherDate | day }}</b></p>
            @if (v.reference) { <p>Ref. {{ v.reference }}</p> }
          </div>
        </header>

        @if (look().trade) {
          <section class="doc__party">
            <div><small>{{ v.voucherClass === 'QUOTATION' ? 'Quotation for' : v.voucherClass === 'SALES' || v.voucherClass === 'CREDIT_NOTE' ? 'Bill to' : 'Supplier' }}</small>
              <b>{{ v.partyName }}</b><p>{{ v.partyAddress }}</p>@if (v.partyGstin) { <p>GSTIN {{ v.partyGstin }}</p> }
              @if (v.partyPhone && v.voucherClass === 'QUOTATION') { <p>Ph {{ v.partyPhone }}</p> }</div>
            <div><small>Place of supply</small><b>{{ stateName(v.placeOfSupply) }}</b><p>{{ v.interState ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)' }}</p></div>
          </section>
          @if (v.intro) {
            @let ip = introOf(v);
            <section class="intro-wrap">
              @if (ip.body) { <p class="intro">{{ ip.body }}</p> }
              @if (ip.signFor || ip.signAs) {
          <div class="signoff">@if (ip.signFor) { <div class="for">For {{ ip.signFor }}</div> }<div class="sig-space"></div><div>{{ ip.signAs || 'Authorised Signatory' }}</div></div>
        }
            </section>
          }
          <table class="tbl">
            <thead><tr><th>#</th><th>Item</th><th>HSN/SAC</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Disc %</th>
              <th class="num">Taxable</th><th class="num">GST %</th>@if (v.interState) { <th class="num">IGST</th> } @else { <th class="num">CGST</th><th class="num">SGST</th> }</tr></thead>
            <tbody>
              @for (l of v.lines; track l.lineNo) {
                <tr><td>{{ l.lineNo }}</td><td>{{ l.itemName }}@if (l.description) { <br /><small class="muted">{{ l.description }}</small> }</td>
                  <td>{{ l.hsnSac }}</td><td class="num">{{ qtyOf(l) }}</td><td class="num">{{ l.rate | money }}</td>
                  <td class="num">{{ l.discountPct ? l.discountPct : '' }}</td><td class="num">{{ l.amount | money }}</td><td class="num">{{ l.gstRate }}</td>
                  @if (v.interState) { <td class="num">{{ l.igst | money }}</td> } @else { <td class="num">{{ l.cgst | money }}</td><td class="num">{{ l.sgst | money }}</td> }</tr>
              }
            </tbody>
          </table>
          <section class="doc__foot">
            <div class="words"><small>Amount in words</small><p>{{ v.amountInWords }}</p>
              @if (v.voucherClass === 'SALES' && (company.active()?.bankAccountNumber || company.active()?.upiId)) {
                <small>Pay to</small>
                <p>{{ company.active()?.bankName }} A/c {{ company.active()?.bankAccountNumber }} · IFSC {{ company.active()?.ifscCode }}
                  @if (company.active()?.upiId) { <br />UPI {{ company.active()?.upiId }} }</p>
              }</div>
            <div class="sum">
              @if (disc().discount) {
                <div><span>Before discount</span><b>{{ disc().gross | money }}</b></div>
                @if (disc().lines) { <div><span>Discount on items</span><b>− {{ disc().lines | money }}</b></div> }
                @if (disc().bill) { <div><span>Discount on total@if (disc().billLabel) { ({{ disc().billLabel }}) }</span><b>− {{ disc().bill | money }}</b></div> }
              }
              <div><span>Taxable value</span><b>{{ v.taxableTotal | money }}</b></div>
              @if (v.cgstTotal) { <div><span>CGST</span><b>{{ v.cgstTotal | money }}</b></div><div><span>SGST</span><b>{{ v.sgstTotal | money }}</b></div> }
              @if (v.igstTotal) { <div><span>IGST</span><b>{{ v.igstTotal | money }}</b></div> }
              @if (v.roundOff) { <div><span>Round off</span><b>{{ v.roundOff | money }}</b></div> }
              <div class="grand"><span>Total</span><b>₹{{ v.grandTotal | money }}</b></div>
            </div>
          </section>
        } @else {
          <table class="tbl">
            <thead><tr><th>Account</th><th>Note</th><th class="num">Debit (₹)</th><th class="num">Credit (₹)</th></tr></thead>
            <tbody>
              @for (l of v.lines; track l.lineNo) {
                <tr><td>{{ l.ledgerName }}</td><td class="muted">{{ l.description }}</td>
                  <td class="num">{{ l.drCr === 'DR' ? (l.amount | money) : '' }}</td><td class="num">{{ l.drCr === 'CR' ? (l.amount | money) : '' }}</td></tr>
              }
            </tbody>
            <tfoot><tr><td colspan="2">{{ v.amountInWords }}</td><td class="num">{{ v.grandTotal | money }}</td><td class="num">{{ v.grandTotal | money }}</td></tr></tfoot>
          </table>
        }
        @for (c of costings(); track $index) {
          <div class="costing-p" [style.--doc-dark]="docC().dark" [style.--doc-accent]="docC().accent" [style.--doc-soft]="docC().soft">
            <app-costing-print [costing]="c.costing" [title]="c.title" /></div>
        }
        @if (v.narration) { <p class="narr"><small>{{ v.voucherClass === 'QUOTATION' ? 'Notes' : 'Narration' }}</small> {{ v.narration }}</p> }
        @if (terms().length) {
          <section class="narr"><small>Terms &amp; conditions</small><ol class="terms">@for (t of terms(); track $index) { <li>{{ t }}</li> }</ol></section>
        }
        <footer class="doc__sign"><span>{{ v.voucherClass === 'QUOTATION' ? 'Customer acceptance' : "Receiver's signature" }}</span><span>For {{ company.active()?.name }}<br /><br />Authorised signatory</span></footer>
      </article>
      }

      @if (v.postings.length) {
        <section class="p-card no-print">
          <h2>How it was posted</h2>
          <table class="tbl"><thead><tr><th>Ledger</th><th class="num">Debit (₹)</th><th class="num">Credit (₹)</th></tr></thead>
            <tbody>@for (p of v.postings; track $index) { <tr><td>{{ p.ledgerName }}</td><td class="num">{{ p.debit | money }}</td><td class="num">{{ p.credit | money }}</td></tr> }</tbody>
          </table>
        </section>
      }
    } @else if (error()) { <section class="p-card"><p class="neg">{{ error() }}</p></section> }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 4px; font-size: .85rem; color: var(--brass-dark); text-decoration: none; }
    .doc { font-size: .9rem; }
    .doc__head { display: flex; justify-content: space-between; gap: 20px; border-bottom: 2px solid var(--brass); padding-bottom: 14px; margin-bottom: 14px; align-items: center; }
    .doc__logo { width: 92px; height: 92px; object-fit: contain; flex: none; }
    .doc__co { flex: 1; }
    .terms { margin: 4px 0 0; padding-left: 20px; }
    .intro { white-space: pre-line; margin: 0; line-height: 1.55; }
    .intro-wrap { margin: 0 0 14px; }
    .signoff { margin: 16px 0 4px; break-inside: avoid; page-break-inside: avoid; }
    .signoff .for { font-weight: 700; font-size: 12.5px; letter-spacing: .04em; }
    .signoff .sig-space { height: 60px; }
    .costing-p { margin-top: 12px; }
    .logo-hint { margin: -4px 0 12px; font-size: .82rem; color: var(--muted); }
    .logo-hint a { color: var(--brass-dark); }
    :host ::ng-deep .p-selectbutton .p-togglebutton { font-size: .8rem; }
    .doc__head h2 { font-size: 1.3rem; margin: 0 0 4px; }
    .doc__head p { margin: 0; color: var(--muted); }
    .doc__title { text-align: right; }
    .doc__title h3 { margin: 0 0 6px; color: var(--brass-dark); letter-spacing: .08em; text-transform: uppercase; font-size: 1rem; }
    .doc__title p { margin: 0; }
    .doc__party { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; margin-bottom: 14px; }
    .doc__party small, .words small, .narr small { display: block; color: var(--muted); text-transform: uppercase; letter-spacing: .1em; font-size: .66rem; font-weight: 700; }
    .doc__party p { margin: 0; color: var(--muted); }
    .doc__foot { display: flex; justify-content: space-between; gap: 20px; margin-top: 14px; flex-wrap: wrap; }
    .words p { margin: 2px 0 10px; }
    .sum { min-width: 260px; display: grid; gap: 4px; }
    .sum div { display: flex; justify-content: space-between; gap: 16px; font-variant-numeric: tabular-nums; }
    .sum span { color: var(--muted); }
    .sum .grand { border-top: 2px solid var(--line); padding-top: 6px; font-size: 1.1rem; }
    .narr { margin: 14px 0 0; }
    .doc__sign { display: flex; justify-content: space-between; margin-top: 40px; color: var(--muted); font-size: .8rem; text-align: right; }
  `,
})
export class VoucherViewPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  protected readonly company = inject(CompanyService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  readonly id = input.required<string>();
  protected readonly v = signal<Voucher | null>(null);
  protected readonly error = signal('');
  protected readonly look = computed(() => VOUCHER_LOOK[this.v()?.voucherClass ?? 'SALES']);
  protected readonly docTitle = computed(() => {
    const c = this.v()?.voucherClass;
    if (c === 'SALES') return this.company.active()?.gstNumber ? 'Tax invoice' : 'Invoice';
    if (c === 'PURCHASE') return 'Purchase bill';
    if (c === 'CREDIT_NOTE') return 'Credit note';
    if (c === 'DEBIT_NOTE') return 'Debit note';
    if (c === 'QUOTATION') return 'Quotation';
    return `${VOUCHER_LOOK[c ?? 'JOURNAL'].formal} voucher`;
  });

  protected readonly styles = STYLES;
  protected readonly disc = computed(() => (this.v() ? discountOf(this.v()!) : { gross: 0, discount: 0, bill: 0, lines: 0, billLabel: '' }));
  protected readonly qtyOf = qtyWithPieces;
  protected readonly docC = computed(() => docColors(this.company.active()));
  /** Costings ticked "Show on the printed PDF", with what they are the costing of. */
  protected readonly costings = computed(() => (this.v() ? printLines(this.v()!) : [])
    .filter((p) => p.costing).map((p) => ({ costing: p.costing!, title: `${p.l.lineNo}. ${p.design ? p.design.label + ' ' : ''}${p.l.itemName ?? ''}` })));
  /** The print style, remembered per entry type in this browser. */
  protected readonly style = signal<PrintStyle>('CLASSIC');
  /** The note before the items, with its sign-off split off to print as a signature block. */
  protected introOf(v: Voucher) {
    return introParts(v.intro, this.company.active()?.legalName || this.company.active()?.name);
  }

  protected readonly terms = computed(() => (this.v()?.terms ?? '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean));
  protected readonly printDoc = computed<PrintDoc | null>(() => {
    const v = this.v();
    return v ? { v, company: this.company.active(), logo: this.company.logo(), title: this.docTitle() } : null;
  });

  constructor() {
    effect(() => {
      const v = this.v();
      if (v) this.style.set(readStyle(v.voucherClass, v.lines.some((l) => !!l.design)));
    });
  }

  ngOnInit(): void {
    this.api.voucher(Number(this.id())).subscribe({ next: (v) => this.v.set(v), error: (e) => this.error.set(apiProblem(e).message) });
  }

  protected setStyle(s: PrintStyle): void {
    if (!s) return;
    this.style.set(s);
    try {
      localStorage.setItem(STYLE_KEY + this.v()!.voucherClass, s);
    } catch { /* private window: not remembered */ }
  }

  protected toInvoice(): void {
    this.router.navigate(['/portal/vouchers/new/SALES'], { queryParams: { from: this.v()!.id } });
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    const k = keyName(e);
    if (k === 'Ctrl+P') {
      e.preventDefault();
      this.print();
    } else if (k === 'Alt+E' && this.v()?.status === 'POSTED') {
      e.preventDefault();
      this.router.navigateByUrl(`/portal/vouchers/${this.v()!.id}/edit`);
    }
  }

  protected stateName(code?: string | null): string {
    return STATES.find((s) => s.code === code)?.name ?? code ?? '';
  }

  /** The browser's print dialog; "Save as PDF" there names the file after the document (Quotation QTN-5 Customer 30-11-2026). */
  protected print(): void {
    const v = this.v();
    if (!v) { window.print(); return; }
    printAs([this.docTitle(), v.voucherNumber.replace(/\//g, '-'), v.partyName, fileDate(v.voucherDate)].filter(Boolean).join(' '));
  }

  protected cancel(): void {
    const v = this.v()!;
    this.confirm.confirm({
      header: 'Cancel this entry?', message: `${this.look().title} ${v.voucherNumber} will post nothing; its number stays used. This cannot be undone.`,
      acceptLabel: 'Cancel entry', rejectLabel: 'Keep it', acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.api.cancelVoucher(v.id!).subscribe({
        next: (c) => { this.v.set(c); this.toast.add({ severity: 'success', summary: 'Entry cancelled' }); },
        error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
      }),
    });
  }
}

/** The style last used for this entry type; a quotation with drawings opens in the Design style the first time. */
function readStyle(c: VoucherClass, hasDrawings: boolean): PrintStyle {
  try {
    const s = localStorage.getItem(STYLE_KEY + c) as PrintStyle | null;
    if (s && STYLES.some((x) => x.value === s)) return s;
  } catch { /* private window */ }
  return hasDrawings ? 'DESIGN' : c === 'QUOTATION' ? 'TABLE' : 'CLASSIC';
}

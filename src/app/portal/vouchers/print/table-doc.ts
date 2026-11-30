/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, input } from '@angular/core';
import { sizeText } from '../../drawings/design';
import { CostingPrint } from './costing-print';
import { bankRows, discountOf, introParts, docColors, dmy, lineValue, n2, PrintDoc, printLines, points, qtyWithPieces, singleRate, stateName } from './print-doc';

/**
 * The Table style: the letterhead with the logo in a bordered box, the customer and document details, every item in a
 * ruled table (SL No, particulars with their points, HSN, quantity, rate, amount), the GST and total rows, the amount
 * in words, the terms, the bank details and the signatures.
 */
@Component({
  selector: 'app-table-doc',
  imports: [CostingPrint],
  host: {
    '[style.--doc-dark]': 'colors().dark', '[style.--doc-accent]': 'colors().accent',
    '[style.--doc-soft]': 'colors().soft', '[style.--doc-label]': 'colors().label', '[style.--doc-rule]': 'colors().rule',
  },
  template: `
    @let d = doc();
    @let v = d.v;
    <article class="tdoc">
      <table class="box head">
        <tr>
          <td class="logo">@if (d.logo) { <img [src]="d.logo" alt="" /> }</td>
          <td class="co">
            <div class="name">{{ d.company?.legalName || d.company?.name }}</div>
            @if (d.company?.address) { <div>{{ d.company!.address }}</div> }
            @if (contact()) { <div>{{ contact() }}</div> }
            @if (d.company?.gstNumber) { <div class="b">GSTIN: {{ d.company!.gstNumber }}@if (d.company?.pan) { &nbsp;·&nbsp; PAN: {{ d.company!.pan }} }</div> }
          </td>
        </tr>
        <tr><td colspan="2" class="title">{{ d.title }}</td></tr>
      </table>

      <table class="box info">
        <colgroup><col style="width: 60%" /><col /></colgroup>
        <tr><td><span class="k">{{ v.voucherClass === 'PURCHASE' || v.voucherClass === 'DEBIT_NOTE' ? 'Supplier' : 'To' }}</span>
              <b>{{ v.partyName }}</b>@if (v.partyAddress) { <div class="pre">{{ v.partyAddress }}</div> }
              @if (v.partyGstin) { <div>GSTIN: {{ v.partyGstin }}</div> }
              @if (v.partyPhone && v.voucherClass === 'QUOTATION') { <div>Ph: {{ v.partyPhone }}</div> }</td>
            <td>
              <div><span class="k2">{{ v.voucherClass === 'QUOTATION' ? 'Quot. No' : 'No.' }}</span>: <b>{{ v.voucherNumber }}</b></div>
              <div><span class="k2">Date</span>: {{ date() }}</div>
              @if (v.reference) { <div><span class="k2">Ref.</span>: {{ v.reference }}</div> }
              <div><span class="k2">Place of supply</span>: {{ pos() }}</div>
            </td></tr>
      </table>

      @if (v.intro) {
        @let ip = intro();
        <table class="box"><tr><td class="intro">
          @if (ip.body) { <div class="pre">{{ ip.body }}</div> }
          @if (ip.signFor || ip.signAs) {
          <div class="signoff">@if (ip.signFor) { <div class="for">For {{ ip.signFor }}</div> }<div class="sig-space"></div><div>{{ ip.signAs || 'Authorised Signatory' }}</div></div>
        }
        </td></tr></table>
      }

      <table class="box pt">
        <colgroup><col style="width: 6%" /><col /><col style="width: 10%" /><col style="width: 11%" /><col style="width: 12%" />@if (anyDisc()) { <col style="width: 7%" /> }<col style="width: 14%" /></colgroup>
        <thead><tr><th>SL No</th><th>Particulars</th><th>HSN/SAC</th><th>Qty</th><th>Rate</th>@if (anyDisc()) { <th>Disc %</th> }<th>Amount</th></tr></thead>
        <tbody>
          @for (r of rows(); track $index) {
            <tr class="keep">
              <td class="ctr b">{{ $index + 1 }}</td>
              <td><div class="b">{{ r.name }}</div>@for (p of r.points; track $index) { <div class="pl">* {{ p }}</div> }</td>
              <td class="ctr">{{ r.hsn }}</td>
              <td class="ctr">{{ r.qty }}</td>
              <td class="r">{{ r.rate }}</td>
              @if (anyDisc()) { <td class="ctr">{{ r.disc }}</td> }
              <td class="r">{{ r.amount }}</td>
            </tr>
            @if (r.costing; as c) {
              <tr class="keep"><td></td><td [attr.colspan]="span()"><app-costing-print [costing]="c" [title]="r.name" /></td></tr>
            }
          }
          @if (disc().discount) {
            <tr class="ft"><td [attr.colspan]="span()" class="r">Total before discount</td><td class="r">{{ n(disc().gross) }}</td></tr>
            @if (disc().lines) { <tr class="ft"><td [attr.colspan]="span()" class="r">Less: discount on items</td><td class="r">− {{ n(disc().lines) }}</td></tr> }
            @if (disc().bill) { <tr class="ft"><td [attr.colspan]="span()" class="r">Less: discount on total@if (disc().billLabel) { ({{ disc().billLabel }}) }</td><td class="r">− {{ n(disc().bill) }}</td></tr> }
          }
          <tr class="ft"><td [attr.colspan]="span()" class="r b">Taxable value</td><td class="r b">{{ n(v.taxableTotal) }}</td></tr>
          @if (v.cgstTotal) {
            <tr class="ft"><td [attr.colspan]="span()" class="r">CGST@if (rate(); as g) { ({{ g / 2 }}%) }</td><td class="r">{{ n(v.cgstTotal) }}</td></tr>
            <tr class="ft"><td [attr.colspan]="span()" class="r">SGST@if (rate(); as g) { ({{ g / 2 }}%) }</td><td class="r">{{ n(v.sgstTotal) }}</td></tr>
          }
          @if (v.igstTotal) { <tr class="ft"><td [attr.colspan]="span()" class="r">IGST@if (rate(); as g) { ({{ g }}%) }</td><td class="r">{{ n(v.igstTotal) }}</td></tr> }
          @if (v.roundOff) { <tr class="ft"><td [attr.colspan]="span()" class="r">Round off</td><td class="r">{{ n(v.roundOff) }}</td></tr> }
          <tr class="ft grand"><td [attr.colspan]="span()" class="r b">TOTAL</td><td class="r b">₹ {{ n(v.grandTotal) }}</td></tr>
          <tr><td [attr.colspan]="span() + 1" class="b small">Amount in words: {{ v.amountInWords }}</td></tr>
        </tbody>
      </table>

      @if (v.narration) { <p class="note"><b>Note:</b> {{ v.narration }}</p> }
      @if (terms().length) {
        <section class="terms keep"><h4>Terms &amp; Conditions</h4>
          <ol>@for (t of terms(); track $index) { <li>{{ t }}</li> }</ol></section>
      }
      @if (bank().length && v.voucherClass !== 'PURCHASE' && v.voucherClass !== 'DEBIT_NOTE') {
        <section class="bank keep"><h4>Bank details</h4>
          @for (b of bank(); track b[0]) { <div><span>{{ b[0] }}</span>: {{ b[1] }}</div> }</section>
      }
      <footer class="signs keep">
        <span>{{ v.voucherClass === 'QUOTATION' ? 'Customer acceptance' : "Receiver's signature" }}</span>
        <span class="r">For <b>{{ d.company?.legalName || d.company?.name }}</b><br /><br /><br />Authorised signatory</span>
      </footer>
    </article>
  `,
  styles: `
    :host { display: block; }
    .tdoc { background: #fff; color: #111; font: 12px/1.45 'Segoe UI', Helvetica, Arial, sans-serif; padding: 22px; border: 1px solid var(--line);
      border-radius: 12px; box-shadow: var(--shadow); }
    table.box { width: 100%; border-collapse: collapse; }
    table.box + table.box { margin-top: -1px; }
    .box td, .box th { border: 1px solid #3a3a3a; padding: 5px 7px; vertical-align: top; overflow-wrap: anywhere; }
    .head .logo { width: 128px; text-align: center; vertical-align: middle; }
    .head .logo img { width: 112px; height: 112px; object-fit: contain; display: block; margin: 0 auto; }
    .head .co { text-align: center; vertical-align: middle; font-size: 11.5px; }
    .head .co .name { font-size: 20px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 4px; color: #111; }
    .title { text-align: center; font-weight: 800; letter-spacing: .3em; text-transform: uppercase; font-size: 14px; background: var(--doc-dark); color: var(--doc-accent);
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .info .k { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .12em; color: var(--doc-label); font-weight: 700; }
    .info .k2 { display: inline-block; min-width: 96px; color: #444; }
    .pre { white-space: pre-line; }
    .intro { padding: 8px 10px; font-size: 12px; line-height: 1.55; }
    .signoff { margin: 16px 0 4px; break-inside: avoid; page-break-inside: avoid; }
    .signoff .for { font-weight: 700; font-size: 12.5px; letter-spacing: .04em; }
    .signoff .sig-space { height: 60px; }
    .pt th { background: var(--doc-soft); font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; text-align: center;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pt .pl { font-size: 11px; color: #333; }
    .ctr { text-align: center; }
    .r { text-align: right; font-variant-numeric: tabular-nums; }
    .b { font-weight: 700; }
    .small { font-size: 11px; }
    .ft td { border-top-style: solid; }
    .grand td { font-size: 14px; background: var(--doc-soft); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .note { margin: 10px 0 0; }
    h4 { margin: 14px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .1em; color: var(--doc-label); }
    .terms ol { margin: 0; padding-left: 20px; }
    .terms li { margin-bottom: 2px; }
    .bank div { display: grid; grid-template-columns: 110px 1fr; }
    .signs { display: flex; justify-content: space-between; gap: 20px; margin-top: 34px; font-size: 12px; }
    .keep { break-inside: avoid; page-break-inside: avoid; }
    tr.keep { break-inside: avoid; page-break-inside: avoid; }
    @media print { .tdoc { border: 0; box-shadow: none; border-radius: 0; padding: 0; } .pt thead { display: table-header-group; } }
  `,
})
export class TableDoc {
  readonly doc = input.required<PrintDoc>();

  protected readonly date = computed(() => dmy(this.doc().v.voucherDate));
  protected readonly pos = computed(() => stateName(this.doc().v.placeOfSupply));
  protected readonly rate = computed(() => singleRate(this.doc().v));
  protected readonly disc = computed(() => discountOf(this.doc().v));
  protected readonly anyDisc = computed(() => this.doc().v.lines.some((l) => l.discountPct));
  /** Columns before the amount column. */
  protected readonly span = computed(() => (this.anyDisc() ? 6 : 5));
  protected readonly terms = computed(() => points(this.doc().v.terms));
  protected readonly intro = computed(() => introParts(this.doc().v.intro, this.doc().company?.legalName || this.doc().company?.name));
  protected readonly bank = computed(() => bankRows(this.doc().company));
  protected readonly contact = computed(() => {
    const c = this.doc().company;
    return [c?.contactNumber && `Ph: ${c.contactNumber}`, c?.email && `Email: ${c.email}`].filter(Boolean).join('  ·  ');
  });

  protected readonly colors = computed(() => docColors(this.doc().company));
  protected readonly rows = computed(() => printLines(this.doc().v).map(({ l, design, costing }) => ({
    name: l.itemName ?? '',
    points: [
      ...(design ? [`${design.label}${design.location ? ' – ' + design.location : ''}: ${sizeText(design)}`] : []),
      ...points(l.description),
    ],
    hsn: l.hsnSac ?? '',
    qty: qtyWithPieces(l),
    rate: n2(l.rate),
    disc: l.discountPct ? `${l.discountPct}` : '',
    amount: n2(lineValue(l, this.doc().v)),
    costing,
  })));

  protected n(v: number | null | undefined): string {
    return n2(v);
  }
}

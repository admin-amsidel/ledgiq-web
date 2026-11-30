/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, input } from '@angular/core';
import { Design, specOf, sqftOf } from '../../drawings/design';
import { Costing } from '../../drawings/costing';
import { Drawing } from '../../drawings/drawing';
import { CostingPrint } from './costing-print';
import { bankRows, discountOf, introParts, docColors, dmy, lineValue, drawnTotals, isAreaUnit, n2, PrintDoc, printLines, points, qtyText, singleRate, stateName } from './print-doc';

interface Block {
  no: number;
  name: string;
  hsn: string;
  qty: number;
  unit: string;
  rate: number;
  disc: number;
  amount: number;
  gstRate: number;
  notes: string[];
  design: Design | null;
  /** Its costing, when it is to be printed. */
  costing: Costing | null;
  spec?: ReturnType<typeof specOf>;
  /** Square feet of one piece. */
  sqft?: number;
  /** The line's value over its area. */
  perSqft?: number;
  /** The price of one piece after discount. */
  unitPrice?: number;
  /** Billed by area: the pieces (qty is then the area). */
  pieces?: number;
  byArea?: boolean;
  profile?: string[];
}

/**
 * The Design style: the letterhead on every printed page, the customer, then a block per door or window with its
 * details, the front and top drawings with their sizes, the computed values (area, value per sq ft, unit price) and
 * the profile; other items in a short table; the total with the pieces and area; the terms, bank details and the
 * customer's acceptance.
 */
@Component({
  selector: 'app-design-doc',
  imports: [Drawing, CostingPrint],
  host: {
    '[style.--doc-dark]': 'colors().dark', '[style.--doc-accent]': 'colors().accent',
    '[style.--doc-soft]': 'colors().soft', '[style.--doc-label]': 'colors().label', '[style.--doc-rule]': 'colors().rule',
  },
  template: `
    @let d = doc();
    @let v = d.v;
    <table class="ddoc">
      <thead>
        <tr><td>
          <header class="dh">
            @if (d.logo) { <img [src]="d.logo" alt="" /> } @else { <span></span> }
            <div class="co">
              <b class="name">{{ d.company?.legalName || d.company?.name }}</b>
              @if (d.company?.address) { <span>{{ d.company!.address }}</span> }
              @if (d.company?.contactNumber) { <span>Contact No. : {{ d.company!.contactNumber }}</span> }
              @if (d.company?.email) { <span>Email : {{ d.company!.email }}</span> }
              @if (d.company?.gstNumber) { <span>GSTIN : {{ d.company!.gstNumber }}</span> }
            </div>
          </header>
          <div class="rule"></div>
          <div class="qline"><b>{{ d.title }}</b> No. : {{ v.voucherNumber }} &nbsp;/&nbsp; Customer : {{ v.partyName }} &nbsp;/&nbsp; Date : {{ date() }}</div>
        </td></tr>
      </thead>
      <tbody><tr><td>

        <section class="to">
          <div><span class="k">To</span><b>{{ v.partyName }}</b>@if (v.partyAddress) { <div class="pre">{{ v.partyAddress }}</div> }
            @if (v.partyGstin) { <div>GSTIN : {{ v.partyGstin }}</div> }
            @if (v.partyPhone && v.voucherClass === 'QUOTATION') { <div>Ph : {{ v.partyPhone }}</div> }</div>
          <div class="meta"><div><span>Place of supply</span>{{ pos() }}</div>@if (v.reference) { <div><span>Ref.</span>{{ v.reference }}</div> }
            <div><span>Items</span>{{ blocks().length }}</div></div>
        </section>

        @if (v.intro) {
          @let ip = intro();
          <section class="intro">
            @if (ip.body) { <div class="pre">{{ ip.body }}</div> }
            @if (ip.signFor || ip.signAs) {
          <div class="signoff">@if (ip.signFor) { <div class="for">For {{ ip.signFor }}</div> }<div class="sig-space"></div><div>{{ ip.signAs || 'Authorised Signatory' }}</div></div>
        }
          </section>
        }

        @for (b of drawn(); track b.no) {
          @let ds = b.design!;
          <section class="win">
            <table class="grid">
              <colgroup><col style="width: 13%" /><col style="width: 34%" /><col style="width: 17%" /><col /></colgroup>
              <tr><th>Code :</th><td class="b">{{ ds.label }}</td><th>Size :</th><td class="b">W = {{ ds.width }} mm; H = {{ ds.height }} mm</td></tr>
              <tr><th>Name :</th><td>{{ b.name }}</td><th>Profile System :</th><td>{{ b.spec!.seriesName }} ({{ b.spec!.material }})</td></tr>
              <tr><th>Location :</th><td>{{ ds.location || '-' }}</td><th>Glass :</th><td>{{ b.spec!.glass }}</td></tr>
              @if (b.spec!.shutters) {
                <tr><th>Shutters :</th><td>{{ ds.columns.length }} Nos</td><th>Shutter Widths :</th><td class="hl">{{ b.spec!.shutters }}</td></tr>
              }
            </table>
            <div class="wrow">
              <div class="wpic">
                <app-drawing [design]="ds" view="front" style="--max-h: 260px" />
                <app-drawing [design]="ds" view="top" [labels]="false" style="--max-h: 120px" />
                <span class="cap">View from outside · front and top views, sizes in mm</span>
              </div>
              <div class="wdata">
                <table class="grid">
                  <colgroup><col style="width: 58%" /><col style="width: 26%" /><col /></colgroup>
                  <tr><th colspan="3" class="subh">Computed Values</th></tr>
                  <tr><td>Sq.Ft. per piece</td><td class="r">{{ b.sqft!.toFixed(2) }}</td><td>Sq.Ft.</td></tr>
                  <tr><td>Value per Sq.Ft.</td><td class="r">{{ n(b.perSqft) }}</td><td>INR</td></tr>
                  <tr><td>Unit Price</td><td class="r">{{ n(b.unitPrice) }}</td><td>INR</td></tr>
                  @if (b.byArea) {
                    <tr><td>Pieces</td><td class="r">{{ qty(b.pieces!) }}</td><td>Pcs</td></tr>
                    <tr><td>Billed area</td><td class="r">{{ qty(b.qty) }}</td><td>{{ b.unit }}</td></tr>
                    <tr><td>Rate per {{ b.unit }}</td><td class="r">{{ n(b.rate) }}</td><td>INR</td></tr>
                  } @else {
                    <tr><td>Quantity</td><td class="r">{{ qty(b.qty) }}</td><td>{{ b.unit || 'Nos' }}</td></tr>
                  }
                  @if (b.disc) { <tr><td>Discount</td><td class="r">{{ b.disc }}</td><td>%</td></tr> }
                  <tr><td>Value (before GST)</td><td class="r b">{{ n(b.amount) }}</td><td>INR</td></tr>
                  @if (b.gstRate) { <tr><td>GST</td><td class="r">{{ b.gstRate }}</td><td>%</td></tr> }
                </table>
                <div class="spec">
                  <div class="subh">Profile &amp; specification</div>
                  <div class="spec-body">@for (p of b.profile; track $index) { <div>{{ p }}</div> }</div>
                  @if (b.hsn) { <div class="spec-hsn">HSN/SAC : {{ b.hsn }}</div> }
                </div>
                @if (b.costing; as c) { <app-costing-print [costing]="c" [compact]="true" class="in-block" /> }
              </div>
            </div>
          </section>
        }

        @if (plain().length) {
          <section class="win">
            <table class="grid items">
              <colgroup><col style="width: 6%" /><col /><col style="width: 11%" /><col style="width: 13%" /><col style="width: 13%" /><col style="width: 15%" /></colgroup>
              <tr><th class="subh" colspan="6">{{ drawn().length ? 'Other items' : 'Items' }}</th></tr>
              <tr><th>#</th><th>Particulars</th><th>HSN/SAC</th><th class="r">Quantity</th><th class="r">Rate</th><th class="r">Value (INR)</th></tr>
              @for (b of plain(); track b.no) {
                <tr><td>{{ b.no }}</td><td><b>{{ b.name }}</b>@for (p of b.notes; track $index) { <div>* {{ p }}</div> }</td><td>{{ b.hsn }}</td>
                  <td class="r">{{ qty(b.qty) }} {{ b.unit }}</td><td class="r">{{ n(b.rate) }}@if (b.disc) { <div class="muted">less {{ b.disc }}%</div> }</td>
                  <td class="r">{{ n(b.amount) }}</td></tr>
                @if (b.costing; as c) { <tr><td></td><td colspan="5"><app-costing-print [costing]="c" [title]="b.name" /></td></tr> }
              }
            </table>
          </section>
        }

        <section class="win total">
          <table class="grid">
            <colgroup><col style="width: 68%" /><col style="width: 22%" /><col /></colgroup>
            <tr><th colspan="3" class="subh">{{ v.voucherClass === 'QUOTATION' ? 'Quote Total' : 'Invoice Total' }}</th></tr>
            @if (totals().pieces) {
              <tr class="b"><td>No. of doors / windows</td><td class="r">{{ qty(totals().pieces) }}</td><td>Pcs</td></tr>
              <tr class="b"><td>Total area</td><td class="r">{{ totals().sqft.toFixed(2) }}</td><td>Sq.Ft.</td></tr>
            }
            @if (disc().discount) {
              <tr><td>Total before discount</td><td class="r">{{ n(disc().gross) }}</td><td>INR</td></tr>
              @if (disc().lines) { <tr><td>Less: discount on items</td><td class="r">− {{ n(disc().lines) }}</td><td>INR</td></tr> }
              @if (disc().bill) { <tr><td>Less: discount on total@if (disc().billLabel) { ({{ disc().billLabel }}) }</td><td class="r">− {{ n(disc().bill) }}</td><td>INR</td></tr> }
            }
            <tr><td>Taxable value</td><td class="r">{{ n(v.taxableTotal) }}</td><td>INR</td></tr>
            @if (v.cgstTotal) {
              <tr><td>CGST@if (rate(); as g) { ({{ g / 2 }}%) }</td><td class="r">{{ n(v.cgstTotal) }}</td><td>INR</td></tr>
              <tr><td>SGST@if (rate(); as g) { ({{ g / 2 }}%) }</td><td class="r">{{ n(v.sgstTotal) }}</td><td>INR</td></tr>
            }
            @if (v.igstTotal) { <tr><td>IGST@if (rate(); as g) { ({{ g }}%) }</td><td class="r">{{ n(v.igstTotal) }}</td><td>INR</td></tr> }
            @if (v.roundOff) { <tr><td>Round off</td><td class="r">{{ n(v.roundOff) }}</td><td>INR</td></tr> }
            <tr class="b grand"><td>Grand Total</td><td class="r">{{ n(v.grandTotal) }}</td><td>INR</td></tr>
            @if (totals().sqft) {
              <tr><td>Average price per Sq.Ft. without GST</td><td class="r">{{ n(drawnValue() / totals().sqft) }}</td><td>INR</td></tr>
            }
            <tr class="b"><td colspan="3">Amount in words: {{ v.amountInWords }}</td></tr>
          </table>
        </section>

        <section class="terms">
          @if (v.narration) { <p><b>Note :</b> {{ v.narration }}</p> }
          @if (terms().length) {
            <h4>Terms and Conditions :-</h4>
            @for (t of terms(); track $index) { <div class="li"><span>{{ $index + 1 }}.</span>{{ t }}</div> }
          }
          @if (bank().length && v.voucherClass !== 'PURCHASE' && v.voucherClass !== 'DEBIT_NOTE') {
            <div class="bank"><b>Bank Details :</b>@for (r of bank(); track r[0]) { <div><span>{{ r[0] }}</span>:&nbsp; {{ r[1] }}</div> }</div>
          }
          @if (v.voucherClass === 'QUOTATION') {
            <p class="accept">I hereby accept the estimate as per the above mentioned price and specifications. I have read and understood the terms &amp; conditions and agree to them.</p>
          }
          <div class="signs"><span>For <b>{{ d.company?.legalName || d.company?.name }}</b><br /><br /><br />Authorised Signatory</span>
            <span class="r"><br /><br /><br />{{ v.voucherClass === 'QUOTATION' ? 'Signature of Customer' : "Receiver's signature" }}</span></div>
        </section>

      </td></tr></tbody>
    </table>
  `,
  styles: `
    :host { display: block; }
    /* fixed layout: the document is exactly the page (or screen) width; its contents shrink to fit, never widen it */
    .ddoc { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; background: #fff; color: #111; font: 12px/1.4 'Segoe UI', Helvetica, Arial, sans-serif;
      border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); }
    .ddoc > thead > tr > td, .ddoc > tbody > tr > td { padding: 16px 20px; }
    .ddoc > tbody > tr > td { padding-top: 0; }
    .dh { display: flex; justify-content: space-between; gap: 16px; align-items: center; }
    .dh > *, .to > * { min-width: 0; }
    .dh img { width: 108px; height: 108px; object-fit: contain; }
    .co { display: grid; justify-items: end; text-align: right; font-size: 11px; max-width: 440px; }
    .co .name { font-size: 17px; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 4px; }
    .rule { height: 3px; background: var(--doc-rule); margin: 8px 0 4px;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .qline { text-align: right; font-size: 11px; margin-bottom: 10px; }
    .qline b { text-transform: uppercase; letter-spacing: .08em; }
    .to { display: flex; justify-content: space-between; gap: 20px; margin-bottom: 12px; }
    .to .k { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .12em; color: var(--doc-label); font-weight: 700; }
    .to .meta { display: grid; gap: 2px; align-content: start; }
    .to .meta span { display: inline-block; min-width: 110px; color: #555; }
    .pre { white-space: pre-line; }
    .intro { margin: 0 0 14px; font-size: 12px; line-height: 1.6; }
    .signoff { margin: 16px 0 4px; break-inside: avoid; page-break-inside: avoid; }
    .signoff .for { font-weight: 700; font-size: 12.5px; letter-spacing: .04em; }
    .signoff .sig-space { height: 60px; }
    .b { font-weight: 700; }
    .muted { color: #666; font-size: 10.5px; }
    .win { margin: 0 0 14px; break-inside: avoid; page-break-inside: avoid; }
    table.grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
    table.grid + table.grid { margin-top: -1px; }
    .grid th, .grid td { overflow-wrap: anywhere; border: 1px solid #5a5a5a; padding: 3px 6px; text-align: left; vertical-align: middle; font-size: 11.5px; }
    .grid th { background: var(--doc-soft); font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .grid th.subh { background: var(--doc-dark); color: var(--doc-accent); letter-spacing: .06em; }
    .grid .r { text-align: right; font-variant-numeric: tabular-nums; }
    .grid td.top { vertical-align: top; }
    .grid .hl { background: var(--doc-soft); font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .grid tr.grand td { background: var(--doc-soft); font-size: 13px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .wrow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); margin-top: -1px; }
    .wpic, .wdata { min-width: 0; }
    .wpic app-drawing { max-width: 100%; overflow: hidden; }
    .wpic { border: 1px solid #5a5a5a; border-right: 0; padding: 8px; display: grid; gap: 6px; align-content: start; }
    .wpic .cap { text-align: center; font-size: 10.5px; color: #444; }
    .wdata { display: flex; flex-direction: column; }
    /* the specification box fills the column down to the bottom of the drawing beside it */
    .spec { flex: 1 1 auto; display: flex; flex-direction: column; border: 1px solid #5a5a5a; margin-top: -1px; font-size: 11.5px; }
    .spec .subh { background: var(--doc-dark); color: var(--doc-accent); font-weight: 700; letter-spacing: .06em; padding: 3px 6px;
      border-bottom: 1px solid #5a5a5a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .spec-body { flex: 1 1 auto; padding: 3px 6px; }
    .spec-hsn { border-top: 1px solid #5a5a5a; padding: 3px 6px; }
    .wdata app-costing-print.in-block { margin-top: -1px; }
    .terms { font-size: 11.5px; padding-top: 4px; break-inside: avoid; page-break-inside: avoid; }
    .terms h4 { font-size: 12.5px; text-decoration: underline; margin: 10px 0 8px; }
    .li { display: grid; grid-template-columns: 24px 1fr; margin-bottom: 4px; }
    .li > span { text-align: right; padding-right: 6px; }
    .bank { margin: 8px 0 10px; }
    .bank div { display: grid; grid-template-columns: 110px 1fr; margin-left: 24px; }
    .accept { margin-top: 16px; }
    .signs { display: flex; justify-content: space-between; margin-top: 30px; font-size: 12px; }
    .signs .r { text-align: right; }
    @media screen and (max-width: 760px) { .wrow { grid-template-columns: 1fr; } .wpic { border-right: 1px solid #5a5a5a; border-bottom: 0; } .to { flex-direction: column; } }
    @media print {
      .ddoc { border: 0; box-shadow: none; border-radius: 0; }
      .ddoc > thead > tr > td, .ddoc > tbody > tr > td { padding-left: 0; padding-right: 0; }
      .ddoc > thead { display: table-header-group; }
      .wrow { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .wpic { border-right: 0; border-bottom: 1px solid #5a5a5a; }
    }
  `,
})
export class DesignDoc {
  readonly doc = input.required<PrintDoc>();

  protected readonly date = computed(() => dmy(this.doc().v.voucherDate));
  protected readonly pos = computed(() => stateName(this.doc().v.placeOfSupply));
  protected readonly rate = computed(() => singleRate(this.doc().v));
  protected readonly terms = computed(() => points(this.doc().v.terms));
  protected readonly bank = computed(() => bankRows(this.doc().company));
  protected readonly intro = computed(() => introParts(this.doc().v.intro, this.doc().company?.legalName || this.doc().company?.name));
  protected readonly totals = computed(() => drawnTotals(printLines(this.doc().v)));
  protected readonly disc = computed(() => discountOf(this.doc().v));

  protected readonly colors = computed(() => docColors(this.doc().company));
  protected readonly blocks = computed<Block[]>(() => printLines(this.doc().v).map(({ l, design, costing }, i) => {
    const b: Block = {
      no: i + 1, name: l.itemName ?? '', hsn: l.hsnSac ?? '', qty: l.qty ?? 0, unit: l.unit ?? '', rate: l.rate ?? 0,
      disc: l.discountPct ?? 0, amount: lineValue(l, this.doc().v), gstRate: l.gstRate, notes: points(l.description), design, costing,
    };
    if (!design) return b;
    const spec = specOf(design);
    const sqft = sqftOf(design);
    const area = isAreaUnit(l.unit);
    // pieces: the quantity, unless the item is sold by area (then one drawing is one piece)
    const pieces = area ? l.pieces || 1 : Math.max(1, l.qty ?? 1);
    const totalSqft = area ? l.qty ?? sqft : sqft * pieces;
    return {
      ...b, design, spec, sqft, pieces, byArea: area,
      perSqft: totalSqft ? b.amount / totalSqft : 0,
      unitPrice: b.amount / pieces,
      profile: [
        `Product : ${spec.product}`, `Profile Colour : ${spec.color}`, `Type : ${spec.type}`,
        ...(spec.openings ? [`Openings : ${spec.openings}`] : []), ...(spec.channels ? [`Sliding : ${spec.channels}`] : []),
        ...(spec.grill ? [`Grill : ${spec.grill}`] : []), ...(spec.shutter ? [`Shutter : ${spec.shutter}`] : []), ...(spec.extras ? [`Extras : ${spec.extras}`] : []),
        ...(design.specs ?? []).map((s) => (s.label ? `${s.label} : ${s.value}` : s.value)), ...b.notes,
      ],
    };
  }));

  protected readonly drawn = computed(() => this.blocks().filter((b) => b.design));
  protected readonly plain = computed(() => this.blocks().filter((b) => !b.design));
  protected readonly drawnValue = computed(() => this.drawn().reduce((a, b) => a + b.amount, 0));

  protected n(v: number | null | undefined): string {
    return n2(v);
  }

  protected qty(v: number): string {
    return qtyText(v);
  }
}

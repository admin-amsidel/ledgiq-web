/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, input } from '@angular/core';
import { Costing, rowAmount } from '../../drawings/costing';
import { n2, qtyText } from './print-doc';

/**
 * A line's costing breakdown on the printout: shown only when "Show on the printed PDF" was ticked in its costing.
 * Item, quantity, unit, rate and amount; then the cost, the margin and the unit price. Takes the document colours.
 */
@Component({
  selector: 'app-costing-print',
  template: `
    @let c = costing();
    <table class="cp">
      @if (compact()) {
        <colgroup><col /><col style="width: 19%" /><col style="width: 19%" /><col style="width: 23%" /></colgroup>
      } @else {
        <colgroup><col /><col style="width: 13%" /><col style="width: 9%" /><col style="width: 15%" /><col style="width: 17%" /></colgroup>
      }
      <tr><th [attr.colspan]="cols()" class="hd">Costing breakdown{{ title() ? ' — ' + title() : '' }}</th></tr>
      <tr class="sub"><th>Item</th><th class="r">Qty</th>@if (!compact()) { <th>Unit</th> }<th class="r">Rate</th><th class="r">Amount{{ compact() ? '' : ' (INR)' }}</th></tr>
      @for (r of c.rows; track $index) {
        <tr><td>{{ r.item }}</td><td class="r">{{ q(r.qty) }}@if (compact() && r.unit) { {{ r.unit }} }</td>@if (!compact()) { <td>{{ r.unit }}</td> }
          <td class="r">{{ n(r.rate) }}</td><td class="r">{{ n(amount(r)) }}</td></tr>
      }
      <tr class="b"><td [attr.colspan]="cols() - 1">Cost</td><td class="r">{{ n(c.cost) }}</td></tr>
      <tr><td [attr.colspan]="cols() - 1">Margin {{ c.marginPct }}%</td><td class="r">{{ n(c.margin) }}</td></tr>
      <tr class="b up"><td [attr.colspan]="cols() - 1">Unit price (one piece)@if (c.perSqft) { &nbsp;·&nbsp; {{ n(c.perSqft) }} per sq ft }</td><td class="r">{{ n(c.unitPrice) }}</td></tr>
    </table>
  `,
  styles: `
    :host { display: block; break-inside: avoid; page-break-inside: avoid; }
    .cp { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 6px; }
    :host(.in-block) .cp { margin-top: 0; font-size: 10px; }
    :host(.in-block) .cp th, :host(.in-block) .cp td { border-color: #5a5a5a; }
    .cp th, .cp td { border: 1px solid #8a8a8a; padding: 2px 6px; text-align: left; vertical-align: middle; }
    .cp .hd { background: var(--doc-dark, #ffffff); color: var(--doc-accent, #111111); letter-spacing: .04em;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .cp .sub th { background: var(--doc-soft, #ffffff); font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .cp .r { text-align: right; font-variant-numeric: tabular-nums; }
    .cp .b td { font-weight: 700; }
    .cp .up td { background: var(--doc-soft, #ffffff); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  `,
})
export class CostingPrint {
  readonly costing = input.required<Costing>();
  /** What it is the costing of, e.g. "W1 uPVC Sliding Window". */
  readonly title = input('');
  /** Inside a narrow column (a door / window's block): quantity and unit in one cell. */
  readonly compact = input(false);
  protected readonly cols = computed(() => (this.compact() ? 4 : 5));
  protected readonly n = n2;
  protected readonly q = qtyText;

  protected amount(r: Costing['rows'][number]): number {
    return rowAmount(r);
  }
}

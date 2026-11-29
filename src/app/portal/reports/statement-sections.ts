/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, input, output, signal } from '@angular/core';
import { MoneyPipe } from '../../shared/format';
import { Section } from '../models';

/**
 * One side of Profit & loss or the Balance sheet: each group with its total, opened to its ledgers with a click or
 * Enter; extra lines (stock, profit) are given by the page.
 */
@Component({
  selector: 'app-sections',
  imports: [MoneyPipe],
  template: `
    <table class="tbl">
      <tbody>
        @for (line of before(); track line.name) { <tr><td>{{ line.name }}</td><td class="num">{{ line.amount | money }}</td></tr> }
        @for (s of sections(); track s.name) {
          <tr class="group row-link" tabindex="0" (click)="toggle(s.name)" (keydown.enter)="toggle(s.name)" [attr.aria-expanded]="open().has(s.name)">
            <td><i class="pi" [class.pi-chevron-right]="!open().has(s.name)" [class.pi-chevron-down]="open().has(s.name)" aria-hidden="true"></i> {{ s.name }}</td>
            <td class="num">{{ s.total | money }}</td></tr>
          @if (open().has(s.name)) {
            @for (l of s.lines; track l.ledgerId) {
              <tr class="sub row-link" tabindex="0" (click)="ledger.emit(l.ledgerId)" (keydown.enter)="ledger.emit(l.ledgerId)">
                <td>{{ l.name }}</td><td class="num">{{ l.amount | money }}</td></tr>
            }
          }
        }
        @for (line of after(); track line.name) {
          <tr [class.group]="line.strong"><td>{{ line.name }}</td><td class="num" [class.neg]="line.amount < 0">{{ line.amount | money }}</td></tr>
        }
      </tbody>
    </table>
  `,
  styles: `.pi { font-size: .7rem; color: var(--muted); margin-right: 4px; }`,
})
export class SectionsTable {
  readonly sections = input.required<Section[]>();
  readonly before = input<{ name: string; amount: number }[]>([]);
  readonly after = input<{ name: string; amount: number; strong?: boolean }[]>([]);
  readonly ledger = output<number>();
  protected readonly open = signal<ReadonlySet<string>>(new Set());

  protected toggle(name: string): void {
    const s = new Set(this.open());
    if (s.has(name)) s.delete(name); else s.add(name);
    this.open.set(s);
  }
}

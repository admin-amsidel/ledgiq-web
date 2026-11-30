/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, effect, ElementRef, HostListener, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { money, MoneyPipe, today } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { CompanyService } from '../company.service';
import { Costing, parseCosting } from '../drawings/costing';
import { Design, parseDesign, sizeText, sqftOf } from '../drawings/design';
import { DesignEditor, DesignResult } from '../drawings/design-editor';
import { EnterNext } from '../enter-next';
import { isUnder } from '../masters/ledgers';
import { DrCr, Group, Item, Ledger, LineRequest, LineView, STATES, Voucher, VOUCHER_LOOK, VoucherClass, VoucherRequest } from '../models';
import { keyName } from '../shortcuts.service';

interface ItemLine {
  itemId: number | null; description: string; qty: number | null; rate: number | null; discountPct: number | null;
  /** A door / window drawing for this line (printed in the Design style). */
  design: Design | null;
  /** Quotations: an item typed by hand, not picked from Items (name, HSN / SAC, unit and GST rate as typed). */
  typed: boolean; itemName: string; hsnSac: string; unit: string; gstRate: number;
  /** A sales invoice made from a quotation: the name of a typed item still to be picked from Items. */
  fromQuote?: string;
  /** Quotations: billed by area (unit Sqft / Sqm), the number of pieces; qty is then the area. */
  pieces: number | null;
  /** The internal costing of the line's drawing. */
  costing: Costing | null;
}

/** Measures a quotation line can be counted in. */
const MEASURES = ['Nos', 'Pcs', 'Sqft', 'Sqm', 'Rft', 'Mtr', 'Box', 'Set', 'Kg', 'Lot'];
/** A measure of area: the line is priced per square foot or metre and its qty is the area. */
const isArea = (unit?: string | null) => /^sq/i.test(unit ?? '');

/** GST rates offered for an item typed on a quotation. */
const GST_RATES = [0, 5, 12, 18, 28].map((r) => ({ value: r, label: `${r}%` }));

/** Terms a new quotation starts with; they can be changed on each one. */
export const DEFAULT_QUOTATION_TERMS = [
  'This quotation is valid for 30 days from its date.',
  '50% advance with the order, the balance before delivery.',
  'Delivery and installation within 3 to 4 weeks of the order and the site being ready.',
  'Sizes are confirmed by our team at site before production; the final bill follows the measured sizes.',
  'Civil work, scaffolding, electrical work and debris removal are not included unless mentioned.',
].join('\n');
interface MoneyLine { ledgerId: number | null; amount: number | null; drCr: DrCr; description: string; }

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

/**
 * One screen for every entry, laid out the way people think of it rather than as debits and credits:
 * - Sales, purchase and the two returns: party, items, quantities and rates; GST (CGST + SGST or IGST by place of
 *   supply) and round-off are worked out as you type, exactly as the backend's GstCalculator does.
 * - Money received / paid: which cash or bank account, and from or to whom; transfers: from one account to another.
 * - Journal: free debit and credit lines, with the difference shown until they agree.
 * Keyboard: Enter moves on, Alt+A adds a line, Alt+C adds a new customer or supplier, Ctrl+S saves and starts the next
 * entry, Esc goes back. The backend checks and posts it (VoucherService) and gives it its number.
 */
@Component({
  selector: 'app-voucher-entry',
  imports: [FormsModule, RouterLink, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule,
    TooltipModule, MoneyPipe, EnterNext, DesignEditor],
  template: `
    <div class="p-head">
      <div>
        <a class="back" routerLink="/portal/vouchers">← Day book</a>
        <h1><i class="pi {{ look().icon }}" aria-hidden="true"></i> {{ editing() ? 'Change ' + look().title.toLowerCase() : look().title }}</h1>
        <p>{{ look().formal }} · {{ company.active()?.name }}{{ editing() ? ' · ' + number() : '' }}</p>
      </div>
      <div class="head-actions">
        @if (!editing()) {
          @for (t of switchable(); track t.type) {
            <a class="type-chip" [class.on]="t.type === cls()" [routerLink]="'/portal/vouchers/new/' + t.type">{{ t.title }} <kbd class="key">{{ t.key }}</kbd></a>
          }
        }
      </div>
    </div>

    @if (lastSaved(); as s) {
      <p-message severity="success" styleClass="page-message">
        <span>Saved {{ look().title.toLowerCase() }} <b>{{ s.voucherNumber }}</b> for ₹{{ s.grandTotal | money }}.
          <a [routerLink]="'/portal/vouchers/' + s.id">View or print</a> · this screen is ready for the next one.</span>
      </p-message>
    }
    @if (fromQuote(); as q) {
      <p-message severity="info" styleClass="page-message">
        <span>Invoice made from quotation <b>{{ q }}</b>: check the items and quantities, then save. The quotation stays as it was.</span>
      </p-message>
    }
    @if (cls() === 'QUOTATION') {
      <p-message severity="secondary" styleClass="page-message">
        <span>A quotation posts nothing to the books and moves no stock. Add a drawing to a door or window line with
          <i class="pi pi-objects-column" aria-hidden="true"></i>; print it as Classic, Table or Design, and make it a sales invoice when the customer agrees.</span>
      </p-message>
    }

    <form appEnterNext class="entry" (keydown)="formKeys($event)" (ngSubmit)="save()">
      <section class="p-card head-card">
        <div class="hgrid">
          <div class="pf"><label for="v-date">Date <span class="req">*</span></label>
            <input #dateBox pInputText id="v-date" name="date" type="date" [(ngModel)]="date" /></div>

          @if (trade()) {
            @if (quotation() && typedParty()) {
              <div class="pf wide"><label for="v-pname">Customer name <span class="req">*</span>
                <button type="button" class="link" (click)="pickListedParty()" tabindex="-1">pick from the list</button></label>
                <input pInputText id="v-pname" name="pname" [(ngModel)]="typed.name" maxlength="150" placeholder="Name as it should print" />
                <small class="hint">Only on this quotation: not saved as a customer.</small></div>
              <div class="pf"><label for="v-pphone">Phone</label><input pInputText id="v-pphone" name="pphone" [(ngModel)]="typed.phone" maxlength="20" /></div>
              <div class="pf"><label for="v-pgst">GSTIN <span class="opt">(if registered)</span></label>
                <input pInputText id="v-pgst" name="pgst" [(ngModel)]="typed.gstin" (ngModelChange)="typedGstinChanged()" maxlength="15" style="text-transform: uppercase" /></div>
              <div class="pf wide"><label for="v-paddr">Address</label><input pInputText id="v-paddr" name="paddr" [(ngModel)]="typed.address" maxlength="500" /></div>
            } @else {
            <div class="pf wide"><label for="v-party">{{ salesSide() ? 'Customer' : 'Supplier' }} <span class="req">*</span>
              <button type="button" class="link" (click)="openQuick()" tabindex="-1">+ new <kbd class="key">Alt+C</kbd></button>
              @if (quotation()) { <button type="button" class="link" (click)="typeParty('')" tabindex="-1">or type a name</button> }</label>
              <p-select inputId="v-party" name="party" [options]="partyOptions()" optionLabel="name" optionValue="id" [(ngModel)]="partyId"
                        (ngModelChange)="partyChanged()" [filter]="true" filterBy="name,gstin,phone" appendTo="body" placeholder="Type to search" [autofocusFilter]="true"
                        (onFilter)="partyFilter = $event.filter">
                <ng-template #emptyfilter>
                  @if (quotation() && partyFilter.trim()) {
                    <button type="button" class="use-typed" (click)="typeParty(partyFilter)"><i class="pi pi-pencil" aria-hidden="true"></i>
                      Use “{{ partyFilter.trim() }}” on this quotation only</button>
                  } @else { No results found }
                </ng-template>
              </p-select>
              @if (party(); as p) { <small class="hint">{{ p.gstin ? 'GSTIN ' + p.gstin : 'No GSTIN (unregistered)' }}{{ balanceText() }}</small> }</div>
            }
            <div class="pf"><label for="v-pos">Place of supply</label>
              <p-select inputId="v-pos" name="pos" [options]="states" optionLabel="name" optionValue="code" [(ngModel)]="pos" [filter]="true" appendTo="body" />
              <small class="hint">{{ inter() ? 'Other state: IGST' : 'Same state: CGST + SGST' }}</small></div>
            <div class="pf"><label for="v-ref">{{ salesSide() ? 'Customer PO / ref.' : 'Supplier bill no.' }}</label>
              <input pInputText id="v-ref" name="ref" [(ngModel)]="reference" maxlength="60" /></div>
            @if (accountOptions().length > 1) {
              <div class="pf"><label for="v-acc">{{ salesSide() ? 'Sales' : 'Purchase' }} account</label>
                <p-select inputId="v-acc" name="acc" [options]="accountOptions()" optionLabel="name" optionValue="id" [(ngModel)]="accountId" appendTo="body" /></div>
            }
          } @else if (cls() === 'RECEIPT' || cls() === 'PAYMENT') {
            <div class="pf wide"><label for="v-acct">{{ cls() === 'RECEIPT' ? 'Received into' : 'Paid from' }} <span class="req">*</span></label>
              <p-select inputId="v-acct" name="acct" [options]="moneyAccounts()" optionLabel="name" optionValue="id" [(ngModel)]="cashBankId" appendTo="body" />
              <small class="hint">Cash or a bank account</small></div>
            <div class="pf"><label for="v-ref2">Cheque / UTR / ref.</label><input pInputText id="v-ref2" name="ref" [(ngModel)]="reference" maxlength="60" /></div>
          } @else if (cls() === 'CONTRA') {
            <div class="pf wide"><label for="v-from">From <span class="req">*</span></label>
              <p-select inputId="v-from" name="from" [options]="moneyAccounts()" optionLabel="name" optionValue="id" [(ngModel)]="fromId" appendTo="body" /></div>
            <div class="pf wide"><label for="v-to">To <span class="req">*</span></label>
              <p-select inputId="v-to" name="to" [options]="moneyAccounts()" optionLabel="name" optionValue="id" [(ngModel)]="toId" appendTo="body" /></div>
            <div class="pf"><label for="v-amt">Amount (₹) <span class="req">*</span></label>
              <p-inputnumber inputId="v-amt" name="amt" [(ngModel)]="contraAmount" mode="decimal" [minFractionDigits]="2" locale="en-IN" [min]="0" /></div>
            <div class="pf"><label for="v-ref3">Ref.</label><input pInputText id="v-ref3" name="ref" [(ngModel)]="reference" maxlength="60" /></div>
          } @else {
            <div class="pf"><label for="v-ref4">Ref.</label><input pInputText id="v-ref4" name="ref" [(ngModel)]="reference" maxlength="60" /></div>
          }
        </div>
      </section>

      @if (trade()) {
        <section class="p-card intro-card">
          <div class="pf"><label for="v-intro">Note before the items <span class="opt">(optional; printed above the items on every print style; leave a blank line between paragraphs)</span></label>
            <textarea pTextarea id="v-intro" name="intro" [(ngModel)]="intro" rows="3" maxlength="4000" data-enter-stop
                      placeholder="e.g. Dear Sir, as discussed at site, we are pleased to quote for the uPVC windows and doors as below..."></textarea>
            <small class="hint">End with “For {{ company.active()?.legalName || company.active()?.name || 'your company' }}” and “Authorized Signatory” on their own lines to print them as a signature block.
              @if (intro.length > 3600) { {{ 4000 - intro.length }} characters left. }</small></div>
        </section>
        <section class="p-card">
          <div class="table-wrap">
            <table class="tbl lines">
              <thead><tr><th>#</th><th class="c-item">Item</th><th class="num">{{ quotation() ? 'Qty / measure' : 'Qty' }}</th><th class="num">Rate (₹)</th><th class="num">Disc %</th>
                <th class="num">Taxable (₹)</th><th class="num">GST{{ quotation() ? ' %' : '' }}</th><th class="num">Amount (₹)</th><th></th><th></th></tr></thead>
              <tbody>
                @for (l of itemLines; track $index; let i = $index) {
                  <tr>
                    <td class="muted">{{ i + 1 }}</td>
                    <td>
                      @if (l.typed) {
                        <input pInputText class="typed-name" [id]="'li-' + i" [name]="'tn' + i" [(ngModel)]="l.itemName" (ngModelChange)="typedItemChanged(l)"
                               maxlength="150" placeholder="Item name, as it should print" />
                        <div class="typed-row">
                          <input pInputText [name]="'th' + i" [(ngModel)]="l.hsnSac" maxlength="10" placeholder="HSN / SAC" aria-label="HSN / SAC" />
                          <button type="button" class="link" (click)="pickListedItem(l)" tabindex="-1">pick from Items</button>
                        </div>
                      } @else {
                      <p-select [inputId]="'li-' + i" [name]="'item' + i" [options]="itemOptions()" optionLabel="label" optionValue="id" [(ngModel)]="l.itemId"
                                  (ngModelChange)="itemChanged(l)" [filter]="true" filterBy="label,sku,hsnSac" appendTo="body" placeholder="Type item name or code"
                                  [autofocusFilter]="true" styleClass="w-full" (onFilter)="itemFilter = $event.filter">
                        <ng-template #emptyfilter>
                          @if (quotation() && itemFilter.trim()) {
                            <button type="button" class="use-typed" (click)="typeItem(l, itemFilter)"><i class="pi pi-pencil" aria-hidden="true"></i>
                              Use “{{ itemFilter.trim() }}” as a typed item</button>
                          } @else { No results found }
                        </ng-template>
                      </p-select>
                      @if (l.fromQuote && !l.itemId) {
                        <small class="hint neg">On the quotation as “{{ l.fromQuote }}”: pick it from Items (add it under Masters › Items if it is new).</small>
                      }
                      @if (quotation() && !l.itemId) {
                        <button type="button" class="link type-link" (click)="typeItem(l, '')" tabindex="-1">not in Items? type it</button>
                      }
                      }
                      @if (stockNote(l); as n) { <small class="hint" [class.neg]="n.low">{{ n.text }}</small> }
                      @if (l.itemId || l.typed) {
                        <input pInputText class="line-note" [name]="'ld' + i" [(ngModel)]="l.description" maxlength="200" placeholder="Details for the print (optional)" tabindex="-1" />
                      }
                      @if (l.design; as d) {
                        <button type="button" class="dchip" (click)="openDesign(i)" tabindex="-1"><i class="pi pi-objects-column" aria-hidden="true"></i>
                          {{ d.label }} · {{ size(d) }}@if (d.location) { · {{ d.location }} }</button>
                        @if (areaNote(l, i); as a) { <small class="hint">{{ a }}</small> }
                        @if (l.costing; as c) { <small class="hint">Costing: cost ₹{{ c.cost | money }} · unit price ₹{{ c.unitPrice | money }} (margin {{ c.marginPct }}%)@if (c.print) { · <b>printed</b> }</small> }
                      }</td>
                    <td class="qcell">
                      @if (quotation() && area(l)) {
                        <p-inputnumber [name]="'p' + i" [(ngModel)]="l.pieces" (ngModelChange)="piecesChanged(l)" mode="decimal" [maxFractionDigits]="0" [min]="0"
                                       inputStyleClass="n-in" prefix="Pcs " ariaLabel="Pieces" />
                      }
                      <p-inputnumber [name]="'q' + i" [(ngModel)]="l.qty" (ngModelChange)="touch()" mode="decimal" [maxFractionDigits]="3" locale="en-IN" [min]="0" inputStyleClass="n-in"
                                     [ariaLabel]="quotation() && area(l) ? 'Area' : 'Quantity'" />
                      @if (quotation()) {
                        <p-select [name]="'m' + i" [options]="measures()" [(ngModel)]="l.unit" (ngModelChange)="measureChanged(l)" appendTo="body" styleClass="m-sel"
                                  [editable]="true" placeholder="Measure" ariaLabel="Measure" />
                      }
                    </td>
                    <td><p-inputnumber [name]="'r' + i" [(ngModel)]="l.rate" (ngModelChange)="touch()" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" locale="en-IN" [min]="0" inputStyleClass="n-in" />
                      @if (quotation() && l.unit) { <small class="hint">per {{ l.unit }}</small> }</td>
                    <td><p-inputnumber [name]="'d' + i" [(ngModel)]="l.discountPct" (ngModelChange)="touch()" mode="decimal" [maxFractionDigits]="2" [min]="0" [max]="100" inputStyleClass="n-in n-sm" /></td>
                    <td class="num">{{ calc().lines[i]?.taxable | money }}
                      @if (calc().lines[i]?.share) { <small class="hint share">{{ calc().lines[i]!.base | money }} − {{ calc().lines[i]!.share | money }}<br />(discount on total)</small> }</td>
                    @if (quotation()) {
                      <td>@if (billGst != null) { <span class="muted small-n">{{ billGst }}% (total)</span> } @else {
                        <p-select [name]="'g' + i" [options]="gstRates" optionLabel="label" optionValue="value" [(ngModel)]="l.gstRate" (ngModelChange)="touch()"
                                    appendTo="body" styleClass="g-sel" ariaLabel="GST rate" [editable]="false" /> }</td>
                    } @else { <td class="num muted">{{ calc().lines[i]?.rate }}%</td> }
                    <td class="num"><b>{{ calc().lines[i]?.total | money }}</b></td>
                    <td><p-button icon="pi pi-objects-column" [text]="true" [rounded]="true" [severity]="l.design ? 'primary' : 'secondary'" tabindex="-1"
                                  [ariaLabel]="l.design ? 'Change the door / window drawing' : 'Add a door / window drawing'"
                                  [pTooltip]="l.design ? 'Change drawing' : 'Door / window drawing'" (onClick)="openDesign(i)" /></td>
                    <td><p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" ariaLabel="Remove line" tabindex="-1" (onClick)="removeItemLine(i)" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="under">
            <p-button label="Add line" icon="pi pi-plus" [text]="true" (onClick)="addItemLine()" tabindex="-1" /><kbd class="key">Alt+A</kbd>
            <div class="totals">
              @if (calc().discount) { <div><span>Amount before discount</span><b>{{ calc().gross | money }}</b></div> }
              @if (calc().lineDiscount) { <div><span>Discount on lines</span><b>− {{ calc().lineDiscount | money }}</b></div> }
              @if (billDiscountAllowed()) {
                <div class="ctl"><span>Discount on total</span>
                  <span class="ctl-in">
                    <p-inputnumber name="bdv" [(ngModel)]="billDiscValue" (ngModelChange)="touch()" mode="decimal" [maxFractionDigits]="2" [min]="0" locale="en-IN"
                                   inputStyleClass="n-in n-sm" ariaLabel="Discount on the total" placeholder="0" />
                    <p-select name="bdt" [options]="discTypes" optionLabel="label" optionValue="value" [(ngModel)]="billDiscType" (ngModelChange)="touch()"
                              appendTo="body" styleClass="dt-sel" ariaLabel="Percent or rupees" />
                  </span></div>
                @if (calc().billDiscount) { <div><span></span><b>− {{ calc().billDiscount | money }}</b></div> }
              }
              @if (quotation()) {
                <div class="ctl"><span>GST on total</span>
                  <p-select name="bgst" [options]="billGstOptions" optionLabel="label" optionValue="value" [(ngModel)]="billGst" (ngModelChange)="touch()"
                            appendTo="body" styleClass="bg-sel" ariaLabel="GST rate for the whole quotation" /></div>
              }
              <div><span>Taxable value</span><b>{{ calc().taxable | money }}</b></div>
              @if (calc().cgst) { <div><span>CGST</span><b>{{ calc().cgst | money }}</b></div><div><span>SGST</span><b>{{ calc().sgst | money }}</b></div> }
              @if (calc().igst) { <div><span>IGST</span><b>{{ calc().igst | money }}</b></div> }
              @if (calc().roundOff) { <div><span>Round off</span><b>{{ calc().roundOff | money }}</b></div> }
              <div class="grand"><span>Total</span><b>₹{{ calc().grand | money }}</b></div>
            </div>
          </div>
        </section>
      } @else if (cls() !== 'CONTRA') {
        <section class="p-card">
          <table class="tbl lines">
            <thead><tr><th>#</th><th class="c-item">{{ cls() === 'RECEIPT' ? 'Received from' : cls() === 'PAYMENT' ? 'Paid to / for' : 'Account' }}</th>
              @if (cls() === 'JOURNAL') { <th>Dr / Cr</th> }<th class="num">Amount (₹)</th><th>Note</th><th></th></tr></thead>
            <tbody>
              @for (l of moneyLines; track $index; let i = $index) {
                <tr>
                  <td class="muted">{{ i + 1 }}</td>
                  <td><p-select [name]="'ml' + i" [options]="otherLedgers()" optionLabel="name" optionValue="id" [(ngModel)]="l.ledgerId" (ngModelChange)="touch()"
                                [filter]="true" filterBy="name,alias,groupName" appendTo="body" placeholder="Type a ledger name" [autofocusFilter]="true" styleClass="w-full" /></td>
                  @if (cls() === 'JOURNAL') {
                    <td><p-select [name]="'dc' + i" [options]="sides" optionLabel="label" optionValue="value" [(ngModel)]="l.drCr" (ngModelChange)="touch()" appendTo="body" /></td>
                  }
                  <td><p-inputnumber [name]="'ma' + i" [(ngModel)]="l.amount" (ngModelChange)="touch()" mode="decimal" [minFractionDigits]="2" locale="en-IN" [min]="0" inputStyleClass="n-in" /></td>
                  <td><input pInputText [name]="'mn' + i" [(ngModel)]="l.description" maxlength="200" class="note" /></td>
                  <td><p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" ariaLabel="Remove line" tabindex="-1" (onClick)="removeMoneyLine(i)" /></td>
                </tr>
              }
            </tbody>
          </table>
          <div class="under">
            <p-button label="Add line" icon="pi pi-plus" [text]="true" (onClick)="addMoneyLine()" tabindex="-1" /><kbd class="key">Alt+A</kbd>
            <div class="totals">
              @if (cls() === 'JOURNAL') {
                <div><span>Debits</span><b>{{ journal().dr | money }}</b></div><div><span>Credits</span><b>{{ journal().cr | money }}</b></div>
                <div class="grand" [class.neg]="journal().diff !== 0"><span>Difference</span><b>{{ journal().diff | money }}</b></div>
              } @else { <div class="grand"><span>Total</span><b>₹{{ moneyTotal() | money }}</b></div> }
            </div>
          </div>
        </section>
      }

      <section class="p-card">
        <div class="pf"><label for="v-narr">{{ cls() === 'QUOTATION' ? 'Notes' : 'Narration' }} <span class="opt">{{ cls() === 'QUOTATION' ? '(printed under the items)' : '(what it was for)' }}</span></label>
          <input pInputText id="v-narr" name="narr" [(ngModel)]="narration" maxlength="500" /></div>
        @if (cls() === 'QUOTATION' || cls() === 'SALES') {
          <div class="pf terms"><label for="v-terms">Terms &amp; conditions <span class="opt">(one per line; printed on the {{ cls() === 'QUOTATION' ? 'quotation' : 'invoice' }})</span></label>
            <textarea pTextarea id="v-terms" name="terms" [(ngModel)]="terms" rows="4" maxlength="4000" data-enter-stop></textarea></div>
        }
        @if (error()) { <p-message severity="error" styleClass="err">{{ error() }}</p-message> }
        <div class="p-actions">
          <p-button type="submit" [label]="editing() ? 'Save changes' : 'Save'" icon="pi pi-check" [loading]="saving()" data-enter-stop />
          <span class="muted keys"><kbd class="key">Ctrl+S</kbd> save · <kbd class="key">Enter</kbd> next field · <kbd class="key">Esc</kbd> back</span>
          <p-button label="Clear" icon="pi pi-eraser" [text]="true" severity="secondary" (onClick)="reset()" tabindex="-1" />
        </div>
      </section>
    </form>

    <p-dialog [header]="salesSide() ? 'New customer' : 'New supplier'" [visible]="quickOpen()" (visibleChange)="quickOpen.set($event)" [modal]="true"
              [style]="{ width: '480px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form appEnterNext class="form-grid" (ngSubmit)="saveQuick()">
        <div class="pf span-all"><label for="q-name">Name <span class="req">*</span></label><input pInputText id="q-name" name="qn" [(ngModel)]="quick.name" maxlength="150" autofocus /></div>
        <div class="pf"><label for="q-gstin">GSTIN</label><input pInputText id="q-gstin" name="qg" [(ngModel)]="quick.gstin" maxlength="15" style="text-transform: uppercase" /></div>
        <div class="pf"><label for="q-phone">Phone</label><input pInputText id="q-phone" name="qp" [(ngModel)]="quick.phone" maxlength="20" /></div>
        <div class="pf span-all"><label for="q-addr">Address</label><input pInputText id="q-addr" name="qa" [(ngModel)]="quick.address" maxlength="500" /></div>
        <div class="pf span-all"><label for="q-state">State</label>
          <p-select inputId="q-state" name="qs" [options]="states" optionLabel="name" optionValue="code" [(ngModel)]="quick.stateCode" [filter]="true" appendTo="body" /></div>
        @if (quickError()) { <p-message class="span-all" severity="error">{{ quickError() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer><p-button label="Add" icon="pi pi-check" (onClick)="saveQuick()" /></ng-template>
    </p-dialog>

    <app-design-editor [(visible)]="designOpen" [design]="designLine()?.design ?? null" [costing]="designLine()?.costing ?? null"
                       [suggestedLabel]="nextLabel()" (saved)="designSaved($event)" />
  `,
  styles: `
    .p-head h1 i { color: var(--brass); font-size: 1.4rem; }
    .back { display: inline-block; margin-bottom: 4px; font-size: .85rem; color: var(--brass-dark); text-decoration: none; }
    .type-chip { display: inline-flex; gap: 6px; align-items: center; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); background: #fff;
      color: var(--muted); text-decoration: none; font: 600 .78rem var(--body); }
    .type-chip.on { background: var(--accent-soft); color: var(--brass-dark); border-color: var(--accent-line); }
    .hgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px 18px; }
    .hgrid .wide { grid-column: span 2; }
    @media (max-width: 640px) { .hgrid .wide { grid-column: auto; } }
    .link { margin-left: 8px; border: 0; background: none; color: var(--brass-dark); font: 600 .76rem var(--body); cursor: pointer; padding: 0; }
    .lines td { vertical-align: middle; padding: 6px 6px; }
    .lines .c-item { min-width: 240px; width: 34%; }
    :host ::ng-deep .n-in { width: 110px; text-align: right; }
    :host ::ng-deep .n-sm { width: 70px; }
    :host ::ng-deep .w-full { width: 100%; }
    .note { width: 100%; min-width: 140px; }
    .under { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-top: 12px; flex-wrap: wrap; }
    .totals { min-width: 280px; display: grid; gap: 6px; margin-left: auto; }
    .totals div { display: flex; justify-content: space-between; gap: 20px; font-variant-numeric: tabular-nums; }
    .totals span { color: var(--muted); }
    .totals .grand { border-top: 2px solid var(--line); padding-top: 8px; font-size: 1.15rem; }
    .totals .grand.neg b { color: #b3261e; }
    .keys { font-size: .8rem; }
    .line-note { width: 100%; margin-top: 4px; font-size: .8rem; padding: 4px 8px; }
    .dchip { margin-top: 4px; display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--accent-line); background: var(--accent-soft);
      color: var(--brass-dark); border-radius: 999px; padding: 2px 10px; font: 600 .74rem var(--body); cursor: pointer; }
    .terms { margin-top: 12px; }
    .typed-name { width: 100%; }
    .typed-row { display: flex; gap: 6px; margin-top: 4px; align-items: center; flex-wrap: wrap; }
    .typed-row input { width: 92px; font-size: .82rem; padding: 4px 8px; }
    .qcell { display: grid; gap: 4px; justify-items: end; }
    :host ::ng-deep .m-sel { width: 110px; }
    :host ::ng-deep .m-sel .p-select-label { padding: 4px 8px; font-size: .8rem; }
    :host ::ng-deep .g-sel { width: 104px; }
    :host ::ng-deep .dt-sel { width: 76px; }
    :host ::ng-deep .bg-sel { width: 150px; }
    .lines td > small.hint { display: block; margin-top: 3px; }
    .lines small.share { white-space: nowrap; text-align: right; }
    .totals .ctl { align-items: center; }
    .ctl-in { display: inline-flex; gap: 6px; align-items: center; }
    .small-n { font-size: .82rem; white-space: nowrap; }
    .type-link { display: block; margin: 3px 0 0; font-size: .72rem; }
    .use-typed { display: flex; gap: 8px; align-items: center; width: 100%; border: 0; background: var(--accent-soft); color: var(--brass-dark);
      border-radius: 8px; padding: 8px 10px; font: 600 .85rem var(--body); cursor: pointer; text-align: left; }
    .terms textarea { width: 100%; }
    .intro-card textarea { width: 100%; resize: vertical; }
    .entry .p-card + .p-card { margin-top: 16px; }
    :host ::ng-deep .err { margin-top: 12px; display: block; }
  `,
})
export class VoucherEntry {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  protected readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly dateBox = viewChild<ElementRef<HTMLInputElement>>('dateBox');

  /** Route: /portal/vouchers/new/:type or /portal/vouchers/:id/edit. */
  readonly type = input<string>();
  readonly id = input<string>();
  /** ?from=<quotation id> on a new sales invoice: start from that quotation's customer and lines. */
  readonly from = input<string>();

  protected readonly states = STATES;
  protected readonly sides = [{ label: 'Dr', value: 'DR' }, { label: 'Cr', value: 'CR' }];
  protected readonly ledgers = signal<Ledger[]>([]);
  protected readonly groups = signal<Group[]>([]);
  protected readonly items = signal<Item[]>([]);
  protected readonly loaded = signal<Voucher | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly lastSaved = signal<Voucher | null>(null);
  /** Bumped on every change to the lines, so the totals recompute (the lines are plain objects bound with ngModel). */
  private readonly version = signal(0);

  protected date = today();
  protected partyId: number | null = null;
  protected accountId: number | null = null;
  protected pos: string | null = null;
  protected reference = '';
  protected narration = '';
  protected cashBankId: number | null = null;
  protected fromId: number | null = null;
  protected toId: number | null = null;
  protected contraAmount: number | null = null;
  protected itemLines: ItemLine[] = [];
  protected terms = '';
  /** Printed before the items. */
  protected intro = '';
  protected readonly gstRates = GST_RATES;
  protected readonly discTypes = [{ value: 'PCT', label: '%' }, { value: 'AMT', label: '₹' }];
  protected readonly billGstOptions = [{ value: null, label: 'As on each line' }, ...GST_RATES.map((r) => ({ value: r.value, label: `${r.value}% on all lines` }))];
  /** A discount on the total (quotations and sales invoices) and, for a quotation, one GST rate for every line. */
  protected billDiscType: 'PCT' | 'AMT' = 'PCT';
  protected billDiscValue: number | null = null;
  protected billGst: number | null = null;
  protected readonly billDiscountAllowed = computed(() => this.cls() === 'SALES' || this.cls() === 'QUOTATION');
  /** The measures offered (an item's own unit is added when it is not one of them). */
  protected readonly measures = signal<string[]>([...MEASURES]);
  /** Quotations: the customer is typed by hand instead of picked from the ledgers. */
  protected readonly typedParty = signal(false);
  protected typed = { name: '', phone: '', gstin: '', address: '' };
  /** What was last typed in the customer / item search, for "Use … on this quotation". */
  protected partyFilter = '';
  protected itemFilter = '';
  /** The quotation number this new invoice was started from. */
  protected readonly fromQuote = signal<string | null>(null);
  /** The drawing dialog; designIndex is the line it is drawing for. */
  protected readonly designOpen = signal(false);
  protected readonly designIndex = signal<number | null>(null);
  protected moneyLines: MoneyLine[] = [];

  protected readonly quickOpen = signal(false);
  protected readonly quickError = signal('');
  protected quick = { name: '', gstin: '', phone: '', address: '', stateCode: null as string | null };

  protected readonly editing = computed(() => !!this.id());
  protected readonly cls = computed<VoucherClass>(() => (this.loaded()?.voucherClass ?? (this.type() as VoucherClass)) || 'SALES');
  protected readonly look = computed(() => VOUCHER_LOOK[this.cls()] ?? VOUCHER_LOOK.SALES);
  protected readonly trade = computed(() => this.look().trade);
  protected readonly quotation = computed(() => this.cls() === 'QUOTATION');
  protected readonly salesSide = computed(() => this.cls() === 'SALES' || this.cls() === 'CREDIT_NOTE' || this.cls() === 'QUOTATION');
  protected readonly number = computed(() => this.loaded()?.voucherNumber ?? '');
  protected readonly switchable = computed(() =>
    ([['QUOTATION', 'Alt+Q'], ['SALES', 'F8'], ['PURCHASE', 'F9'], ['RECEIPT', 'F6'], ['PAYMENT', 'F5'], ['JOURNAL', 'F7'], ['CONTRA', 'F4']] as [VoucherClass, string][])
      .filter(([t]) => this.auth.can(VOUCHER_LOOK[t].menu)).map(([type, key]) => ({ type, key, title: VOUCHER_LOOK[type].title })));

  protected readonly partyOptions = computed(() => {
    const debtors = this.salesSide() ? 'Sundry Debtors' : 'Sundry Creditors';
    const g = this.groups();
    const rank = (l: Ledger) => (isUnder(g, l.groupId, debtors) ? 0 : l.kind === 'PARTY' ? 1 : 2);
    return this.ledgers().filter((l) => l.active && (l.kind === 'PARTY' || l.kind === 'CASH' || l.kind === 'BANK'))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  });
  protected readonly accountOptions = computed(() => this.ledgers().filter((l) => l.active && l.kind === (this.salesSide() ? 'SALES' : 'PURCHASE')));
  protected readonly moneyAccounts = computed(() => this.ledgers().filter((l) => l.active && (l.kind === 'CASH' || l.kind === 'BANK')));
  protected readonly otherLedgers = computed(() => {
    const tax = ['OUTPUT_CGST', 'OUTPUT_SGST', 'OUTPUT_IGST', 'INPUT_CGST', 'INPUT_SGST', 'INPUT_IGST'];
    return this.ledgers().filter((l) => l.active && (this.cls() === 'JOURNAL' || (!tax.includes(l.kind) && l.kind !== 'CASH' && l.kind !== 'BANK')));
  });
  protected readonly itemOptions = computed(() => this.items().filter((i) => i.active).map((i) => ({
    id: i.id, label: `${i.name}${i.sku ? ' · ' + i.sku : ''}`, sku: i.sku ?? '', hsnSac: i.hsnSac ?? '',
  })));

  protected party(): Ledger | undefined {
    return this.ledgers().find((l) => l.id === this.partyId);
  }

  protected inter(): boolean {
    const home = this.company.active()?.stateCode;
    return !!this.pos && !!home && this.pos !== home;
  }

  /** The same arithmetic as the backend's GstCalculator: per line, rounded to paise; total rounded to the rupee. */
  protected readonly calc = computed(() => {
    this.version();
    const c = this.company.active();
    const gstOn = c?.gstEnabled ?? true;
    const inter = this.inter();
    const billGst = this.quotation() ? this.billGst : null;
    const first = this.itemLines.map((l) => {
      const item = this.items().find((i) => i.id === l.itemId);
      const rate = !gstOn ? 0 : billGst != null ? billGst : this.quotation() || l.typed ? l.gstRate ?? 0 : item ? item.gstRate : 0;
      const gross = r2((l.qty ?? 0) * (l.rate ?? 0));
      return { gross, base: r2(gross - (gross * (l.discountPct ?? 0)) / 100), rate };
    });
    // a discount on the total, shared over the lines by their value (the last takes the paise left): as the backend does
    const all = r2(first.reduce((a, x) => a + x.base, 0));
    const dv = Math.max(0, this.billDiscValue ?? 0);
    const billDiscount = !this.billDiscountAllowed() || !dv ? 0
      : this.billDiscType === 'PCT' ? r2((all * Math.min(dv, 100)) / 100) : r2(Math.min(dv, all));
    let left = billDiscount;
    const lines = first.map((x, i) => {
      const share = i === first.length - 1 || !all ? left : Math.min(r2((billDiscount * x.base) / all), left);
      left = r2(left - share);
      const taxable = r2(x.base - share);
      const cgst = inter ? 0 : r2((taxable * x.rate) / 200);
      const igst = inter ? r2((taxable * x.rate) / 100) : 0;
      return { gross: x.gross, base: x.base, share, taxable, rate: x.rate, cgst, sgst: cgst, igst, total: r2(taxable + 2 * cgst + igst) };
    });
    const sum = (f: (x: (typeof lines)[number]) => number) => r2(lines.reduce((a, x) => a + f(x), 0));
    const taxable = sum((x) => x.taxable);
    const cgst = sum((x) => x.cgst);
    const igst = sum((x) => x.igst);
    const gross = r2(taxable + 2 * cgst + igst);
    const grand = c?.roundOffEnabled ?? true ? Math.round(gross) : gross;
    const before = sum((x) => x.gross);
    return { lines, gross: before, lineDiscount: r2(before - all), billDiscount, discount: r2(before - taxable), taxable, cgst, sgst: cgst, igst,
      roundOff: r2(grand - gross), grand };
  });

  protected readonly moneyTotal = computed(() => {
    this.version();
    return r2(this.moneyLines.reduce((a, l) => a + (l.amount ?? 0), 0));
  });

  protected readonly journal = computed(() => {
    this.version();
    const dr = r2(this.moneyLines.filter((l) => l.drCr === 'DR').reduce((a, l) => a + (l.amount ?? 0), 0));
    const cr = r2(this.moneyLines.filter((l) => l.drCr === 'CR').reduce((a, l) => a + (l.amount ?? 0), 0));
    return { dr, cr, diff: r2(dr - cr) };
  });

  constructor() {
    this.api.ledgers().subscribe((l) => {
      this.ledgers.set(l);
      this.defaults();
    });
    this.api.groups().subscribe((g) => this.groups.set(g));
    this.api.items().subscribe((i) => this.items.set(i));
    // a new type or an entry to change: start the form afresh
    effect(() => {
      const id = this.id();
      const from = this.from();
      this.type();
      untracked(() => {
        this.lastSaved.set(null);
        this.fromQuote.set(null);
        if (id) this.api.voucher(Number(id)).subscribe((v) => this.fill(v));
        else {
          this.reset();
          if (from && this.cls() === 'SALES') this.api.voucher(Number(from)).subscribe((q) => this.fillFromQuotation(q));
        }
      });
    });
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    if (this.quickOpen() || this.designOpen()) return;
    const k = keyName(e);
    if (k === 'Alt+A') {
      e.preventDefault();
      if (this.trade()) this.addItemLine(); else if (this.cls() !== 'CONTRA') this.addMoneyLine();
    } else if (k === 'Alt+C' && this.trade()) {
      e.preventDefault();
      this.openQuick();
    } else if (k === 'Ctrl+S' || k === 'Ctrl+Enter') {
      e.preventDefault();
      this.save();
    } else if (k === 'Escape' && !document.querySelector('.p-select-overlay, .p-dialog')) {
      this.router.navigateByUrl('/portal/vouchers');
    }
  }

  protected formKeys(e: KeyboardEvent): void {
    // Ctrl+S inside a field: handled by keys(); this only stops the browser's own save dialog
    if (keyName(e) === 'Ctrl+S') e.preventDefault();
  }

  protected reset(): void {
    this.loaded.set(null);
    this.error.set('');
    this.date = today();
    this.partyId = null;
    this.accountId = null;
    this.pos = this.company.active()?.stateCode ?? null;
    this.reference = '';
    this.narration = '';
    this.contraAmount = null;
    this.fromId = null;
    this.toId = null;
    this.itemLines = [blankItem(), blankItem()];
    this.terms = this.cls() === 'QUOTATION' ? DEFAULT_QUOTATION_TERMS : '';
    this.intro = '';
    this.typedParty.set(false);
    this.typed = { name: '', phone: '', gstin: '', address: '' };
    this.billDiscType = 'PCT';
    this.billDiscValue = null;
    this.billGst = null;
    this.moneyLines = this.cls() === 'JOURNAL' ? [blankMoney('DR'), blankMoney('CR')] : [blankMoney(), blankMoney()];
    this.defaults();
    this.touch();
    setTimeout(() => this.dateBox()?.nativeElement.focus());
  }

  /** Cash for money in and out; the first sales or purchase account. */
  private defaults(): void {
    const cash = this.moneyAccounts().find((l) => l.kind === 'CASH') ?? this.moneyAccounts()[0];
    if (!this.cashBankId && cash) this.cashBankId = cash.id;
    if (!this.accountId) this.accountId = this.accountOptions()[0]?.id ?? null;
  }

  private fill(v: Voucher): void {
    this.loaded.set(v);
    this.date = v.voucherDate;
    this.reference = v.reference ?? '';
    this.narration = v.narration ?? '';
    if (VOUCHER_LOOK[v.voucherClass].trade) {
      this.partyId = v.partyLedgerId ?? null;
      this.accountId = v.accountLedgerId ?? null;
      this.pos = v.placeOfSupply ?? null;
      this.itemLines = v.lines.map((l) => lineFrom(l));
      this.terms = v.terms ?? '';
      this.intro = v.intro ?? '';
      this.typedParty.set(!v.partyLedgerId && !!v.partyName);
      this.billDiscType = v.billDiscountType ?? 'PCT';
      this.billDiscValue = v.billDiscountValue ?? null;
      this.billGst = v.billGstRate ?? null;
      this.typed = { name: v.partyName ?? '', phone: v.partyPhone ?? '', gstin: v.partyGstin ?? '', address: v.partyAddress ?? '' };
    } else if (v.voucherClass === 'CONTRA') {
      this.fromId = v.lines.find((l) => l.drCr === 'CR')?.ledgerId ?? null;
      this.toId = v.lines.find((l) => l.drCr === 'DR')?.ledgerId ?? null;
      this.contraAmount = v.grandTotal;
    } else if (v.voucherClass === 'JOURNAL') {
      this.moneyLines = v.lines.map((l) => ({ ledgerId: l.ledgerId ?? null, amount: l.amount, drCr: l.drCr ?? 'DR', description: l.description ?? '' }));
    } else {
      const accountSide: DrCr = v.voucherClass === 'RECEIPT' ? 'DR' : 'CR';
      const accounts = v.lines.filter((l) => l.drCr === accountSide && this.moneyAccounts().some((m) => m.id === l.ledgerId));
      this.cashBankId = accounts[0]?.ledgerId ?? this.cashBankId;
      this.moneyLines = v.lines.filter((l) => !accounts.includes(l))
        .map((l) => ({ ledgerId: l.ledgerId ?? null, amount: l.amount, drCr: l.drCr ?? 'CR', description: l.description ?? '' }));
    }
    this.touch();
  }

  /** A new sales invoice from a quotation: its customer, place of supply, lines, drawings and terms; today's date. */
  private fillFromQuotation(q: Voucher): void {
    if (q.voucherClass !== 'QUOTATION') return;
    this.partyId = q.partyLedgerId ?? null;
    this.accountId = q.accountLedgerId ?? this.accountId;
    this.pos = q.placeOfSupply ?? this.pos;
    this.reference = q.voucherNumber;
    this.narration = q.narration ?? '';
    this.intro = q.intro ?? '';
    this.terms = (q.terms ?? '').split(/\r?\n/).filter((t) => !/valid for/i.test(t)).join('\n');
    // an invoice needs items from the masters: a typed item becomes the item of the same name, or is left to be picked
    this.itemLines = [...q.lines.map((l) => {
      const line = lineFrom(l);
      // billed by area on the quotation: the invoice counts the pieces, at the price of one piece
      if (isArea(line.unit) && line.pieces) {
        line.rate = r2(((line.qty ?? 0) * (line.rate ?? 0)) / line.pieces);
        line.qty = line.pieces;
        line.pieces = null;
      }
      if (!line.typed) return line;
      const same = this.items().find((i) => i.active && i.name.trim().toLowerCase() === line.itemName.trim().toLowerCase());
      return { ...line, typed: false, itemId: same?.id ?? null, fromQuote: line.itemName };
    }), blankItem()];
    this.fromQuote.set(q.voucherNumber);
    this.billDiscType = q.billDiscountType ?? 'PCT';
    this.billDiscValue = q.billDiscountValue ?? null;
    this.touch();
    // a customer typed on the quotation: offer to add them as a customer now, with what was typed
    if (!q.partyLedgerId && q.partyName) {
      const same = this.ledgers().find((l) => l.active && l.name.trim().toLowerCase() === q.partyName!.trim().toLowerCase());
      if (same) {
        this.partyId = same.id;
        this.partyChanged();
      } else {
        this.openQuick();
        this.quick = { name: q.partyName, gstin: q.partyGstin ?? '', phone: q.partyPhone ?? '', address: q.partyAddress ?? '',
          stateCode: q.partyGstin?.slice(0, 2) ?? q.placeOfSupply ?? this.company.active()?.stateCode ?? null };
      }
    }
  }

  /** Quotations: type the customer instead of picking one (what was searched for becomes the name). */
  protected typeParty(name: string): void {
    this.typed = { name: name.trim(), phone: '', gstin: '', address: '' };
    this.partyId = null;
    this.partyFilter = '';
    this.typedParty.set(true);
    this.pos = this.company.active()?.stateCode ?? null;
    this.touch();
    setTimeout(() => document.getElementById(name.trim() ? 'v-pphone' : 'v-pname')?.focus());
  }

  protected pickListedParty(): void {
    this.typedParty.set(false);
    this.touch();
  }

  /** A typed GSTIN sets the place of supply (its first two digits are the state). */
  protected typedGstinChanged(): void {
    const g = this.typed.gstin.trim().toUpperCase();
    if (/^\d{2}/.test(g) && this.states.some((s) => s.code === g.slice(0, 2))) this.pos = g.slice(0, 2);
    this.touch();
  }

  /** Quotations: type the item instead of picking it from Items (GST 18% to start with; change it if needed). */
  protected typeItem(l: ItemLine, name: string): void {
    Object.assign(l, { typed: true, itemId: null, itemName: name.trim(), hsnSac: '', unit: l.unit || 'Nos', gstRate: l.gstRate ?? 18, fromQuote: undefined });
    l.qty ??= 1;
    this.itemFilter = '';
    if (this.itemLines[this.itemLines.length - 1] === l) this.itemLines.push(blankItem());
    this.touch();
    const i = this.itemLines.indexOf(l);
    setTimeout(() => (document.getElementById('li-' + i) as HTMLInputElement | null)?.focus());
  }

  protected typedItemChanged(l: ItemLine): void {
    if (this.itemLines[this.itemLines.length - 1] === l && l.itemName.trim()) this.itemLines.push(blankItem());
    this.touch();
  }

  protected pickListedItem(l: ItemLine): void {
    l.typed = false;
    this.touch();
  }

  protected readonly designLine = computed(() => {
    this.version();
    const i = this.designIndex();
    return i == null ? null : this.itemLines[i] ?? null;
  });

  /** W1, W2...: the next code for a new drawing (D1... once a door layout is picked). */
  protected readonly nextLabel = computed(() => {
    this.version();
    return `W${this.itemLines.filter((l) => l.design).length + 1}`;
  });

  protected openDesign(i: number): void {
    this.designIndex.set(i);
    this.designOpen.set(true);
  }

  protected designSaved(e: DesignResult): void {
    const i = this.designIndex();
    const l = this.itemLines[i ?? -1];
    if (!l) return;
    l.design = e.design;
    l.costing = e.design ? e.costing : null;
    if (e.design && this.quotation() && isArea(l.unit)) {
      l.pieces ||= 1;
      l.qty = this.areaOf(l);
    }
    if (e.design && e.costing && e.applyRate) {
      // the costing's unit price is for one piece: per sq ft (or sq m) when the line is billed by area
      const per = this.quotation() && isArea(l.unit) ? this.areaOf(l) / (l.pieces || 1) : 1;
      l.rate = per ? r2((e.costing.unitPrice ?? 0) / per) : l.rate;
      l.qty ??= 1;
    }
    this.touch();
  }

  protected area(l: ItemLine): boolean {
    return isArea(l.unit);
  }

  /** The drawing's area times the pieces, in the line's measure (sq ft or sq m). */
  private areaOf(l: ItemLine): number {
    if (!l.design) return l.qty ?? 0;
    const one = /sqm/i.test(l.unit) ? (l.design.width * l.design.height) / 1e6 : sqftOf(l.design);
    return Math.round(one * (l.pieces || 1) * 1000) / 1000;
  }

  protected piecesChanged(l: ItemLine): void {
    if (l.design) l.qty = this.areaOf(l);
    this.touch();
  }

  /** Another measure: by area, the pieces are kept and the qty becomes the drawing's area; back to a count, the pieces. */
  protected measureChanged(l: ItemLine): void {
    l.unit = (l.unit ?? '').toString().slice(0, 10);
    if (isArea(l.unit)) {
      l.pieces ||= l.qty && Number.isInteger(l.qty) ? l.qty : 1;
      if (l.design) l.qty = this.areaOf(l);
    } else if (l.pieces) {
      l.qty = l.pieces;
      l.pieces = null;
    }
    this.touch();
  }

  /** "23.25 sq ft × 2 = 46.50 sq ft · ₹795.70 / sq ft" for a drawn line. */
  protected areaNote(l: ItemLine, i: number): string | null {
    if (!l.design) return null;
    const one = sqftOf(l.design);
    const pcs = isArea(l.unit) ? l.pieces || 1 : l.qty || 1;
    const total = one * pcs;
    const taxable = this.calc().lines[i]?.taxable ?? 0;
    return `${one.toFixed(2)} sq ft × ${pcs} = ${total.toFixed(2)} sq ft` + (taxable && total ? ` · ₹${money(taxable / total)} / sq ft` : '');
  }

  protected size(d: Design): string {
    return sizeText(d);
  }

  protected partyChanged(): void {
    const p = this.party();
    this.pos = p?.stateCode ?? this.company.active()?.stateCode ?? null;
    this.touch();
  }

  protected balanceText(): string {
    const p = this.party();
    return p && p.creditDays ? ` · ${p.creditDays} days credit` : '';
  }

  protected itemChanged(l: ItemLine): void {
    const item = this.items().find((i) => i.id === l.itemId);
    if (item) {
      l.rate = this.salesSide() ? item.salePrice || l.rate : item.purchasePrice || l.rate;
      l.qty ??= 1;
      if (this.quotation()) {
        l.gstRate = item.gstRate;
        if (!l.unit) {
          l.unit = item.unit;
          if (!this.measures().includes(item.unit)) this.measures.update((m) => [...m, item.unit]);
        }
      }
    }
    if (this.itemLines[this.itemLines.length - 1] === l && l.itemId) this.itemLines.push(blankItem());
    this.touch();
  }

  protected stockNote(l: ItemLine): { text: string; low: boolean } | null {
    const item = this.items().find((i) => i.id === l.itemId);
    if (!item || item.service || item.inStock == null) return null;
    const low = this.cls() === 'SALES' && (l.qty ?? 0) > item.inStock;
    return { text: `In stock: ${item.inStock} ${item.unit} · HSN ${item.hsnSac ?? '-'}`, low };
  }

  protected addItemLine(): void {
    this.itemLines.push(blankItem());
    this.touch();
  }

  protected removeItemLine(i: number): void {
    this.itemLines.splice(i, 1);
    if (!this.itemLines.length) this.itemLines.push(blankItem());
    this.touch();
  }

  protected addMoneyLine(): void {
    const j = this.journal();
    this.moneyLines.push(blankMoney(this.cls() === 'JOURNAL' && j.diff > 0 ? 'CR' : 'DR', this.cls() === 'JOURNAL' ? Math.abs(j.diff) || null : null));
    this.touch();
  }

  protected removeMoneyLine(i: number): void {
    this.moneyLines.splice(i, 1);
    this.touch();
  }

  /** The entry as the backend takes it: ledger lines get their Dr / Cr from the plain-language layout. */
  private request(): VoucherRequest | string {
    const c = this.cls();
    let lines: LineRequest[];
    if (this.trade()) {
      const typedParty = this.quotation() && this.typedParty();
      if (typedParty && !this.typed.name.trim()) return 'Type the customer\'s name.';
      if (!typedParty && !this.partyId) return `Choose the ${this.salesSide() ? 'customer' : 'supplier'}${this.quotation() ? ', or type their name' : ''}.`;
      const pending = this.itemLines.find((l) => l.fromQuote && !l.itemId);
      if (pending) return `Pick the item for “${pending.fromQuote}” (it was typed on the quotation), or remove that line.`;
      const used = this.itemLines.filter((l) => l.itemId || (this.quotation() && l.typed && l.itemName.trim()));
      lines = used.map((l) => ({
        itemId: l.typed ? null : l.itemId, qty: l.qty, rate: l.rate, discountPct: l.discountPct, description: l.description || null,
        design: l.design ? JSON.stringify(l.design) : null,
        ...(l.typed ? { itemName: l.itemName.trim(), hsnSac: l.hsnSac.trim() || null } : {}),
        ...(this.quotation() ? { unit: (l.unit ?? '').trim() || null, gstRate: l.gstRate ?? 0, pieces: isArea(l.unit) ? l.pieces || null : null } : {}),
        costing: l.costing ? JSON.stringify(l.costing) : null,
      }));
      if (!lines.length) return 'Add at least one item.';
      if (lines.some((l) => !l.qty)) return 'Enter a quantity on every line.';
    } else if (c === 'CONTRA') {
      if (!this.fromId || !this.toId || this.fromId === this.toId) return 'Choose two different accounts.';
      if (!this.contraAmount) return 'Enter the amount.';
      lines = [{ ledgerId: this.toId, amount: this.contraAmount, drCr: 'DR' }, { ledgerId: this.fromId, amount: this.contraAmount, drCr: 'CR' }];
    } else {
      const used = this.moneyLines.filter((l) => l.ledgerId && l.amount);
      if (!used.length) return 'Add at least one line with an account and an amount.';
      if (c === 'JOURNAL') {
        if (this.journal().diff !== 0) return `Debits and credits differ by ₹${money(Math.abs(this.journal().diff))}.`;
        lines = used.map((l) => ({ ledgerId: l.ledgerId, amount: l.amount, drCr: l.drCr, description: l.description || null }));
      } else {
        if (!this.cashBankId) return 'Choose the cash or bank account.';
        const accountSide: DrCr = c === 'RECEIPT' ? 'DR' : 'CR';
        const other: DrCr = accountSide === 'DR' ? 'CR' : 'DR';
        lines = [{ ledgerId: this.cashBankId, amount: this.moneyTotal(), drCr: accountSide },
          ...used.map((l) => ({ ledgerId: l.ledgerId, amount: l.amount, drCr: other, description: l.description || null }))];
      }
    }
    return {
      ...(this.quotation() && this.typedParty() ? {
        partyName: this.typed.name.trim(), partyPhone: this.typed.phone.trim() || null, partyAddress: this.typed.address.trim() || null,
        partyGstin: this.typed.gstin.trim().toUpperCase() || null,
      } : {}),
      voucherClass: c, voucherDate: this.date, partyLedgerId: this.trade() && !(this.quotation() && this.typedParty()) ? this.partyId : null, accountLedgerId: this.trade() ? this.accountId : null,
      placeOfSupply: this.trade() ? this.pos : null, reference: this.reference || null, narration: this.narration || null, lines,
      version: this.loaded()?.version ?? null, terms: this.trade() ? this.terms.trim() || null : null,
      intro: this.trade() ? this.intro.trim() || null : null,
      billDiscountType: this.billDiscountAllowed() && this.billDiscValue ? this.billDiscType : null,
      billDiscountValue: this.billDiscountAllowed() && this.billDiscValue ? this.billDiscValue : null,
      billGstRate: this.quotation() ? this.billGst : null,
    };
  }

  protected save(): void {
    if (this.saving()) return;
    this.error.set('');
    const req = this.request();
    if (typeof req === 'string') return this.error.set(req);
    this.saving.set(true);
    const id = this.loaded()?.id;
    this.api.saveVoucher(req, id).subscribe({
      next: (v) => {
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: `${VOUCHER_LOOK[v.voucherClass].title} ${v.voucherNumber} saved`, detail: `₹${money(v.grandTotal)}` });
        if (id || this.fromQuote()) {
          this.router.navigateByUrl(`/portal/vouchers/${v.id}`);
        } else {
          this.reset();
          this.lastSaved.set(v);
          this.api.items().subscribe((i) => this.items.set(i)); // stock moved
        }
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }

  protected openQuick(): void {
    this.quick = { name: '', gstin: '', phone: '', address: '', stateCode: this.company.active()?.stateCode ?? null };
    this.quickError.set('');
    this.quickOpen.set(true);
  }

  protected saveQuick(): void {
    const groupName = this.salesSide() ? 'Sundry Debtors' : 'Sundry Creditors';
    const group = this.groups().find((g) => g.name === groupName);
    if (!this.quick.name.trim() || !group) return this.quickError.set('Enter the name.');
    const gstin = this.quick.gstin.trim().toUpperCase();
    this.api.saveLedger({ name: this.quick.name.trim(), groupId: group.id, gstin, phone: this.quick.phone, address: this.quick.address || undefined,
      stateCode: gstin ? gstin.slice(0, 2) : (this.quick.stateCode ?? undefined), openingBalance: 0, active: true }).subscribe({
      next: (l) => {
        this.ledgers.update((all) => [...all, l]);
        this.partyId = l.id;
        this.typedParty.set(false);
        this.partyChanged();
        this.quickOpen.set(false);
      },
      error: (e) => this.quickError.set(apiProblem(e).message),
    });
  }
}

function blankItem(): ItemLine {
  return { itemId: null, description: '', qty: null, rate: null, discountPct: null, design: null, typed: false, itemName: '', hsnSac: '', unit: '', gstRate: 18,
    pieces: null, costing: null };
}

/** A saved line as the form edits it: an item from Items, or (quotations) an item typed by hand. */
function lineFrom(l: LineView): ItemLine {
  const typed = !l.itemId && !!l.itemName;
  return {
    itemId: l.itemId ?? null, description: l.description ?? '', qty: l.qty ?? null, rate: l.rate ?? null, discountPct: l.discountPct || null,
    design: parseDesign(l.design), typed, itemName: typed ? l.itemName ?? '' : '', hsnSac: typed ? l.hsnSac ?? '' : '',
    unit: l.unit ?? '', gstRate: l.gstRate ?? 18, pieces: l.pieces ?? null, costing: parseCosting(l.costing),
  };
}

function blankMoney(drCr: DrCr = 'CR', amount: number | null = null): MoneyLine {
  return { ledgerId: null, amount, drCr, description: '' };
}

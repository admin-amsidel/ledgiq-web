/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { downloadCsv, MoneyPipe } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { EnterNext } from '../enter-next';
import { Item, Unit } from '../models';
import { keyName } from '../shortcuts.service';

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28].map((r) => ({ value: r, label: `${r}%` }));

interface Form {
  id?: number; name: string; sku: string; hsnSac: string; unitId: number | null; gstRate: number; salePrice: number | null;
  purchasePrice: number | null; openingQty: number | null; openingRate: number | null; reorderLevel: number | null; service: boolean; active: boolean;
}

/** Goods and services with HSN/SAC, GST rate, prices, opening stock and reorder level. Stock in hand shows live. */
@Component({
  selector: 'app-items',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, MoneyPipe, EnterNext],
  template: `
    <div class="p-head">
      <div><h1>Items</h1><p>What you sell and buy. <kbd class="key">Alt+N</kbd> adds one.</p></div>
      <div class="head-actions">
        <p-button label="New item" icon="pi pi-plus" (onClick)="open()" />
        <p-button label="New service" icon="pi pi-briefcase" [outlined]="true" (onClick)="open(undefined, true)" />
      </div>
    </div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf grow"><label for="it-q">Search</label>
          <input #search pInputText id="it-q" placeholder="Name, code or HSN  ( / )" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <label class="check"><p-checkbox [ngModel]="lowOnly()" (ngModelChange)="lowOnly.set($event)" [binary]="true" /> Below reorder level only</label>
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Item</th><th>Code</th><th>HSN/SAC</th><th class="num">GST</th><th class="num">Sale price (₹)</th>
            <th class="num">Purchase price (₹)</th><th class="num">In stock</th><th></th></tr></thead>
          <tbody>
            @for (i of shown(); track i.id) {
              <tr class="row-link" tabindex="0" (click)="open(i)" (keydown.enter)="open(i)">
                <td><b>{{ i.name }}</b></td><td>{{ i.sku }}</td><td>{{ i.hsnSac }}</td><td class="num">{{ i.gstRate }}%</td>
                <td class="num">{{ i.salePrice | money }}</td><td class="num">{{ i.purchasePrice | money }}</td>
                <td class="num" [class.neg]="low(i)">{{ i.service ? '—' : qty(i.inStock) + ' ' + i.unit }}</td>
                <td>@if (i.service) { <span class="badge">Service</span> } @if (low(i)) { <span class="badge warn">Reorder</span> }
                  @if (!i.active) { <span class="badge off">Off</span> }</td>
              </tr>
            } @empty { <tr><td colspan="8" class="p-empty">No items yet. Press <kbd class="key">Alt+N</kbd> to add your first.</td></tr> }
          </tbody>
        </table>
      </div>
    </section>

    <p-dialog [header]="form.id ? 'Change item' : form.service ? 'New service' : 'New item'" [visible]="dialog()" (visibleChange)="dialog.set($event)"
              [modal]="true" [style]="{ width: '680px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }" (onShow)="focusFirst()">
      <form appEnterNext class="form-grid" (ngSubmit)="save()" (keydown)="formKeys($event)">
        <div class="pf span-all"><label for="if-name">Name <span class="req">*</span></label>
          <input #first pInputText id="if-name" name="name" [(ngModel)]="form.name" maxlength="150" /></div>
        <div class="pf"><label for="if-sku">Code / barcode</label><input pInputText id="if-sku" name="sku" [(ngModel)]="form.sku" maxlength="40" /></div>
        <div class="pf"><label for="if-hsn">{{ form.service ? 'SAC' : 'HSN' }} code</label>
          <input pInputText id="if-hsn" name="hsn" [(ngModel)]="form.hsnSac" maxlength="10" inputmode="numeric" /></div>
        <div class="pf"><label for="if-unit">Unit <span class="req">*</span></label>
          <p-select inputId="if-unit" name="unit" [options]="units()" optionLabel="symbol" optionValue="id" [(ngModel)]="form.unitId" appendTo="body" /></div>
        <div class="pf"><label for="if-gst">GST rate <span class="req">*</span></label>
          <p-select inputId="if-gst" name="gst" [options]="rates" optionLabel="label" optionValue="value" [(ngModel)]="form.gstRate" appendTo="body" /></div>
        <div class="pf"><label for="if-sale">Sale price (₹, before GST)</label>
          <p-inputnumber inputId="if-sale" name="sale" [(ngModel)]="form.salePrice" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" locale="en-IN" [min]="0" /></div>
        <div class="pf"><label for="if-buy">Purchase price (₹, before GST)</label>
          <p-inputnumber inputId="if-buy" name="buy" [(ngModel)]="form.purchasePrice" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" locale="en-IN" [min]="0" /></div>
        @if (!form.service) {
          <div class="pf"><label for="if-oq">Opening stock (quantity)</label>
            <p-inputnumber inputId="if-oq" name="oq" [(ngModel)]="form.openingQty" mode="decimal" [maxFractionDigits]="3" locale="en-IN" /></div>
          <div class="pf"><label for="if-or">Opening rate (₹ per unit)</label>
            <p-inputnumber inputId="if-or" name="or" [(ngModel)]="form.openingRate" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" locale="en-IN" [min]="0" /></div>
          <div class="pf"><label for="if-re">Reorder level</label>
            <p-inputnumber inputId="if-re" name="re" [(ngModel)]="form.reorderLevel" mode="decimal" [maxFractionDigits]="3" locale="en-IN" [min]="0" />
            <small class="hint">Ledgiq warns when stock falls below this.</small></div>
        }
        <label class="check"><p-checkbox name="service" [(ngModel)]="form.service" [binary]="true" /> Service (no stock kept)</label>
        <label class="check"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" /> In use</label>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        <span class="dialog-keys"><kbd class="key">Enter</kbd> next · <kbd class="key">Ctrl+S</kbd> save · <kbd class="key">Esc</kbd> close</span>
        @if (form.id) { <p-button label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
})
export class ItemsPage {
  private readonly api = inject(ApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('first');
  protected readonly rates = GST_RATES;

  protected readonly items = signal<Item[]>([]);
  protected readonly units = signal<Unit[]>([]);
  protected readonly q = signal('');
  protected readonly lowOnly = signal(false);
  protected readonly dialog = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected form: Form = this.blank();

  protected readonly shown = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    return this.items().filter((i) => (!this.lowOnly() || this.low(i))
      && words.every((w) => `${i.name} ${i.sku ?? ''} ${i.hsnSac ?? ''}`.toLowerCase().includes(w)));
  });

  constructor() {
    this.api.units().subscribe((u) => this.units.set(u));
    this.load();
  }

  private load(): void {
    this.api.items().subscribe((i) => this.items.set(i));
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    if (this.dialog()) return;
    if (keyName(e) === 'Alt+N') {
      e.preventDefault();
      this.open();
    } else if (e.key === '/' && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      this.searchBox()?.nativeElement.focus();
    }
  }

  protected formKeys(e: KeyboardEvent): void {
    if (keyName(e) === 'Ctrl+S') {
      e.preventDefault();
      this.save();
    }
  }

  protected low(i: Item): boolean {
    return !i.service && i.reorderLevel != null && (i.inStock ?? 0) < i.reorderLevel;
  }

  protected qty(v?: number): string {
    return v == null ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(v);
  }

  private blank(service = false): Form {
    const nos = this.units?.()?.find((u) => u.symbol === (service ? 'Hrs' : 'Nos'));
    return { name: '', sku: '', hsnSac: '', unitId: nos?.id ?? null, gstRate: 18, salePrice: null, purchasePrice: null, openingQty: null,
      openingRate: null, reorderLevel: null, service, active: true };
  }

  protected open(i?: Item, service = false): void {
    this.error.set('');
    this.form = i ? { id: i.id, name: i.name, sku: i.sku ?? '', hsnSac: i.hsnSac ?? '', unitId: i.unitId, gstRate: i.gstRate, salePrice: i.salePrice,
      purchasePrice: i.purchasePrice, openingQty: i.openingQty, openingRate: i.openingRate, reorderLevel: i.reorderLevel ?? null, service: i.service,
      active: i.active } : this.blank(service);
    this.dialog.set(true);
  }

  protected focusFirst(): void {
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  protected save(): void {
    const f = this.form;
    if (!f.name.trim()) return this.error.set('Enter the item name.');
    if (!f.unitId) return this.error.set('Choose the unit.');
    this.saving.set(true);
    const body = { ...f, name: f.name.trim(), salePrice: f.salePrice ?? 0, purchasePrice: f.purchasePrice ?? 0, openingQty: f.openingQty ?? 0,
      openingRate: f.openingRate ?? 0 } as unknown as Partial<Item>;
    this.api.saveItem(body, f.id).subscribe({
      next: (i) => {
        this.saving.set(false);
        this.dialog.set(false);
        this.toast.add({ severity: 'success', summary: f.id ? 'Item saved' : 'Item added', detail: i.name });
        this.load();
      },
      error: (e) => { this.saving.set(false); this.error.set(apiProblem(e).message); },
    });
  }

  protected remove(): void {
    const id = this.form.id!;
    this.confirm.confirm({
      header: 'Delete item?', message: `Delete ${this.form.name}?`, acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.api.deleteItem(id).subscribe({
        next: () => { this.dialog.set(false); this.load(); },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }

  protected export(): void {
    downloadCsv('items', ['Item', 'Code', 'HSN/SAC', 'Unit', 'GST %', 'Sale price', 'Purchase price', 'In stock', 'Reorder level'],
      this.shown().map((i) => [i.name, i.sku, i.hsnSac, i.unit, i.gstRate, i.salePrice, i.purchasePrice, i.inStock, i.reorderLevel]));
  }
}

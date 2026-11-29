/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { downloadCsv, DrCrPipe } from '../../shared/format';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { EnterNext } from '../enter-next';
import { keyName } from '../shortcuts.service';
import { Group, GstRegType, Ledger, LedgerKind, STATES } from '../models';

type Filter = 'ALL' | 'CUSTOMERS' | 'SUPPLIERS' | 'MONEY' | 'OTHER';

interface Form {
  id?: number; name: string; alias: string; groupId: number | null; kind: LedgerKind | null; amount: number; side: 'DR' | 'CR';
  gstRegType: GstRegType | null; gstin: string; stateCode: string | null; pan: string; phone: string; email: string; address: string;
  creditDays: number | null; creditLimit: number | null; active: boolean; system: boolean;
}

export const KIND_LABELS: Partial<Record<LedgerKind, string>> = {
  GENERAL: 'General account', PARTY: 'Customer / supplier', CASH: 'Cash', BANK: 'Bank', SALES: 'Sales account', PURCHASE: 'Purchase account',
  OUTPUT_CGST: 'Output CGST', OUTPUT_SGST: 'Output SGST', OUTPUT_IGST: 'Output IGST', INPUT_CGST: 'Input CGST', INPUT_SGST: 'Input SGST',
  INPUT_IGST: 'Input IGST', ROUND_OFF: 'Round off',
};

/**
 * Every account of the company. "New customer" and "New supplier" put the ledger in the right group by themselves, so
 * nobody needs to know where Sundry Debtors are; opening balances are entered as an amount and Dr / Cr.
 */
@Component({
  selector: 'app-ledgers',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, TextareaModule, DrCrPipe, EnterNext],
  template: `
    <div class="p-head">
      <div><h1>Ledgers</h1><p>Customers, suppliers, banks and every other account. <kbd class="key">Alt+N</kbd> adds one.</p></div>
      <div class="head-actions">
        <p-button label="New customer" icon="pi pi-user-plus" (onClick)="open(undefined, 'Sundry Debtors')" />
        <p-button label="New supplier" icon="pi pi-truck" [outlined]="true" (onClick)="open(undefined, 'Sundry Creditors')" />
        <p-button label="Other ledger" icon="pi pi-plus" [text]="true" (onClick)="open()" />
      </div>
    </div>
    <section class="p-card">
      <div class="toolbar">
        <div class="pf grow"><label for="lg-q">Search</label>
          <input #search pInputText id="lg-q" placeholder="Name, alias, GSTIN or phone  ( / )" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <div class="chips" role="group" aria-label="Show">
          @for (f of filters; track f.key) { <button type="button" class="chip" [class.on]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }}</button> }
        </div>
        <p-button icon="pi pi-file-excel" label="Excel" [text]="true" (onClick)="export()" />
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Name</th><th>Group</th><th>Type</th><th>GSTIN</th><th>Phone</th><th class="num">Opening (₹)</th><th></th></tr></thead>
          <tbody>
            @for (l of shown(); track l.id) {
              <tr class="row-link" tabindex="0" (click)="open(l)" (keydown.enter)="open(l)">
                <td><b>{{ l.name }}</b>@if (l.alias) { <span class="muted"> · {{ l.alias }}</span> }</td>
                <td>{{ l.groupName }}</td><td>{{ kinds[l.kind] }}</td><td>{{ l.gstin }}</td><td>{{ l.phone }}</td>
                <td class="num">{{ l.openingBalance | drcr }}</td>
                <td>@if (!l.active) { <span class="badge off">Off</span> } @if (l.systemLedger) { <span class="badge">Built-in</span> }</td>
              </tr>
            } @empty { <tr><td colspan="7" class="p-empty">No ledgers match.</td></tr> }
          </tbody>
        </table>
      </div>
    </section>

    <p-dialog [header]="form.id ? 'Change ledger' : title()" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '720px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }" (onShow)="focusFirst()">
      <form appEnterNext class="form-grid" (ngSubmit)="save()" (keydown)="formKeys($event)">
        <div class="pf span-all"><label for="lf-name">Name <span class="req">*</span></label>
          <input #first pInputText id="lf-name" name="name" [(ngModel)]="form.name" maxlength="150" /></div>
        <div class="pf"><label for="lf-group">Group <span class="req">*</span></label>
          <p-select inputId="lf-group" name="group" [options]="groupOptions()" optionLabel="label" optionValue="id" [(ngModel)]="form.groupId"
                    [filter]="true" filterBy="label" [disabled]="form.system" appendTo="body" placeholder="Choose where it belongs" (onChange)="groupChanged()" />
          <small class="hint">Customers: Sundry Debtors · Suppliers: Sundry Creditors · Banks: Bank Accounts</small></div>
        <div class="pf"><label for="lf-alias">Short name <span class="opt">(optional)</span></label>
          <input pInputText id="lf-alias" name="alias" [(ngModel)]="form.alias" maxlength="60" /></div>
        <div class="pf"><label for="lf-open">Opening balance (₹)</label>
          <p-inputnumber inputId="lf-open" name="amount" [(ngModel)]="form.amount" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" locale="en-IN" [min]="0" /></div>
        <div class="pf"><label id="lf-side">Balance side</label>
          <p-selectbutton name="side" [options]="sides" optionLabel="label" optionValue="value" [(ngModel)]="form.side" ariaLabelledBy="lf-side" [allowEmpty]="false" />
          <small class="hint">Dr: they owe you / you have it. Cr: you owe them.</small></div>
        @if (isParty()) {
          <div class="pf"><label for="lf-gstin">GSTIN <span class="opt">(registered businesses)</span></label>
            <input pInputText id="lf-gstin" name="gstin" [(ngModel)]="form.gstin" maxlength="15" (ngModelChange)="gstinChanged()" style="text-transform: uppercase" /></div>
          <div class="pf"><label for="lf-state">State</label>
            <p-select inputId="lf-state" name="state" [options]="states" optionLabel="name" optionValue="code" [(ngModel)]="form.stateCode" [filter]="true"
                      [showClear]="true" appendTo="body" placeholder="Same as the company" />
            <small class="hint">Decides CGST + SGST (same state) or IGST.</small></div>
          <div class="pf"><label for="lf-reg">GST registration</label>
            <p-select inputId="lf-reg" name="reg" [options]="regTypes" optionLabel="label" optionValue="value" [(ngModel)]="form.gstRegType" [showClear]="true" appendTo="body" /></div>
          <div class="pf"><label for="lf-phone">Phone</label><input pInputText id="lf-phone" name="phone" [(ngModel)]="form.phone" maxlength="20" inputmode="tel" /></div>
          <div class="pf"><label for="lf-email">Email</label><input pInputText id="lf-email" name="email" [(ngModel)]="form.email" maxlength="150" type="email" /></div>
          <div class="pf"><label for="lf-pan">PAN</label><input pInputText id="lf-pan" name="pan" [(ngModel)]="form.pan" maxlength="10" style="text-transform: uppercase" /></div>
          <div class="pf"><label for="lf-days">Credit days</label>
            <p-inputnumber inputId="lf-days" name="days" [(ngModel)]="form.creditDays" [min]="0" [max]="365" /></div>
          <div class="pf"><label for="lf-limit">Credit limit (₹)</label>
            <p-inputnumber inputId="lf-limit" name="limit" [(ngModel)]="form.creditLimit" mode="decimal" locale="en-IN" [min]="0" /></div>
          <div class="pf span-all"><label for="lf-addr">Address</label>
            <textarea pTextarea id="lf-addr" name="address" [(ngModel)]="form.address" rows="2" maxlength="500"></textarea></div>
        }
        <label class="check span-all"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" [disabled]="form.system" /> In use</label>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        <span class="dialog-keys"><kbd class="key">Enter</kbd> next field · <kbd class="key">Ctrl+S</kbd> save · <kbd class="key">Esc</kbd> close</span>
        @if (form.id && !form.system) { <p-button label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        @if (form.id && auth.can('LEDGER_REPORT')) { <p-button label="Statement" icon="pi pi-file" [text]="true" (onClick)="statement()" /> }
        <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
})
export class LedgersPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly router = inject(Router);
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('first');

  protected readonly kinds = KIND_LABELS;
  protected readonly states = STATES;
  protected readonly sides = [{ label: 'Dr', value: 'DR' }, { label: 'Cr', value: 'CR' }];
  protected readonly regTypes = [
    { label: 'Regular', value: 'REGULAR' }, { label: 'Composition', value: 'COMPOSITION' },
    { label: 'Unregistered business', value: 'UNREGISTERED' }, { label: 'Consumer', value: 'CONSUMER' },
  ];
  protected readonly filters: { key: Filter; label: string }[] = [
    { key: 'ALL', label: 'All' }, { key: 'CUSTOMERS', label: 'Customers' }, { key: 'SUPPLIERS', label: 'Suppliers' },
    { key: 'MONEY', label: 'Cash & bank' }, { key: 'OTHER', label: 'Others' },
  ];

  protected readonly ledgers = signal<Ledger[]>([]);
  protected readonly groups = signal<Group[]>([]);
  protected readonly q = signal('');
  protected readonly filter = signal<Filter>('ALL');
  protected readonly dialog = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly title = signal('New ledger');
  protected form: Form = blank();

  protected readonly groupOptions = computed(() => this.groups().map((g) => ({ id: g.id, label: g.primaryGroup ? g.name : `${g.name}  (in ${g.primaryName})` })));

  protected readonly shown = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    const groups = this.groups();
    const under = (l: Ledger, name: string) => isUnder(groups, l.groupId, name);
    return this.ledgers().filter((l) => {
      const f = this.filter();
      if (f === 'CUSTOMERS' && !under(l, 'Sundry Debtors')) return false;
      if (f === 'SUPPLIERS' && !under(l, 'Sundry Creditors')) return false;
      if (f === 'MONEY' && l.kind !== 'CASH' && l.kind !== 'BANK') return false;
      if (f === 'OTHER' && (l.kind === 'CASH' || l.kind === 'BANK' || under(l, 'Sundry Debtors') || under(l, 'Sundry Creditors'))) return false;
      const text = `${l.name} ${l.alias ?? ''} ${l.gstin ?? ''} ${l.phone ?? ''} ${l.groupName}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  });

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.groups().subscribe((g) => this.groups.set(g));
    this.api.ledgers().subscribe((l) => this.ledgers.set(l));
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    if (this.dialog()) return;
    const k = keyName(e);
    if (k === 'Alt+N') {
      e.preventDefault();
      this.open(undefined, 'Sundry Debtors');
    } else if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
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

  protected isParty(): boolean {
    const g = this.form.groupId;
    return g != null && (isUnder(this.groups(), g, 'Sundry Debtors') || isUnder(this.groups(), g, 'Sundry Creditors'));
  }

  protected open(l?: Ledger, groupName?: string): void {
    this.error.set('');
    if (l) {
      this.form = {
        id: l.id, name: l.name, alias: l.alias ?? '', groupId: l.groupId, kind: l.kind, amount: Math.abs(l.openingBalance),
        side: l.openingBalance < 0 ? 'CR' : 'DR', gstRegType: l.gstRegType ?? null, gstin: l.gstin ?? '', stateCode: l.stateCode ?? null,
        pan: l.pan ?? '', phone: l.phone ?? '', email: l.email ?? '', address: l.address ?? '', creditDays: l.creditDays ?? null,
        creditLimit: l.creditLimit ?? null, active: l.active, system: l.systemLedger,
      };
    } else {
      const g = groupName ? this.groups().find((x) => x.name === groupName) : undefined;
      this.form = { ...blank(), groupId: g?.id ?? null, side: groupName === 'Sundry Creditors' ? 'CR' : 'DR' };
      this.title.set(groupName === 'Sundry Debtors' ? 'New customer' : groupName === 'Sundry Creditors' ? 'New supplier' : 'New ledger');
    }
    this.dialog.set(true);
  }

  protected focusFirst(): void {
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  protected groupChanged(): void {
    this.form.kind = null; // the backend picks Customer/supplier, Bank or Cash from the group
  }

  protected gstinChanged(): void {
    const g = this.form.gstin.trim().toUpperCase();
    if (/^\d{2}/.test(g)) this.form.stateCode = g.slice(0, 2);
    if (g.length === 15) {
      this.form.pan = g.slice(2, 12);
      this.form.gstRegType ??= 'REGULAR';
    }
  }

  protected save(): void {
    if (!this.form.name.trim()) return this.error.set('Enter the ledger name.');
    if (!this.form.groupId) return this.error.set('Choose the group.');
    const f = this.form;
    const body = {
      name: f.name.trim(), alias: f.alias, groupId: f.groupId, kind: f.kind ?? undefined,
      openingBalance: (f.amount || 0) * (f.side === 'CR' ? -1 : 1), gstRegType: f.gstRegType ?? undefined,
      gstin: f.gstin.trim().toUpperCase(), stateCode: f.stateCode ?? '', pan: f.pan.trim().toUpperCase(), phone: f.phone, email: f.email,
      address: f.address, creditDays: f.creditDays ?? undefined, creditLimit: f.creditLimit ?? undefined, active: f.active,
    } as Partial<Ledger>;
    this.saving.set(true);
    this.api.saveLedger(body, f.id).subscribe({
      next: (l) => {
        this.saving.set(false);
        this.dialog.set(false);
        this.toast.add({ severity: 'success', summary: f.id ? 'Ledger saved' : 'Ledger added', detail: l.name });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }

  protected remove(): void {
    const id = this.form.id!;
    this.confirm.confirm({
      header: 'Delete ledger?', message: `Delete ${this.form.name}? This cannot be undone.`, acceptLabel: 'Delete', rejectLabel: 'Keep',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.api.deleteLedger(id).subscribe({
        next: () => { this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'Ledger deleted' }); this.load(); },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }

  protected statement(): void {
    this.dialog.set(false);
    this.router.navigate(['/portal/reports/ledger'], { queryParams: { ledger: this.form.id } });
  }

  protected export(): void {
    downloadCsv('ledgers', ['Name', 'Alias', 'Group', 'Type', 'GSTIN', 'State', 'Phone', 'Email', 'Opening balance (Dr+ / Cr-)'],
      this.shown().map((l) => [l.name, l.alias, l.groupName, KIND_LABELS[l.kind], l.gstin, l.stateCode, l.phone, l.email, l.openingBalance]));
  }
}

function blank(): Form {
  return { name: '', alias: '', groupId: null, kind: null, amount: 0, side: 'DR', gstRegType: null, gstin: '', stateCode: null, pan: '',
    phone: '', email: '', address: '', creditDays: null, creditLimit: null, active: true, system: false };
}

/** The group is the named one or sits under it. */
export function isUnder(groups: Group[], groupId: number, name: string): boolean {
  const byId = new Map(groups.map((g) => [g.id, g]));
  let g = byId.get(groupId);
  for (let i = 0; g && i < 50; i++) {
    if (g.name === name) return true;
    g = g.parentId ? byId.get(g.parentId) : undefined;
  }
  return false;
}

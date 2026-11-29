/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { Unit } from '../models';
import { keyName } from '../shortcuts.service';

/** Units of measure: symbol, name and how many decimals a quantity may have. */
@Component({
  selector: 'app-units',
  imports: [FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule],
  template: `
    <div class="p-head">
      <div><h1>Units</h1><p>Nos, Kg, Box… <kbd class="key">Alt+N</kbd> adds one.</p></div>
      <div class="head-actions"><p-button label="New unit" icon="pi pi-plus" (onClick)="open()" /></div>
    </div>
    <section class="p-card">
      <table class="tbl">
        <thead><tr><th>Symbol</th><th>Name</th><th class="num">Decimals</th></tr></thead>
        <tbody>
          @for (u of units(); track u.id) {
            <tr class="row-link" tabindex="0" (click)="open(u)" (keydown.enter)="open(u)"><td><b>{{ u.symbol }}</b></td><td>{{ u.name }}</td><td class="num">{{ u.decimals }}</td></tr>
          }
        </tbody>
      </table>
    </section>
    <p-dialog [header]="form.id ? 'Change unit' : 'New unit'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true" [style]="{ width: '420px' }">
      <form class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="uf-s">Symbol <span class="req">*</span></label><input pInputText id="uf-s" name="s" [(ngModel)]="form.symbol" maxlength="10" autofocus /></div>
        <div class="pf"><label for="uf-d">Decimals</label><p-inputnumber inputId="uf-d" name="d" [(ngModel)]="form.decimals" [min]="0" [max]="4" [showButtons]="true" /></div>
        <div class="pf span-all"><label for="uf-n">Name <span class="req">*</span></label><input pInputText id="uf-n" name="n" [(ngModel)]="form.name" maxlength="60" /></div>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        @if (form.id) { <p-button label="Delete" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        <p-button label="Save" icon="pi pi-check" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
})
export class UnitsPage {
  private readonly api = inject(ApiService);
  private readonly toast = inject(MessageService);
  protected readonly units = signal<Unit[]>([]);
  protected readonly dialog = signal(false);
  protected readonly error = signal('');
  protected form: Partial<Unit> = {};

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.units().subscribe((u) => this.units.set(u));
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    if (!this.dialog() && keyName(e) === 'Alt+N') {
      e.preventDefault();
      this.open();
    }
  }

  protected open(u?: Unit): void {
    this.error.set('');
    this.form = u ? { ...u } : { symbol: '', name: '', decimals: 0 };
    this.dialog.set(true);
  }

  protected save(): void {
    if (!this.form.symbol?.trim() || !this.form.name?.trim()) return this.error.set('Enter the symbol and name.');
    this.api.saveUnit(this.form, this.form.id).subscribe({
      next: () => { this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'Unit saved' }); this.load(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected remove(): void {
    this.api.deleteUnit(this.form.id!).subscribe({
      next: () => { this.dialog.set(false); this.load(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }
}

/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { CompanyService } from '../company.service';
import { EnterNext } from '../enter-next';
import { Role, ROLE_LABELS, User } from '../models';

const ROLE_HINTS: Record<Role, string> = {
  OWNER: 'Everything, every company', ADMIN: 'Runs a company: users, settings, all entries',
  ACCOUNTANT: 'All entries and reports', BILLING: 'Sales, receipts, returns and customers', VIEWER: 'Dashboard and reports, read only',
};

/** Who signs in: role, company, and a temporary PIN they replace at first sign-in. */
@Component({
  selector: 'app-users',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectModule, EnterNext],
  template: `
    <div class="p-head">
      <div><h1>Users</h1><p>What each role may open is set under Menu access.</p></div>
      <div class="head-actions"><p-button label="New user" icon="pi pi-user-plus" (onClick)="open()" /></div>
    </div>
    <section class="p-card">
      <table class="tbl">
        <thead><tr><th>Name</th><th>User ID</th><th>Role</th><th>Company</th><th>Phone</th><th></th></tr></thead>
        <tbody>
          @for (u of users(); track u.id) {
            <tr class="row-link" tabindex="0" (click)="open(u)" (keydown.enter)="open(u)">
              <td><b>{{ u.name }}</b></td><td>{{ u.userId }}</td><td>{{ labels[u.role] }}</td><td>{{ u.brandName ?? 'All companies' }}</td><td>{{ u.phone }}</td>
              <td>@if (!u.active) { <span class="badge off">Off</span> } @if (u.mustChangePin) { <span class="badge warn">Temporary PIN</span> }</td></tr>
          }
        </tbody>
      </table>
    </section>
    <p-dialog [header]="form.id ? 'Change user' : 'New user'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '600px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form appEnterNext class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="u-name">Name <span class="req">*</span></label><input pInputText id="u-name" name="name" [(ngModel)]="form.name" maxlength="120" /></div>
        <div class="pf"><label for="u-id">User ID <span class="req">*</span></label><input pInputText id="u-id" name="uid" [(ngModel)]="form.userId" maxlength="40" autocapitalize="none" /></div>
        <div class="pf"><label for="u-role">Role <span class="req">*</span></label>
          <p-select inputId="u-role" name="role" [options]="roles()" optionLabel="label" optionValue="value" [(ngModel)]="form.role" appendTo="body" />
          <small class="hint">{{ form.role ? hints[form.role] : '' }}</small></div>
        <div class="pf"><label for="u-co">Company</label>
          <p-select inputId="u-co" name="co" [options]="company.companies()" optionLabel="name" optionValue="id" [(ngModel)]="form.brandId"
                    [showClear]="form.role === 'OWNER' || form.role === 'ADMIN'" placeholder="All companies" appendTo="body" /></div>
        <div class="pf"><label for="u-phone">Phone</label><input pInputText id="u-phone" name="phone" [(ngModel)]="form.phone" maxlength="20" /></div>
        <div class="pf"><label for="u-mail">Email</label><input pInputText id="u-mail" name="mail" [(ngModel)]="form.email" maxlength="150" /></div>
        @if (!form.id) {
          <div class="pf span-all"><label for="u-pin">Temporary PIN <span class="req">*</span></label>
            <input pInputText id="u-pin" name="pin" [(ngModel)]="pin" autocomplete="off" />
            <small class="hint">2 letters, 1 special character, 3 numbers (e.g. Ab@123). They choose their own at first sign-in.</small></div>
        }
        <label class="check span-all"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" /> Can sign in</label>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer>
        @if (form.id) { <p-button label="Reset PIN" icon="pi pi-key" [text]="true" (onClick)="resetOpen.set(true)" /> }
        <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
    <p-dialog header="Reset PIN" [visible]="resetOpen()" (visibleChange)="resetOpen.set($event)" [modal]="true" [style]="{ width: '400px' }">
      <div class="pf"><label for="r-pin">Temporary PIN</label><input pInputText id="r-pin" [(ngModel)]="pin" autocomplete="off" /></div>
      <ng-template #footer><p-button label="Reset" icon="pi pi-check" (onClick)="reset()" /></ng-template>
    </p-dialog>
  `,
})
export class UsersPage {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  protected readonly company = inject(CompanyService);
  private readonly toast = inject(MessageService);
  protected readonly labels = ROLE_LABELS;
  protected readonly hints = ROLE_HINTS;
  protected readonly users = signal<User[]>([]);
  protected readonly dialog = signal(false);
  protected readonly resetOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected form: Partial<User> = {};
  protected pin = '';
  protected readonly roles = computed(() => (Object.keys(ROLE_LABELS) as Role[])
    .filter((r) => this.auth.user()?.role === 'OWNER' || (r !== 'OWNER' && r !== 'ADMIN'))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] })));

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.users().subscribe((u) => this.users.set(u));
  }

  protected open(u?: User): void {
    this.error.set('');
    this.pin = '';
    this.form = u ? { ...u } : { name: '', userId: '', role: 'BILLING', brandId: this.company.activeId() ?? undefined, active: true };
    this.dialog.set(true);
  }

  protected save(): void {
    const f = this.form;
    if (!f.name?.trim() || !f.userId?.trim() || !f.role) return this.error.set('Enter the name, user ID and role.');
    this.saving.set(true);
    this.api.saveUser({ ...f, pin: f.id ? undefined : this.pin }, f.id).subscribe({
      next: () => { this.saving.set(false); this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'User saved' }); this.load(); },
      error: (e) => { this.saving.set(false); this.error.set(apiProblem(e).message); },
    });
  }

  protected reset(): void {
    this.api.resetPin(this.form.id!, this.pin).subscribe({
      next: () => { this.resetOpen.set(false); this.toast.add({ severity: 'success', summary: 'PIN reset', detail: 'Share it with them; they change it at sign-in.' }); this.load(); },
      error: (e) => this.toast.add({ severity: 'error', summary: apiProblem(e).message }),
    });
  }
}

/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ApiService } from '../api.service';
import { apiProblem } from '../auth.service';
import { Group } from '../models';
import { keyName } from '../shortcuts.service';

const NATURE: Record<string, string> = { ASSET: 'What you own', LIABILITY: 'What you owe', INCOME: 'Income', EXPENSE: 'Expenses' };

/** The chart of accounts: the standard groups (fixed) and your own sub-groups under them. */
@Component({
  selector: 'app-groups',
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, SelectModule],
  template: `
    <div class="p-head">
      <div><h1>Account groups</h1><p>The standard groups come ready; add sub-groups to sort ledgers your way. <kbd class="key">Alt+N</kbd></p></div>
      <div class="head-actions"><p-button label="New sub-group" icon="pi pi-plus" (onClick)="open()" /></div>
    </div>
    @for (n of natures; track n) {
      <section class="p-card">
        <h2>{{ label(n) }}</h2>
        <table class="tbl">
          <tbody>
            @for (g of byNature(n); track g.id) {
              <tr [class.group]="g.primaryGroup" [class.sub]="!g.primaryGroup" [class.row-link]="!g.systemGroup" [attr.tabindex]="g.systemGroup ? null : 0"
                  (click)="!g.systemGroup && open(g)" (keydown.enter)="!g.systemGroup && open(g)">
                <td>{{ g.name }}</td><td class="muted">{{ g.primaryGroup ? '' : 'under ' + g.parentName }}</td>
                <td class="num">@if (g.systemGroup) { <span class="badge off">Standard</span> }</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }
    <p-dialog [header]="form.id ? 'Change group' : 'New sub-group'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '460px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form class="form-grid" (ngSubmit)="save()">
        <div class="pf span-all"><label for="gf-name">Name <span class="req">*</span></label>
          <input pInputText id="gf-name" name="name" [(ngModel)]="form.name" maxlength="100" autofocus /></div>
        <div class="pf span-all"><label for="gf-parent">Under <span class="req">*</span></label>
          <p-select inputId="gf-parent" name="parent" [options]="parents()" optionLabel="name" optionValue="id" [(ngModel)]="form.parentId"
                    [filter]="true" appendTo="body" /></div>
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
export class GroupsPage {
  private readonly api = inject(ApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  protected readonly natures = ['LIABILITY', 'ASSET', 'INCOME', 'EXPENSE'];
  protected readonly groups = signal<Group[]>([]);
  protected readonly dialog = signal(false);
  protected readonly error = signal('');
  protected form: { id?: number; name: string; parentId: number | null } = { name: '', parentId: null };
  protected readonly parents = computed(() => this.groups().filter((g) => g.id !== this.form.id));

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.groups().subscribe((g) => this.groups.set(g));
  }

  @HostListener('document:keydown', ['$event'])
  protected keys(e: KeyboardEvent): void {
    if (!this.dialog() && keyName(e) === 'Alt+N') {
      e.preventDefault();
      this.open();
    }
  }

  protected label(n: string): string {
    return NATURE[n];
  }

  /** Each primary group followed by the groups under it. */
  protected byNature(n: string): Group[] {
    const all = this.groups().filter((g) => g.nature === n);
    return all.filter((g) => g.primaryGroup).flatMap((p) => [p, ...all.filter((g) => !g.primaryGroup && g.primaryName === p.name)]);
  }

  protected open(g?: Group): void {
    this.error.set('');
    this.form = g ? { id: g.id, name: g.name, parentId: g.parentId ?? null } : { name: '', parentId: null };
    this.dialog.set(true);
  }

  protected save(): void {
    if (!this.form.name.trim() || !this.form.parentId) return this.error.set('Enter a name and choose where it sits.');
    this.api.saveGroup({ name: this.form.name.trim(), parentId: this.form.parentId }, this.form.id).subscribe({
      next: () => { this.dialog.set(false); this.toast.add({ severity: 'success', summary: 'Group saved' }); this.load(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected remove(): void {
    const id = this.form.id!;
    this.confirm.confirm({
      header: 'Delete group?', message: `Delete ${this.form.name}?`, acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.api.deleteGroup(id).subscribe({
        next: () => { this.dialog.set(false); this.load(); },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }
}

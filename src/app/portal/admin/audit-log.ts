/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { ApiService } from '../api.service';
import { AuditEntry } from '../models';

/** The edit log: every change to masters and entries in this company, newest first. It cannot be changed. */
@Component({
  selector: 'app-audit-log',
  imports: [FormsModule, DatePipe, InputTextModule],
  template: `
    <div class="p-head"><div><h1>Edit log</h1><p>Who changed what and when (the latest 200 changes). Nothing here can be edited or deleted.</p></div></div>
    <section class="p-card">
      <div class="toolbar"><div class="pf grow"><label for="al-q">Search</label>
        <input pInputText id="al-q" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="User, record or change" /></div></div>
      <table class="tbl">
        <thead><tr><th>When</th><th>User</th><th>Record</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>
          @for (e of shown(); track e.id) {
            <tr><td class="nowrap">{{ e.at | date: 'd MMM y, HH:mm' }}</td><td>{{ e.userId }}</td><td>{{ e.entity }} #{{ e.entityId }}</td>
              <td><span class="badge" [class.bad]="e.action === 'CANCEL' || e.action === 'DELETE'">{{ e.action }}</span></td><td>{{ e.detail }}</td></tr>
          } @empty { <tr><td colspan="5" class="p-empty">No changes yet.</td></tr> }
        </tbody>
      </table>
    </section>
  `,
})
export class AuditLogPage {
  private readonly api = inject(ApiService);
  protected readonly rows = signal<AuditEntry[]>([]);
  protected readonly q = signal('');
  protected readonly shown = computed(() => {
    const words = this.q().toLowerCase().split(/\s+/).filter(Boolean);
    return this.rows().filter((e) => words.every((w) => `${e.userId} ${e.entity} ${e.action} ${e.detail ?? ''}`.toLowerCase().includes(w)));
  });

  constructor() {
    this.api.audit().subscribe((r) => this.rows.set(r));
  }
}

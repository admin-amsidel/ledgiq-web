/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { apiProblem, AuthService } from '../auth.service';
import { CompanyService } from '../company.service';

/** Change PIN; a temporary PIN must be replaced here before anything else opens. */
@Component({
  selector: 'app-change-pin',
  imports: [FormsModule, ButtonModule, MessageModule, PasswordModule],
  template: `
    <div class="p-head"><div><h1>Change PIN</h1><p>Choose a PIN only you know.</p></div></div>
    <section class="p-card narrow">
      @if (auth.user()?.mustChangePin) {
        <p-message severity="info">You signed in with a temporary PIN. Choose your own PIN to continue.</p-message>
      }
      <form class="form" (ngSubmit)="save()">
        <div class="pf"><label for="cp-cur">Current PIN <span class="req">*</span></label>
          <p-password inputId="cp-cur" name="cur" [(ngModel)]="current" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="current-password" /></div>
        <div class="pf"><label for="cp-new">New PIN <span class="req">*</span></label>
          <p-password inputId="cp-new" name="new" [(ngModel)]="fresh" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password" />
          <ul class="rules">
            @for (r of rules(); track r.text) { <li [class.ok]="r.ok"><i class="pi" [class.pi-check]="r.ok" [class.pi-circle]="!r.ok"></i>{{ r.text }}</li> }
          </ul></div>
        <div class="pf"><label for="cp-again">New PIN again <span class="req">*</span></label>
          <p-password inputId="cp-again" name="again" [(ngModel)]="again" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password" /></div>
        @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
        <p-button type="submit" label="Save new PIN" icon="pi pi-check" [loading]="saving()" />
      </form>
    </section>
  `,
  styles: `.narrow { max-width: 460px; } .form { display: grid; gap: 16px; margin-top: 12px; }`,
})
export class ChangePin {
  protected readonly auth = inject(AuthService);
  private readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  protected current = '';
  protected readonly freshPin = signal('');
  protected again = '';
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected get fresh(): string { return this.freshPin(); }
  protected set fresh(v: string) { this.freshPin.set(v ?? ''); }

  protected readonly rules = computed(() => {
    const p = this.freshPin();
    return [
      { text: 'At least 2 letters', ok: (p.match(/\p{L}/gu) ?? []).length >= 2 },
      { text: 'At least 3 numbers', ok: (p.match(/\d/g) ?? []).length >= 3 },
      { text: 'At least 1 special character (@ # $ …)', ok: /[^\p{L}\d\s]/u.test(p) },
      { text: 'No spaces', ok: p.length > 0 && !/\s/.test(p) },
    ];
  });

  protected save(): void {
    this.error.set('');
    if (!this.current || !this.fresh) return this.error.set('Fill in all three PINs.');
    if (this.fresh !== this.again) return this.error.set('The new PINs do not match.');
    if (this.rules().some((r) => !r.ok)) return this.error.set('The new PIN does not meet the rules above.');
    this.saving.set(true);
    this.auth.changePin(this.current, this.fresh).subscribe({
      next: (u) => {
        this.toast.add({ severity: 'success', summary: 'PIN changed' });
        this.company.load(u.brandId).subscribe();
        this.auth.reloadAccess().subscribe();
        this.router.navigateByUrl('/portal/home');
      },
      error: (e) => {
        this.error.set(apiProblem(e).message);
        this.saving.set(false);
      },
    });
  }
}

/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { CREDITS } from '../../shared/credits';
import { apiProblem, AuthService } from '../auth.service';
import { PortalStyles } from '../portal-styles';

/** Sign in with the user ID and PIN an admin gave; the left panel carries the Ledgiq brand, as on the Company Portal. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, PasswordModule, MessageModule, PortalStyles],
  template: `
    <app-portal-styles />
    <main class="login">
      <section class="panel panel--brand">
        <a class="back" routerLink="/"><span aria-hidden="true">←</span> Ledgiq home</a>
        <div class="brand">
          <img class="mark" src="brand/ledgiq-mark.png" alt="" width="64" height="77" />
          <p class="kicker">Billing · Inventory · Accounts · GST</p>
          <h1>Ledgiq</h1>
          <p class="lede">Smarter business. Simplified accounting. Everything a growing business bills and books, in one place.</p>
        </div>
        <img class="art" src="images/ledgiq-dashboard.png" alt="" width="925" height="545" />
        <p class="foot">Sales · Purchases · Stock · Reports</p>
      </section>

      <section class="panel panel--form">
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <h2>Sign in</h2>
          <p class="sub">Use the user ID and PIN given to you by your admin.</p>
          @if (reason() === 'expired') {
            <p-message severity="warn">Your session ended. Please sign in again.</p-message>
          }
          <div class="pf">
            <label for="l-user">User ID</label>
            <input pInputText id="l-user" formControlName="userId" autocomplete="username" autocapitalize="none" spellcheck="false"
                   [invalid]="show('userId')" autofocus />
            @if (show('userId')) { <small class="error">Enter your user ID.</small> }
          </div>
          <div class="pf">
            <label for="l-pin">PIN</label>
            <p-password inputId="l-pin" formControlName="password" [feedback]="false" [toggleMask]="true" autocomplete="current-password"
                        [invalid]="show('password')" [fluid]="true" />
            @if (show('password')) { <small class="error">Enter your PIN.</small> }
          </div>
          @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
          <p-button type="submit" [label]="busy() ? 'Signing in…' : 'Sign in'" [loading]="busy()" [fluid]="true" />
          <p class="help">Forgot your PIN or locked out? Ask your admin to reset it.</p>
        </form>
        <p class="credit">{{ credits.copyright }} · {{ credits.line }}</p>
      </section>
    </main>
  `,
  styles: `
    :host { display: block; background: var(--bg); }
    .credit { margin: 24px 0 0; text-align: center; color: var(--muted); font-size: .75rem; }
    .login { min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
    .panel { padding: 40px clamp(20px, 5vw, 64px); display: flex; flex-direction: column; }
    .panel--brand { position: relative; overflow: hidden; color: #fff; justify-content: space-between; gap: 28px;
      background: radial-gradient(90% 60% at 100% 100%, rgba(56, 189, 248, .45), transparent 60%),
        radial-gradient(80% 60% at 0% 0%, rgba(251, 146, 60, .3), transparent 55%), linear-gradient(150deg, #7c3aed 0%, #5b3df5 45%, #3730a3 100%); }
    .back { color: #e4dcff; text-decoration: none; font-size: .85rem; letter-spacing: .08em; align-self: flex-start; }
    .back:hover { color: #fff; }
    .brand .mark { width: 64px; height: auto; margin-bottom: 22px; padding: 10px; border-radius: 18px; background: #fff;
      box-shadow: 0 12px 30px -10px rgba(20, 10, 80, .55); }
    .brand .kicker { color: #fde68a; }
    h1 { font-size: clamp(2.2rem, 4.5vw, 3.2rem); color: #fff; font-weight: 800; }
    .lede { color: #ede9fe; max-width: 36ch; margin: 14px 0 0; }
    .art { width: 100%; max-width: 540px; height: auto; align-self: center; border-radius: 18px; box-shadow: 0 30px 60px -30px rgba(20, 10, 80, .7); }
    .foot { margin: 0; font-size: .78rem; letter-spacing: .14em; text-transform: uppercase; color: #d6ccff; }
    .panel--form { justify-content: center; align-items: center; }
    form { width: 100%; max-width: 380px; display: grid; gap: 18px; }
    h2 { font-size: 2rem; }
    .sub { margin: -10px 0 6px; color: var(--muted); font-size: .95rem; }
    .help { margin: 0; font-size: .85rem; color: var(--muted); text-align: center; }
    @media (max-width: 820px) {
      .login { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      .panel--brand { padding-block: 20px 28px; gap: 18px; }
      .brand .mark { width: 52px; padding: 8px; margin-bottom: 14px; }
      .lede, .foot, .art { display: none; }
      .panel--form { justify-content: flex-start; padding-top: 32px; }
    }
  `,
})
export class Login {
  protected readonly credits = CREDITS;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly next = input<string>();
  readonly reason = input<string>();

  protected readonly form = inject(FormBuilder).nonNullable.group({ userId: ['', Validators.required], password: ['', Validators.required] });
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly error = signal('');

  protected show(name: 'userId' | 'password'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid) return;
    this.busy.set(true);
    const { userId, password } = this.form.getRawValue();
    this.auth.login(userId.trim(), password).subscribe({
      next: (user) => {
        const back = this.next()?.startsWith('/portal') ? this.next()! : '/portal';
        this.router.navigateByUrl(user.mustChangePin ? '/portal/change-pin' : back);
      },
      error: (err) => {
        this.error.set(apiProblem(err).message);
        this.form.controls.password.reset();
        this.busy.set(false);
      },
    });
  }
}

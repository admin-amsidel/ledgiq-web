/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CREDITS } from '../../shared/credits';

/** TODO (before going live): where "Request a Demo" mails to. */
const DEMO_EMAIL = 'sales@your-company.example';

/**
 * Ledgiq's public page, after the brand's landing design: the promise, the five things it manages, the laptop with the
 * live dashboard, why it is easy, and the way in (Request a Demo in the hero, Sign in). Plain HTML and CSS: no PrimeNG here.
 */
@Component({
  selector: 'app-landing',
  imports: [RouterLink],
  template: `
    <header class="top">
      <div class="container top__in">
        <a class="logo" href="#home" aria-label="Ledgiq home"><img src="brand/ledgiq-logo.png" alt="Ledgiq" width="150" height="42" /></a>
        <span class="tag">Smarter Business. Simplified Accounting.</span>
        <button type="button" class="burger" [attr.aria-expanded]="menu()" aria-label="Menu" (click)="menu.set(!menu())">☰</button>
        <nav class="nav" [class.open]="menu()" (click)="menu.set(false)">
          <a href="#home" class="on">Home</a><a href="#features">Features</a><a href="#keyboard">Easy to use</a><a href="#gst">GST</a><a href="#contact">Support</a>
        </nav>
        <div class="cta"><a class="btn" routerLink="/login">Sign in →</a></div>
      </div>
    </header>

    <main>
      <section class="hero" id="home">
        <div class="container hero__in">
          <div class="hero__text">
            <h1>Complete Business Management for <span>Growing Businesses</span></h1>
            <p class="lede">Manage your sales, purchases, inventory, accounts and more, all in one place.</p>
            <ul class="mods">
              <li class="m1"><svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>Sales &amp; Billing</li>
              <li class="m2"><svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>Purchases</li>
              <li class="m3"><svg viewBox="0 0 24 24"><path d="M12 2 3 7l9 5 9-5-9-5ZM3 12l9 5 9-5M3 17l9 5 9-5"/></svg>Inventory &amp; Stock</li>
              <li class="m4"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.9 3.1-6 7-6s7 2.1 7 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.4.5 4 2.4 4 5"/></svg>Customers &amp; Suppliers</li>
              <li class="m5"><svg viewBox="0 0 24 24"><path d="M3 20h18M5 16l5-5 4 3 6-7M15 7h5v5"/></svg>Reports &amp; Analytics</li>
            </ul>
            <div class="hero__cta">
              <a class="btn btn--big" [href]="demoMail">Request a Demo →</a>
              <a class="play" href="#features"><span aria-hidden="true">▶</span> See what it does</a>
            </div>
          </div>
          <div class="hero__art"><img src="images/ledgiq-dashboard.png" alt="The Ledgiq business dashboard on a laptop" width="925" height="545" /></div>
        </div>
      </section>

      <section class="strip">
        <div class="container strip__in">
          <div><b>All-in-One Solution</b><span>Billing, stock, accounts and GST together</span></div>
          <div><b>Real-Time Insights</b><span>Every report is live the moment you save</span></div>
          <div><b>Accurate &amp; Reliable</b><span>Double entry checked on every save</span></div>
          <div><b>Scalable &amp; Flexible</b><span>Many companies, many users, one login</span></div>
          <div><b>Dedicated Support</b><span>Help whenever you need it</span></div>
        </div>
      </section>

      <section class="sec" id="features">
        <div class="container">
          <p class="kicker">Everything a business bills and books</p>
          <h2>Simple enough for anyone. Complete enough for your accountant.</h2>
          <div class="grid">
            <article><h3>GST invoices in seconds</h3><p>Pick the customer and items; CGST, SGST or IGST and round-off are worked out for you. Print or share at once.</p></article>
            <article><h3>Stock that keeps itself</h3><p>Every bill moves stock. See what is in hand, what is running low and its value at average cost.</p></article>
            <article><h3>Money in, money out</h3><p>Record what customers paid and what you paid, in plain words. Ledgiq does the debits and credits.</p></article>
            <article><h3>Know who owes you</h3><p>Money to collect and to pay, largest first, with a one-click WhatsApp reminder.</p></article>
            <article><h3>Books your CA trusts</h3><p>Trial balance, profit &amp; loss, balance sheet and ledger statements, always in agreement, with an edit log of every change.</p></article>
            <article><h3>Many companies, one place</h3><p>Run each business with its own books, colours and GSTIN. Give every person only the menus they need.</p></article>
          </div>
        </div>
      </section>

      <section class="sec sec--tint" id="keyboard">
        <div class="container two">
          <div>
            <p class="kicker">Built for speed</p>
            <h2>Hands on the keyboard, never lost in menus</h2>
            <p>Every screen opens with one key, from anywhere. Enter moves to the next field, Ctrl+S saves and starts the next bill. Forgot a key? Press F1. Looking for something? Ctrl+K and type.</p>
          </div>
          <ul class="keys">
            <li><kbd>F8</kbd> Sales invoice</li><li><kbd>F9</kbd> Purchase bill</li><li><kbd>F6</kbd> Money received</li><li><kbd>F5</kbd> Money paid</li>
            <li><kbd>Alt+L</kbd> Ledgers</li><li><kbd>Alt+I</kbd> Items</li><li><kbd>Alt+T</kbd> Trial balance</li><li><kbd>Ctrl+K</kbd> Find anything</li>
          </ul>
        </div>
      </section>

      <section class="sec" id="gst">
        <div class="container">
          <p class="kicker">GST made clear</p>
          <h2>Ready for your monthly returns</h2>
          <p class="lead2">Output tax, input credit and what to pay, with the HSN summary for GSTR-1, for any period you choose.</p>
        </div>
      </section>

      <section class="sec sec--cta" id="contact">
        <div class="container cta-box">
          <h2>See Ledgiq with your own business</h2>
          <p>Sign in if your company already uses Ledgiq.</p>
          <div class="hero__cta"><a class="btn btn--big btn--line-light" routerLink="/login">Sign in</a></div>
        </div>
      </section>
    </main>
    <footer class="foot"><div class="container">{{ credits.copyright }} · {{ credits.line }}</div></footer>
  `,
  styles: `
    :host { display: block; --violet: #5b2ee8; --violet2: #6a4bf0; }
    .container { max-width: 1240px; margin: 0 auto; padding: 0 20px; }
    .top { position: sticky; top: 0; z-index: 10; background: rgba(255,255,255,.94); backdrop-filter: blur(8px); border-bottom: 1px solid #eee; }
    .top__in { display: flex; align-items: center; gap: 22px; height: 76px; }
    .logo img { height: 38px; width: auto; }
    .tag { padding-left: 18px; border-left: 1px solid #ddd; color: #333; font-size: .9rem; font-weight: 500; white-space: nowrap; }
    .nav { display: flex; gap: 26px; margin-left: auto; }
    .nav a { color: #1b1640; text-decoration: none; font-weight: 500; font-size: .95rem; padding: 6px 0; }
    .nav a.on { color: var(--violet); border-bottom: 2px solid var(--violet); }
    .cta { display: flex; gap: 10px; }
    .btn { display: inline-flex; align-items: center; gap: 8px; padding: 11px 20px; border-radius: 10px; background: var(--violet); color: #fff;
      text-decoration: none; font-weight: 700; font-size: .92rem; box-shadow: 0 10px 24px -10px rgba(91, 46, 232, .7); white-space: nowrap; }
    .btn--line { background: #fff; color: var(--violet); border: 1.5px solid var(--violet); box-shadow: none; }
    .btn--big { padding: 15px 28px; font-size: 1.05rem; }
    .btn--light { background: #fff; color: var(--violet); }
    .btn--line-light { background: transparent; border: 1.5px solid #fff; box-shadow: none; }
    .burger { display: none; margin-left: auto; font-size: 1.5rem; background: none; border: 0; cursor: pointer; }
    .hero { background: radial-gradient(60% 80% at 100% 0%, #ede9fe 0, transparent 60%), linear-gradient(180deg, #faf8ff, #fff); }
    .hero__in { display: grid; grid-template-columns: 1fr 1.05fr; gap: 40px; align-items: center; padding: 64px 20px 56px; }
    h1 { font-family: var(--display); font-size: clamp(2.2rem, 4.6vw, 3.6rem); line-height: 1.08; color: #0d0b2a; font-weight: 800; letter-spacing: -.02em; }
    h1 span { color: var(--violet); display: block; }
    .lede { font-size: 1.2rem; color: #3d3a5c; margin: 18px 0 26px; max-width: 34ch; }
    .mods { list-style: none; padding: 0; margin: 0 0 30px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
    .mods li { display: grid; justify-items: center; gap: 8px; padding: 16px 8px; border-radius: 14px; font-size: .82rem; font-weight: 600; text-align: center; color: #1b1640; }
    .mods svg { width: 30px; height: 30px; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .m1 { background: #f3e8ff; } .m1 svg { stroke: #7c3aed; } .m2 { background: #e0f2fe; } .m2 svg { stroke: #0284c7; }
    .m3 { background: #dcfce7; } .m3 svg { stroke: #16a34a; } .m4 { background: #ffedd5; } .m4 svg { stroke: #ea580c; }
    .m5 { background: #fce7f3; } .m5 svg { stroke: #db2777; }
    .hero__cta { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
    .play { color: #1b1640; text-decoration: none; font-weight: 700; display: inline-flex; gap: 10px; align-items: center; }
    .play span { display: grid; place-items: center; width: 40px; height: 40px; border: 2px solid var(--violet); border-radius: 50%; color: var(--violet); font-size: .8rem; }
    .hero__art img { width: 100%; height: auto; border-radius: 18px; filter: drop-shadow(0 30px 40px rgba(40, 20, 120, .18)); }
    .strip { border-top: 1px solid #eee; border-bottom: 1px solid #eee; background: #fff; }
    .strip__in { display: grid; grid-template-columns: repeat(5, 1fr); }
    .strip__in div { padding: 22px 18px; display: grid; gap: 4px; }
    .strip__in div + div { border-left: 1px solid #eee; }
    .strip b { color: #0d0b2a; } .strip span { color: #5d5b78; font-size: .9rem; }
    .sec { padding: 72px 0; }
    .sec--tint { background: #f7f5ff; }
    .kicker { color: var(--violet); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; font-size: .78rem; margin: 0 0 8px; }
    h2 { font-family: var(--display); font-size: clamp(1.6rem, 3vw, 2.3rem); color: #0d0b2a; max-width: 24ch; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 30px; }
    .grid article { padding: 24px; border: 1px solid #ece9f8; border-radius: 16px; background: #fff; box-shadow: 0 10px 30px -20px rgba(40, 20, 120, .25); }
    .grid h3 { font-size: 1.1rem; margin-bottom: 8px; color: #0d0b2a; } .grid p { margin: 0; color: #5d5b78; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: center; }
    .two p { color: #3d3a5c; }
    .keys { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .keys li { display: flex; align-items: center; gap: 12px; padding: 12px 14px; background: #fff; border-radius: 12px; border: 1px solid #ece9f8; font-weight: 600; }
    kbd { font: 700 .8rem var(--body); padding: 5px 9px; border-radius: 6px; background: #ede9fe; color: var(--violet); min-width: 56px; text-align: center; }
    .lead2 { color: #3d3a5c; max-width: 60ch; }
    .sec--cta { background: linear-gradient(135deg, #5b2ee8, #3b82f6); color: #fff; }
    .cta-box { text-align: center; display: grid; justify-items: center; gap: 12px; }
    .cta-box h2 { color: #fff; max-width: none; } .cta-box p { color: #e0e7ff; margin: 0 0 12px; }
    .foot { padding: 22px 0; color: #5d5b78; font-size: .82rem; text-align: center; }
    @media (max-width: 1100px) { .tag { display: none; } .mods { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 900px) {
      /* Sign in stays in the sticky header on phones: logo · Sign in · menu */
      .top__in { gap: 12px; }
      .burger { display: block; order: 3; margin-left: 0; padding: 4px 2px; }
      .cta { order: 2; margin-left: auto; }
      .cta .btn { padding: 9px 16px; font-size: .88rem; }
      .nav { display: none; position: absolute; top: 76px; left: 0; right: 0; flex-direction: column; gap: 0; background: #fff; border-bottom: 1px solid #eee; padding: 8px 20px; }
      .nav.open { display: flex; }
      .hero__in, .two { grid-template-columns: 1fr; } .grid { grid-template-columns: 1fr; }
      .strip__in { grid-template-columns: 1fr 1fr; } .strip__in div + div { border-left: 0; }
    }
  `,
})
export class Landing {
  protected readonly credits = CREDITS;
  /** TODO: the sales team's address for demo requests. */
  protected readonly demoMail = `mailto:${DEMO_EMAIL}?subject=Ledgiq%20demo`;
  protected readonly menu = signal(false);
}

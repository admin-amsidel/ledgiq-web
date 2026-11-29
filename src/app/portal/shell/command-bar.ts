/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { DialogModule } from 'primeng/dialog';
import { AuthService } from '../auth.service';
import { CompanyService } from '../company.service';
import { GLOBAL_KEYS, ShortcutsService } from '../shortcuts.service';

interface Command { label: string; hint: string; icon: string; keys?: string; run: () => void; }

/**
 * Ctrl+K: one box to reach anything by typing a few letters of it: every page the person may open, switching
 * company, Change PIN and Sign out. Arrow keys choose, Enter opens, Esc closes. F1 shows the shortcut list instead.
 */
@Component({
  selector: 'app-command-bar',
  imports: [DialogModule],
  template: `
    <p-dialog [visible]="keys.paletteOpen()" (visibleChange)="keys.paletteOpen.set($event)" [modal]="true" [dismissableMask]="true"
              [showHeader]="false" [style]="{ width: '620px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }"
              position="top" styleClass="cmd-dialog" (onShow)="focus()">
      <div class="cmd">
        <div class="cmd__box">
          <i class="pi pi-search" aria-hidden="true"></i>
          <input #box type="text" [value]="query()" (input)="query.set(box.value); index.set(0)" (keydown)="onKey($event)"
                 placeholder="Type to find a page or action: sales, ledger, gst, trial…" aria-label="Find a page or action"
                 autocomplete="off" spellcheck="false" />
          <kbd>Esc</kbd>
        </div>
        <ul class="cmd__list" role="listbox">
          @for (c of results(); track c.label; let i = $index) {
            <li role="option" [attr.aria-selected]="i === index()" [class.on]="i === index()" (click)="run(c)" (mousemove)="index.set(i)">
              <i class="pi {{ c.icon }}" aria-hidden="true"></i>
              <span><b>{{ c.label }}</b><small>{{ c.hint }}</small></span>
              @if (c.keys) { <kbd>{{ c.keys }}</kbd> }
            </li>
          } @empty {
            <li class="cmd__none">Nothing matches "{{ query() }}"</li>
          }
        </ul>
      </div>
    </p-dialog>

    <p-dialog header="Keyboard shortcuts" [visible]="keys.helpOpen()" (visibleChange)="keys.helpOpen.set($event)" [modal]="true"
              [dismissableMask]="true" [style]="{ width: '640px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <p class="muted help-lede">Everything in Ledgiq works from the keyboard. Open any page from anywhere with its key:</p>
      <div class="help-grid">
        @for (p of auth.pages(); track p.code) {
          @if (p.shortcut) { <div><kbd>{{ p.shortcut }}</kbd><span>{{ p.name }}</span></div> }
        }
        @for (g of globals; track g.keys) { <div><kbd>{{ g.keys }}</kbd><span>{{ g.what }}</span></div> }
      </div>
    </p-dialog>
  `,
  styles: `
    .cmd { margin: -4px -8px; }
    .cmd__box { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-bottom: 1px solid var(--line); }
    .cmd__box i { color: var(--brass-dark); }
    .cmd__box input { flex: 1; border: 0; outline: 0; font: 500 1.05rem var(--body); color: var(--ink); background: none; min-width: 0; }
    .cmd__list { list-style: none; margin: 6px 0 0; padding: 0; max-height: min(420px, 60vh); overflow-y: auto; }
    .cmd__list li { display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 8px; cursor: pointer; }
    .cmd__list li.on { background: var(--accent-soft); }
    .cmd__list li > i { width: 20px; text-align: center; color: var(--brass-dark); }
    .cmd__list li span { flex: 1; display: grid; min-width: 0; }
    .cmd__list li small { color: var(--muted); font-size: .78rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cmd__none { color: var(--muted); cursor: default !important; }
    kbd { font: 600 .72rem/1 var(--body); padding: 4px 7px; border-radius: 6px; border: 1px solid var(--line); background: var(--soft);
      color: var(--pine); white-space: nowrap; box-shadow: 0 1px 0 var(--line); }
    .help-lede { margin: 0 0 14px; }
    .help-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 18px; }
    .help-grid div { display: flex; align-items: center; gap: 10px; font-size: .9rem; }
    .help-grid kbd { min-width: 64px; text-align: center; }
  `,
})
export class CommandBar {
  protected readonly keys = inject(ShortcutsService);
  protected readonly auth = inject(AuthService);
  private readonly company = inject(CompanyService);
  private readonly router = inject(Router);
  protected readonly globals = GLOBAL_KEYS;
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  protected readonly query = signal('');
  protected readonly index = signal(0);

  private readonly commands = computed<Command[]>(() => {
    const pages = this.auth.pages().map((p) => ({
      label: p.name, hint: p.description, icon: p.icon, keys: p.shortcut, run: () => this.router.navigateByUrl(p.path!),
    }));
    const companies = this.company.companies().filter((c) => c.active && c.id !== this.company.activeId()).map((c) => ({
      label: `Switch to ${c.name}`, hint: `Work in company ${c.code}`, icon: 'pi-briefcase', run: () => this.company.select(c.id),
    }));
    return [
      ...pages,
      ...companies,
      { label: 'Keyboard shortcuts', hint: 'Every key Ledgiq knows', icon: 'pi-question-circle', keys: 'F1', run: () => this.keys.helpOpen.set(true) },
      { label: 'Change PIN', hint: 'Choose a new PIN', icon: 'pi-key', run: () => this.router.navigateByUrl('/portal/change-pin') },
      { label: 'Sign out', hint: 'End this session', icon: 'pi-sign-out', run: () => this.auth.logout() },
    ];
  });

  protected readonly results = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const all = this.commands();
    if (!words.length) return all.slice(0, 12);
    return all.filter((c) => words.every((w) => `${c.label} ${c.hint} ${c.keys ?? ''}`.toLowerCase().includes(w))).slice(0, 12);
  });

  constructor() {
    effect(() => {
      if (!this.keys.paletteOpen()) {
        this.query.set('');
        this.index.set(0);
      }
    });
  }

  protected focus(): void {
    setTimeout(() => this.box()?.nativeElement.focus());
  }

  protected onKey(e: KeyboardEvent): void {
    const n = this.results().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.index.update((i) => (n ? (i + 1) % n : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.index.update((i) => (n ? (i - 1 + n) % n : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = this.results()[this.index()];
      if (c) this.run(c);
    }
  }

  protected run(c: Command): void {
    this.keys.paletteOpen.set(false);
    c.run();
  }
}

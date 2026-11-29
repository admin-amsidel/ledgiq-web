/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

/** The keys that work everywhere in the app, besides each page's own shortcut (from the menus). */
export const GLOBAL_KEYS: { keys: string; what: string }[] = [
  { keys: 'Ctrl+K', what: 'Search and jump to any page or action' },
  { keys: 'F1', what: 'This list of shortcuts' },
  { keys: 'Alt+N', what: 'New: add a record on a list page (ledger, item...)' },
  { keys: 'Ctrl+S', what: 'Save the entry or form you are on' },
  { keys: 'Enter', what: 'Next field (on entry screens)' },
  { keys: 'Alt+A', what: 'Add a line (on entry screens)' },
  { keys: 'Ctrl+P', what: 'Print the open invoice' },
  { keys: 'Esc', what: 'Close a pop-up, or go back' },
];

/** "Ctrl+F8", "Alt+L", "F5": the key of a keyboard event in the form the menus use. */
export function keyName(e: KeyboardEvent): string {
  let key = e.key;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3); // letters by position, whatever Alt makes of them
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (key.length === 1) key = key.toUpperCase();
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && key.length > 1 && key !== 'Shift') parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/**
 * The app-wide keyboard: every menu's shortcut (Menus.java on the backend: F8 Sales invoice, Alt+L Ledgers...) opens
 * its page from anywhere, Ctrl+K opens the command bar and F1 the shortcut list. Pages handle their own keys
 * (Ctrl+S, Alt+A, Alt+N) and these never steal them. Function keys are kept from the browser (F5 does not reload).
 */
@Injectable({ providedIn: 'root' })
export class ShortcutsService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly paletteOpen = signal(false);
  readonly helpOpen = signal(false);

  /** Starts listening for as long as the given owner (the app frame) lives. */
  listen(owner: DestroyRef): void {
    const handler = (e: KeyboardEvent) => this.onKey(e);
    document.addEventListener('keydown', handler);
    owner.onDestroy(() => document.removeEventListener('keydown', handler));
  }

  private onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const name = keyName(e);
    if (name === 'Ctrl+K') {
      e.preventDefault();
      this.helpOpen.set(false);
      this.paletteOpen.update((v) => !v);
      return;
    }
    if (name === 'F1') {
      e.preventDefault();
      this.paletteOpen.set(false);
      this.helpOpen.update((v) => !v);
      return;
    }
    const page = this.auth.pages().find((p) => p.shortcut === name);
    if (page?.path) {
      e.preventDefault();
      this.paletteOpen.set(false);
      this.helpOpen.set(false);
      this.router.navigateByUrl(page.path);
      return;
    }
    // keep the browser's own meaning of the function keys out of the way (F5 reload, F3 find...)
    if (/^(Ctrl\+)?F([2-9]|1[0-2])$/.test(name)) e.preventDefault();
  }
}

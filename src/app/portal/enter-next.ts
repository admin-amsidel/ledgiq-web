/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/**
 * On a form: Enter moves to the next field instead of submitting, the way accountants enter vouchers without the
 * mouse. Enter on a button or a text area keeps its meaning, and an open dropdown keeps its Enter (to pick).
 */
@Directive({ selector: '[appEnterNext]' })
export class EnterNext {
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  @HostListener('keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const el = e.target as HTMLElement;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON' || el.getAttribute('aria-expanded') === 'true') return;
    if (el.closest('.p-select-overlay, .p-autocomplete-overlay, .p-datepicker-panel')) return;
    const fields = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled]), [role=combobox]:not([aria-disabled=true]), button[data-enter-stop]',
    )).filter((f) => f.offsetParent !== null && f.tabIndex >= 0);
    const at = fields.findIndex((f) => f === el || f.contains(el));
    if (at < 0) return;
    e.preventDefault();
    const next = fields[at + 1];
    if (next) {
      next.focus();
      if (next instanceof HTMLInputElement) next.select();
    }
  }
}

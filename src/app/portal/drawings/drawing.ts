/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { colorOf, Design, seriesOf } from './design';
import { frontViewSvg, topViewSvg } from './layout-engine';

/**
 * The front (elevation) or top (plan) view of a door or window, with its sizes. The SVG comes from our own layout
 * engine, built only from numbers and known codes (parseDesign checks every saved design), never from typed text.
 */
@Component({
  selector: 'app-drawing',
  template: `<div class="drawing" role="img" [attr.aria-label]="(view() === 'front' ? 'Front view of ' : 'Top view of ') + design().label" [innerHTML]="svg()"></div>`,
  styles: `
    :host { display: block; }
    .drawing { width: 100%; }
    .drawing ::ng-deep svg { width: 100%; height: auto; max-height: var(--max-h, 460px); display: block; }
  `,
})
export class Drawing {
  private readonly sanitizer = inject(DomSanitizer);
  readonly design = input.required<Design>();
  readonly view = input<'front' | 'top'>('front');
  readonly labels = input(true);

  protected readonly svg = computed<SafeHtml>(() => {
    const d = this.design();
    if (!(d.width >= 100 && d.height >= 100)) return '';
    const opts = { frameHex: colorOf(d).hex, showLabels: this.labels() };
    const s = this.view() === 'front' ? frontViewSvg(d, seriesOf(d), opts) : topViewSvg(d, seriesOf(d), opts);
    return this.sanitizer.bypassSecurityTrustHtml(s);
  });
}

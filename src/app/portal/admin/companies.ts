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
import { TextareaModule } from 'primeng/textarea';
import { ApiService } from '../api.service';
import { apiProblem, AuthService } from '../auth.service';
import { BRAND_PALETTES, STANDARD_LOOK } from '../brand-palette';
import { CompanyService } from '../company.service';
import { EnterNext } from '../enter-next';
import { Brand, STATES } from '../models';
import { DOC_COLOR_SETS, docColors } from '../vouchers/print/print-doc';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  .map((name, i) => ({ value: i + 1, name }));

/**
 * Companies (brands) kept in Ledgiq: GST details, bank and UPI for invoices, colours, financial year and the switches
 * that keep things simple (stock, GST, round-off). A new company is ready to bill as soon as it is saved.
 */
@Component({
  selector: 'app-companies',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectModule, TextareaModule, EnterNext],
  template: `
    <div class="p-head">
      <div><h1>Companies</h1><p>Each company keeps its own books. Switch between them in the top bar.</p></div>
      @if (auth.user()?.role === 'OWNER') { <div class="head-actions"><p-button label="New company" icon="pi pi-plus" (onClick)="open()" /></div> }
    </div>
    <section class="cards">
      @for (b of company.companies(); track b.id) {
        <button type="button" class="p-card co" (click)="open(b)">
          <span class="co__swatch" [style.background]="swatch(b.colorPalette)"></span>
          @if (b.logoUpdatedAt) { <span class="badge logo-badge"><i class="pi pi-image" aria-hidden="true"></i> Logo</span> }
          <b>{{ b.name }}</b><small>{{ b.code }} · {{ stateName(b.stateCode) }}</small>
          <small>{{ b.gstNumber ? 'GSTIN ' + b.gstNumber : 'GST not registered' }}</small>
          @if (!b.active) { <span class="badge off">Off</span> }
        </button>
      }
    </section>

    <p-dialog [header]="form.id ? 'Company details' : 'New company'" [visible]="dialog()" (visibleChange)="dialog.set($event)" [modal]="true"
              [style]="{ width: '760px' }" [breakpoints]="{ '760px': 'calc(100vw - 24px)' }">
      <form appEnterNext class="form-grid" (ngSubmit)="save()">
        <div class="pf"><label for="c-name">Company name <span class="req">*</span></label><input pInputText id="c-name" name="name" [(ngModel)]="form.name" maxlength="150" /></div>
        <div class="pf"><label for="c-code">Short code <span class="req">*</span></label><input pInputText id="c-code" name="code" [(ngModel)]="form.code" maxlength="10" style="text-transform: uppercase" /></div>
        <div class="pf span-all"><label for="c-legal">Legal name on invoices</label><input pInputText id="c-legal" name="legal" [(ngModel)]="form.legalName" maxlength="200" /></div>
        <div class="pf"><label for="c-state">State <span class="req">*</span></label>
          <p-select inputId="c-state" name="state" [options]="states" optionLabel="name" optionValue="code" [(ngModel)]="form.stateCode" [filter]="true" appendTo="body" /></div>
        <div class="pf"><label for="c-gst">GSTIN</label><input pInputText id="c-gst" name="gst" [(ngModel)]="form.gstNumber" maxlength="15" style="text-transform: uppercase" /></div>
        <div class="pf"><label for="c-pan">PAN</label><input pInputText id="c-pan" name="pan" [(ngModel)]="form.pan" maxlength="10" style="text-transform: uppercase" /></div>
        <div class="pf"><label for="c-phone">Phone</label><input pInputText id="c-phone" name="phone" [(ngModel)]="form.contactNumber" maxlength="20" /></div>
        <div class="pf"><label for="c-email">Email</label><input pInputText id="c-email" name="email" [(ngModel)]="form.email" maxlength="150" /></div>
        <div class="pf"><label for="c-upi">UPI ID (on invoices)</label><input pInputText id="c-upi" name="upi" [(ngModel)]="form.upiId" maxlength="80" /></div>
        <div class="pf span-all"><label for="c-addr">Address</label><textarea pTextarea id="c-addr" name="addr" [(ngModel)]="form.address" rows="2" maxlength="500"></textarea></div>
        <div class="pf"><label for="c-bank">Bank</label><input pInputText id="c-bank" name="bank" [(ngModel)]="form.bankName" maxlength="100" /></div>
        <div class="pf"><label for="c-acc">Account number</label><input pInputText id="c-acc" name="acc" [(ngModel)]="form.bankAccountNumber" maxlength="30" /></div>
        <div class="pf"><label for="c-ifsc">IFSC</label><input pInputText id="c-ifsc" name="ifsc" [(ngModel)]="form.ifscCode" maxlength="11" style="text-transform: uppercase" /></div>
        <div class="pf"><label for="c-fy">Financial year starts in</label>
          <p-select inputId="c-fy" name="fy" [options]="months" optionLabel="name" optionValue="value" [(ngModel)]="form.fyStartMonth" appendTo="body" /></div>
        <div class="pf"><label for="c-from">Books begin on</label><input pInputText id="c-from" name="from" type="date" [(ngModel)]="form.booksFrom" /></div>
        @if (form.id) {
          <div class="pf span-all logo-box">
            <label for="c-logo">Logo <span class="opt">(printed on invoices and quotations)</span></label>
            <div class="logo-row">
              <div class="logo-prev">@if (logoPreview(); as src) { <img [src]="src" alt="Current logo" /> } @else { <span class="muted">No logo</span> }</div>
              <div class="logo-actions">
                <input #logoFile id="c-logo" type="file" accept="image/png,image/jpeg,image/webp" hidden (change)="pickLogo($event)" />
                <p-button label="Upload logo" icon="pi pi-upload" [outlined]="true" [loading]="logoBusy()" (onClick)="logoFile.click()" />
                @for (l of readyLogos; track l.file) {
                  <p-button [label]="'Use ' + l.name" icon="pi pi-image" [text]="true" [disabled]="logoBusy()" (onClick)="useReady(l.file)" />
                }
                @if (logoPreview()) { <p-button label="Remove" icon="pi pi-trash" severity="danger" [text]="true" [disabled]="logoBusy()" (onClick)="saveLogo(null)" /> }
                <small class="muted">PNG, JPEG or WebP. It is shrunk to fit before it is saved.</small>
              </div>
            </div>
          </div>
        }
        <div class="pf span-all doc-colors">
          <label for="c-dark">Document colours <span class="opt">(Table and Design printouts: bars, shading and the rule under the letterhead)</span></label>
          <div class="dc-row">
            <button type="button" class="dc-set plain" [class.on]="!form.docColorDark" (click)="setDocColors(null, null)" title="No colour (plain)">
              <span></span><span></span><small>No colour (plain)</small></button>
            @for (set of docSets; track set.name) {
              <button type="button" class="dc-set" [class.on]="set.dark === form.docColorDark && set.accent === form.docColorAccent" (click)="setDocColors(set.dark, set.accent)"
                      [title]="set.name"><span [style.background]="set.dark"></span><span [style.background]="set.accent"></span><small>{{ set.name }}</small></button>
            }
          </div>
          <div class="dc-row">
            <label class="dc-pick">Dark <input id="c-dark" type="color" name="dcd" [ngModel]="form.docColorDark || '#1d1d1d'"
                                               (ngModelChange)="setDocColors($event, form.docColorAccent || '#c9a13b')" /></label>
            <label class="dc-pick">Accent <input type="color" name="dca" [ngModel]="form.docColorAccent || '#c9a13b'"
                                                 (ngModelChange)="setDocColors(form.docColorDark || '#1d1d1d', $event)" /></label>
            @if (logoPreview()) { <p-button label="Match the logo" icon="pi pi-palette" [text]="true" (onClick)="matchLogo()" /> }
            @if (docC().plain) { <small class="muted">Plain: black on white, no coloured bars or shading.</small> }
          </div>
          <div class="dc-preview" [style.--doc-dark]="docC().dark" [style.--doc-accent]="docC().accent" [style.--doc-soft]="docC().soft"
               [style.--doc-label]="docC().label" [style.--doc-rule]="docC().rule">
            <div class="bar">QUOTATION</div>
            <div class="rowp"><span class="lab">TO</span> Customer name <span class="cell">Taxable value</span><span class="cell tot">TOTAL ₹ 95,580.00</span></div>
            <div class="rule"></div>
          </div>
        </div>
        <div class="pf"><label for="c-col">Colours</label>
          <p-select inputId="c-col" name="col" [options]="palettes" optionLabel="name" optionValue="code" [(ngModel)]="form.colorPalette" appendTo="body" /></div>
        <div class="span-all switches">
          <label class="check"><p-checkbox name="gstOn" [(ngModel)]="form.gstEnabled" [binary]="true" /> GST on invoices</label>
          <label class="check"><p-checkbox name="inv" [(ngModel)]="form.inventoryEnabled" [binary]="true" /> Keep stock</label>
          <label class="check"><p-checkbox name="ro" [(ngModel)]="form.roundOffEnabled" [binary]="true" /> Round invoices to the rupee</label>
          <label class="check"><p-checkbox name="neg" [(ngModel)]="form.negativeStockAllowed" [binary]="true" /> Allow selling below zero stock</label>
          <label class="check"><p-checkbox name="active" [(ngModel)]="form.active" [binary]="true" /> In use</label>
        </div>
        @if (error()) { <p-message class="span-all" severity="error">{{ error() }}</p-message> }
        <button type="submit" hidden></button>
      </form>
      <ng-template #footer><p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" /></ng-template>
    </p-dialog>
  `,
  styles: `
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
    .co { text-align: left; display: grid; gap: 4px; cursor: pointer; font: inherit; color: inherit; position: relative; }
    .co + .co { margin-top: 0 !important; }
    .co:hover { border-color: var(--accent-line); }
    .co small { color: var(--muted); }
    .co__swatch { height: 6px; border-radius: 6px; margin-bottom: 8px; }
    .co .badge { position: absolute; top: 18px; right: 18px; }
    .switches { display: flex; flex-wrap: wrap; gap: 10px 22px; }
    .co .logo-badge { top: auto; bottom: 18px; }
    .dc-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; }
    .dc-set { display: grid; grid-template-columns: 22px 22px; padding: 6px; border: 1px solid var(--line); border-radius: 8px; background: #fff;
      cursor: pointer; justify-items: center; }
    .dc-set span { width: 22px; height: 22px; }
    .dc-set span:first-child { border-radius: 5px 0 0 5px; }
    .dc-set span:nth-child(2) { border-radius: 0 5px 5px 0; }
    .dc-set small { grid-column: 1 / -1; font-size: .64rem; color: var(--muted); margin-top: 3px; white-space: nowrap; }
    .dc-set.on { border-color: var(--brass); box-shadow: 0 0 0 2px var(--accent-soft); }
    .dc-pick { display: inline-flex; gap: 6px; align-items: center; font-size: .82rem; color: var(--muted); }
    .dc-pick input { width: 42px; height: 30px; border: 1px solid var(--line); border-radius: 6px; padding: 2px; background: #fff; }
    .dc-preview { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: #fff; font: 12px Arial, sans-serif; max-width: 520px; }
    .dc-preview .bar { background: var(--doc-dark); color: var(--doc-accent); text-align: center; font-weight: 800; letter-spacing: .3em; padding: 6px; }
    .dc-preview .rowp { display: flex; gap: 10px; align-items: center; padding: 8px 10px; }
    .dc-preview .lab { color: var(--doc-label); font-weight: 700; font-size: 10px; letter-spacing: .12em; }
    .dc-preview .cell { margin-left: auto; background: var(--doc-soft); padding: 3px 8px; }
    .dc-preview .cell.tot { margin-left: 0; font-weight: 700; }
    .dc-preview .rule { height: 3px; background: var(--doc-rule); }
    .dc-preview .bar { border-bottom: 1px solid #ccc; }
    .dc-set.plain span { background: #fff; border: 1px solid #bbb; }
    .logo-row { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
    .logo-prev { width: 120px; height: 120px; border: 1px dashed var(--line); border-radius: 10px; display: grid; place-items: center; background: #fff; overflow: hidden; }
    .logo-prev img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .logo-actions { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; flex: 1; min-width: 220px; }
    .logo-actions small { flex-basis: 100%; }
  `,
})
export class CompaniesPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  protected readonly company = inject(CompanyService);
  private readonly toast = inject(MessageService);
  protected readonly states = STATES;
  protected readonly months = MONTHS;
  protected readonly palettes = [{ code: null, name: 'Standard violet' }, ...BRAND_PALETTES.map((p) => ({ code: p.code, name: p.name }))];
  protected readonly dialog = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected form: Partial<Brand> = {};
  protected readonly logoPreview = signal<string | null>(null);
  protected readonly docSets = DOC_COLOR_SETS;
  /** Bumped when the document colours change, so the preview follows. */
  private readonly docVer = signal(0);
  protected readonly docC = computed(() => {
    this.docVer();
    return docColors(this.form as Brand);
  });
  protected readonly logoBusy = signal(false);
  /** The brand logos that come with Ledgiq (public/brand/logos). */
  protected readonly readyLogos = [{ name: 'Amsidel logo', file: 'brand/logos/amsidel.png' }, { name: 'Golden Frame logo', file: 'brand/logos/golden-frame.png' }];

  protected open(b?: Brand): void {
    this.error.set('');
    this.form = b ? { ...b } : { code: '', name: '', stateCode: this.company.active()?.stateCode ?? '32', fyStartMonth: 4, active: true,
      gstEnabled: true, inventoryEnabled: true, roundOffEnabled: true, negativeStockAllowed: false, colorPalette: undefined };
    this.logoPreview.set(null);
    this.docVer.update((v) => v + 1);
    if (b?.logoUpdatedAt) this.api.brandLogo(b.id).subscribe((r) => this.logoPreview.set(r.dataUrl));
    this.dialog.set(true);
  }

  protected setDocColors(dark: string | null, accent: string | null): void {
    this.form.docColorDark = dark;
    this.form.docColorAccent = accent;
    this.docVer.update((v) => v + 1);
  }

  /** The logo's darkest colour and its strongest colour become the document colours. */
  protected matchLogo(): void {
    const src = this.logoPreview();
    if (!src) return;
    logoColors(src).then((c) => (c ? this.setDocColors(c.dark, c.accent) : this.error.set('No clear colours found in the logo: pick them by hand.')));
  }

  protected pickLogo(e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return this.error.set('Choose a PNG, JPEG or WebP image.');
    this.logoBusy.set(true);
    shrinkLogo(file).then((url) => this.saveLogo(url), () => { this.logoBusy.set(false); this.error.set('That image could not be read.'); });
  }

  protected useReady(path: string): void {
    this.logoBusy.set(true);
    fetch(path).then((r) => r.blob()).then(shrinkLogo).then((url) => this.saveLogo(url),
      () => { this.logoBusy.set(false); this.error.set('The logo could not be loaded.'); });
  }

  protected saveLogo(dataUrl: string | null): void {
    const id = this.form.id;
    if (!id) return;
    this.logoBusy.set(true);
    this.error.set('');
    this.api.saveBrandLogo(id, dataUrl).subscribe({
      next: (b) => {
        this.logoBusy.set(false);
        this.logoPreview.set(dataUrl);
        this.form.logoUpdatedAt = b.logoUpdatedAt;
        this.company.replace(b);
        this.toast.add({ severity: 'success', summary: dataUrl ? 'Logo saved' : 'Logo removed', detail: b.name });
      },
      error: (e) => { this.logoBusy.set(false); this.error.set(apiProblem(e).message); },
    });
  }

  protected stateName(code: string): string {
    return STATES.find((s) => s.code === code)?.name ?? code;
  }

  protected swatch(code?: string): string {
    const p = BRAND_PALETTES.find((x) => x.code === code) ?? STANDARD_LOOK;
    return `linear-gradient(90deg, ${p.colors.join(', ')})`;
  }

  protected save(): void {
    const f = this.form;
    if (!f.name?.trim() || !f.code?.trim() || !f.stateCode) return this.error.set('Enter the name, short code and state.');
    const body = { ...f, code: f.code.trim().toUpperCase(), gstNumber: f.gstNumber?.trim().toUpperCase() || '', pan: f.pan?.trim().toUpperCase() || '',
      ifscCode: f.ifscCode?.trim().toUpperCase() || '', booksFrom: f.booksFrom || undefined };
    this.saving.set(true);
    this.api.saveBrand(body, f.id).subscribe({
      next: (b) => {
        this.saving.set(false);
        this.dialog.set(false);
        this.company.replace(b);
        this.toast.add({ severity: 'success', summary: f.id ? 'Company saved' : 'Company added and set up', detail: b.name });
      },
      error: (e) => { this.saving.set(false); this.error.set(apiProblem(e).message); },
    });
  }
}

/** The image as a PNG data URL at most 480 px across (a JPEG when the PNG would be too large to keep). */
function shrinkLogo(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const g = canvas.getContext('2d');
      if (!g) return reject(new Error('no canvas'));
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL('image/png');
      if (out.length > 700_000) {
        g.globalCompositeOperation = 'destination-over';
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, canvas.width, canvas.height);
        out = canvas.toDataURL('image/jpeg', 0.88);
      }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}

/**
 * A logo's colours for printouts: dark = the average of its darkest pixels; accent = the most common strong colour
 * (by hue, leaving out near-white, near-black and greys). null when the logo has no such colour.
 */
function logoColors(src: string): Promise<{ dark: string; accent: string } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const g = canvas.getContext('2d');
      if (!g) return resolve(null);
      g.drawImage(img, 0, 0, size, size);
      const px = g.getImageData(0, 0, size, size).data;
      const darks: number[][] = [];
      const bins = new Map<number, { n: number; sum: number[] }>();
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i], gr = px[i + 1], b = px[i + 2], a = px[i + 3];
        if (a < 200) continue;
        const max = Math.max(r, gr, b), min = Math.min(r, gr, b);
        const lum = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
        if (lum < 70) darks.push([r, gr, b]);
        const sat = max ? (max - min) / max : 0;
        if (sat < 0.35 || lum < 50 || lum > 235) continue;
        let h: number;
        if (max === r) h = ((gr - b) / (max - min)) % 6;
        else if (max === gr) h = (b - r) / (max - min) + 2;
        else h = (r - gr) / (max - min) + 4;
        const bin = Math.floor(((h * 60 + 360) % 360) / 15);
        const e = bins.get(bin) ?? { n: 0, sum: [0, 0, 0] };
        e.n++;
        e.sum[0] += r;
        e.sum[1] += gr;
        e.sum[2] += b;
        bins.set(bin, e);
      }
      const top = [...bins.values()].sort((x, y) => y.n - x.n)[0];
      if (!top || top.n < 8) return resolve(null);
      const hx = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      const accent = hx(top.sum.map((v) => v / top.n));
      const dark = darks.length >= 8 ? hx([0, 1, 2].map((k) => darks.reduce((t, d) => t + d[k], 0) / darks.length)) : '#1d1d1d';
      resolve({ dark, accent });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

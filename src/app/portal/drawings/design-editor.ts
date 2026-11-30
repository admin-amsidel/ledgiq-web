/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, effect, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import {
  COLORS, Design, designFromPreset, evenSplit, GLASS, Grill, GRILL_LABELS, grillText, panelShutterText, Shutter, SHUTTER_LABELS, isMerged, MATERIALS, onTrack, OPENING_LABELS, OpeningType,
  Panel, PRESETS, PRODUCT_LABELS, ProductType, sqftOf, trackOf, typeText,
} from './design';
import { Costing, defaultCosting, rowAmount, totals } from './costing';
import { Drawing } from './drawing';

/** What the drawing window gives back: the drawing (null = take it off the line), its costing, and whether the line's
 * rate should follow the costing's unit price. */
export interface DesignResult { design: Design | null; costing: Costing | null; applyRate: boolean; }

/**
 * Draws a door or window for a quotation or invoice line: pick a ready-made layout, then its code, location, size,
 * profile, colour, glass, divisions and how each panel opens. The front and top views update as you type; the Design
 * print style shows them with the sizes.
 */
@Component({
  selector: 'app-design-editor',
  imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, SelectModule, Drawing],
  template: `
    <p-dialog header="Door / window drawing" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true"
              [style]="{ width: '1080px' }" [breakpoints]="{ '1100px': 'calc(100vw - 24px)' }" [draggable]="false"
              [maximizable]="true" (onMaximize)="maximized = $event.maximized" (onHide)="maximized = false">
      <p class="muted intro">Start from a layout, then set the size and openings. Sizes are in millimetres.</p>
      <div class="presets" role="list">
        @for (p of presets; track p.id) {
          <button type="button" class="preset" role="listitem" (click)="usePreset(p.id)" [title]="p.name">
            <app-drawing [design]="p.design" [labels]="false" style="--max-h: 64px" /><span>{{ p.name }}</span>
          </button>
        }
      </div>

      <div class="work">
        <div class="form">
          <div class="g3">
            <div class="pf"><label for="de-code">Code</label><input pInputText id="de-code" [(ngModel)]="w.label" (ngModelChange)="bump()" maxlength="20" /></div>
            <div class="pf span2"><label for="de-loc">Location</label><input pInputText id="de-loc" [(ngModel)]="w.location" (ngModelChange)="bump()" maxlength="60" placeholder="e.g. Living room" /></div>
            <div class="pf"><label for="de-type">Product</label>
              <p-select inputId="de-type" [options]="products" optionLabel="name" optionValue="code" [(ngModel)]="w.productType" (ngModelChange)="typeChanged()" appendTo="body" /></div>
            <div class="pf"><label for="de-w">Width (mm)</label>
              <p-inputnumber inputId="de-w" [(ngModel)]="w.width" (ngModelChange)="sizeChanged('w')" [min]="100" [max]="20000" [useGrouping]="false" /></div>
            <div class="pf"><label for="de-h">Height (mm)</label>
              <p-inputnumber inputId="de-h" [(ngModel)]="w.height" (ngModelChange)="sizeChanged('h')" [min]="100" [max]="20000" [useGrouping]="false" /></div>
            <div class="pf"><label for="de-mat">Material</label>
              <p-select inputId="de-mat" [options]="materials" optionLabel="name" optionValue="code" [(ngModel)]="w.material" (ngModelChange)="materialChanged()" appendTo="body" /></div>
            <div class="pf span2"><label for="de-ser">Profile system</label>
              <p-select inputId="de-ser" [options]="seriesOptions()" optionLabel="name" optionValue="code" [(ngModel)]="w.series" (ngModelChange)="bump()" appendTo="body" /></div>
            <div class="pf"><label for="de-col">Colour</label>
              <p-select inputId="de-col" [options]="colorOptions()" optionLabel="name" optionValue="code" [(ngModel)]="w.color" (ngModelChange)="bump()" appendTo="body" /></div>
            @if (w.productType !== 'FRAME') {
              <div class="pf span2"><label for="de-gl">Glass</label>
                <p-select inputId="de-gl" [options]="glass" optionLabel="name" optionValue="code" [(ngModel)]="w.glass" (ngModelChange)="bump()" appendTo="body" /></div>
              <div class="pf"><label for="de-cols">Panels across</label>
                <p-inputnumber inputId="de-cols" [ngModel]="w.columns.length" (ngModelChange)="setCount('cols', $event)" [min]="1" [max]="8" [showButtons]="true" /></div>
              <div class="pf span2"><label for="de-cw">Panel widths <span class="opt">(left to right)</span></label>
                <input pInputText id="de-cw" [ngModel]="w.columns.join(', ')" (change)="setParts('cols', $any($event.target).value)" /></div>
              <div class="pf"><label for="de-rows">Rows</label>
                <p-inputnumber inputId="de-rows" [ngModel]="w.rows.length" (ngModelChange)="setCount('rows', $event)" [min]="1" [max]="4" [showButtons]="true" /></div>
              <div class="pf span2"><label for="de-rh">Row heights <span class="opt">(top to bottom)</span></label>
                <input pInputText id="de-rh" [ngModel]="w.rows.join(', ')" (change)="setParts('rows', $any($event.target).value)" /></div>
              <div class="pf"><label for="de-tr">Sliding tracks</label>
                <p-select inputId="de-tr" [options]="trackOptions" optionLabel="name" optionValue="value" [(ngModel)]="w.tracks" (ngModelChange)="tracksChanged()" appendTo="body" /></div>
            }
          </div>
          @if (warning()) { <small class="warn">{{ warning() }}</small> }

          @if (w.productType !== 'FRAME') {
            <h4>Panels</h4>
            @if (w.columns.length > 4 || w.rows.length > 2) {
              <small class="muted hint2 scroll-hint"><i class="pi pi-arrows-h" aria-hidden="true"></i>
                {{ w.columns.length }} × {{ w.rows.length }} panels: scroll the box to reach them all@if (!maximized) {, or open the window full screen with <i class="pi pi-window-maximize" aria-hidden="true"></i> }.</small>
            }
            <div class="panels-wrap" tabindex="0" aria-label="Panels" [style.max-height]="maximized ? 'calc(100vh - 330px)' : '440px'">
            <div class="panels" [style.grid-template-columns]="'repeat(' + w.columns.length + ', minmax(184px, 1fr))'">
              @for (p of w.panels; track $index; let i = $index) {
                <div class="panel" [class.joined]="joined(i)">
                  <small class="pno">@if (!joined(i)) { <span class="num-badge">{{ panelNo(i) }}</span> }{{ cellName(i) }}</small>
                  @if (!joined(i)) {
                    <p-select [options]="openings" optionLabel="name" optionValue="code" [(ngModel)]="p.opening" (ngModelChange)="bump()" appendTo="body" styleClass="w-full" [ariaLabel]="cellName(i) + ' opening'" />
                    <p-select [options]="fills" optionLabel="name" optionValue="code" [(ngModel)]="p.fill" (ngModelChange)="bump()" appendTo="body" styleClass="w-full" [ariaLabel]="cellName(i) + ' fill'" />
                    <p-select [options]="grills" optionLabel="name" optionValue="code" [ngModel]="p.grill ?? null" (ngModelChange)="setGrill(p, $event)" appendTo="body" styleClass="w-full" [ariaLabel]="cellName(i) + ' grill'" />
                    <p-select [options]="shutters" optionLabel="name" optionValue="code" [ngModel]="p.shutter ?? null" (ngModelChange)="setShutter(p, $event)" appendTo="body" styleClass="w-full" [ariaLabel]="cellName(i) + ' shutter'" />
                    @if (slides(i)) {
                      <p-select [options]="trackChoices()" optionLabel="name" optionValue="value" [ngModel]="p.track ?? null" (ngModelChange)="setTrack(p, $event)"
                                appendTo="body" styleClass="w-full" [ariaLabel]="cellName(i) + ' track'" />
                      <small class="tr">Runs in track {{ trackNo(i) }} of {{ w.tracks }}</small>
                    }
                  } @else {
                    <span class="muted jn">Part of the panel above</span>
                  }
                  @if (row(i) > 0) {
                    <label class="check sm"><p-checkbox [binary]="true" [ngModel]="!!p.mergeUp" (ngModelChange)="setJoined(p, $event)" /> Joined with the panel above</label>
                  }
                </div>
              }
            </div>
            </div>
            @if (!w.tracks && hasSliding()) { <small class="muted hint2">Choose <b>Sliding tracks</b> above to put each sliding panel in a track of its own.</small> }
            @if (grillNote(); as g) { <small class="muted hint2">Grill · {{ g }}</small> }
            @if (shutterNote(); as s) { <small class="muted hint2">Shutter · {{ s }}</small> }
            <label class="check"><p-checkbox [(ngModel)]="w.mesh" (ngModelChange)="bump()" [binary]="true" /> Mosquito mesh</label>
          }

          <h4>Profile &amp; specification <span class="opt">(your own lines, printed after the ones from the drawing)</span></h4>
          <datalist id="de-spec-labels">@for (l of specLabels; track l) { <option [value]="l"></option> }</datalist>
          @for (s of w.specs ?? []; track $index; let i = $index) {
            <div class="spec">
              <input pInputText [(ngModel)]="s.label" maxlength="40" list="de-spec-labels" placeholder="Title, e.g. Handle" [attr.aria-label]="'Specification ' + (i + 1) + ' title'" />
              <input pInputText [(ngModel)]="s.value" maxlength="200" placeholder="Details, e.g. Black, SS 304" [attr.aria-label]="'Specification ' + (i + 1) + ' details'" />
              <p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" ariaLabel="Remove specification line" (onClick)="removeSpec(i)" />
            </div>
          }
          <p-button label="Add specification line" icon="pi pi-plus" [text]="true" size="small" (onClick)="addSpec()" [disabled]="(w.specs?.length ?? 0) >= 20" />
        </div>

        <div class="preview">
          <app-drawing [design]="view()" view="front" style="--max-h: 330px" />
          <app-drawing [design]="view()" view="top" [labels]="false" style="--max-h: 140px" />
          <p class="muted cap">{{ view().label }} · {{ type() }} · {{ view().width }} × {{ view().height }} mm · {{ area() }} sq ft · view from outside</p>
        </div>
      </div>

      @let cv = costView();
      <details class="costing" open>
        <summary>Costing breakdown <span class="muted">(internal: saved with the line; printed only if you tick the box below)</span></summary>
        <label class="check print-opt"><p-checkbox [(ngModel)]="cost.print" [binary]="true" />
          <span><b>Show this costing on the printed PDF</b> <span class="muted">(quotation / invoice; off by default)</span></span></label>
        <div class="cards">
          <div><small>Area</small><b>{{ areaM2() }} m² · {{ cv.areaSqft }} ft²</b></div>
          <div><small>Cost</small><b>₹{{ n(cv.cost) }}</b></div>
          <div><small>Unit price (cost + {{ cv.marginPct }}%)</small><b>₹{{ n(cv.unitPrice) }}</b></div>
          <div class="hi"><small>Per sq ft</small><b>₹{{ n(cv.perSqft) }}</b></div>
        </div>
        <div class="table-wrap">
          <table class="tbl ctbl">
            <thead><tr><th>Item</th><th class="num">Qty</th><th>Unit</th><th class="num">Rate (₹)</th><th class="num">Amount (₹)</th><th></th></tr></thead>
            <tbody>
              @for (r of cost.rows; track $index; let i = $index) {
                <tr>
                  <td><input pInputText [(ngModel)]="r.item" (ngModelChange)="costChanged()" maxlength="120" class="c-item" [attr.aria-label]="'Row ' + (i + 1) + ' item'" /></td>
                  <td class="num"><p-inputnumber [(ngModel)]="r.qty" (ngModelChange)="costChanged()" mode="decimal" [maxFractionDigits]="3" [min]="0" inputStyleClass="c-num" [ariaLabel]="'Row ' + (i + 1) + ' quantity'" /></td>
                  <td><input pInputText [(ngModel)]="r.unit" (ngModelChange)="costChanged()" maxlength="12" class="c-unit" [attr.aria-label]="'Row ' + (i + 1) + ' unit'" /></td>
                  <td class="num"><p-inputnumber [(ngModel)]="r.rate" (ngModelChange)="costChanged()" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" locale="en-IN" inputStyleClass="c-num" [ariaLabel]="'Row ' + (i + 1) + ' rate'" /></td>
                  <td class="num">{{ n(amount(r)) }}</td>
                  <td><p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="secondary" ariaLabel="Remove row" (onClick)="removeRow(i)" /></td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr><td colspan="4">Cost</td><td class="num">{{ n(cv.cost) }}</td><td></td></tr>
              <tr><td colspan="4" class="mg">Margin
                <p-inputnumber [(ngModel)]="cost.marginPct" (ngModelChange)="bump()" [min]="0" [max]="500" [maxFractionDigits]="2" suffix=" %" inputStyleClass="c-pct" ariaLabel="Margin percent" /></td>
                <td class="num">{{ n(cv.margin) }}</td><td></td></tr>
              <tr class="up"><td colspan="4">Unit price (one piece, rounded)</td><td class="num">₹{{ n(cv.unitPrice) }}</td><td></td></tr>
            </tfoot>
          </table>
        </div>
        <div class="c-actions">
          <p-button label="Add row" icon="pi pi-plus" [text]="true" (onClick)="addRow()" />
          @if (cost.edited) { <p-button label="Recalculate from the drawing" icon="pi pi-refresh" [text]="true" severity="secondary" (onClick)="recalc()" /> }
          @else { <small class="muted">Rows follow the drawing until you change one.</small> }
          <span class="grow"></span>
          <label class="check"><p-checkbox [(ngModel)]="applyRate" [binary]="true" /> Set the line's rate from this unit price</label>
        </div>
      </details>

      <ng-template #footer>
        @if (hadDesign()) { <p-button label="Remove drawing" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="remove()" /> }
        <span class="grow"></span>
        <p-button label="Cancel" [text]="true" severity="secondary" (onClick)="visible.set(false)" />
        <p-button label="Use this drawing" icon="pi pi-check" (onClick)="done()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .intro { margin: 0 0 10px; }
    .presets { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 14px; }
    .preset { flex: 0 0 112px; display: grid; gap: 4px; justify-items: center; padding: 6px; border: 1px solid var(--line); border-radius: 8px;
      background: #fff; cursor: pointer; font: 600 .7rem var(--body); color: var(--muted); text-align: center; }
    .preset:hover, .preset:focus-visible { border-color: var(--accent-line); color: var(--brass-dark); }
    .preset app-drawing { width: 100%; }
    .work { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 18px; align-items: start; }
    @media (max-width: 860px) { .work { grid-template-columns: 1fr; } }
    .g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 12px; }
    .g3 .span2 { grid-column: span 2; }
    @media (max-width: 560px) { .g3 { grid-template-columns: 1fr; } .g3 .span2 { grid-column: auto; } }
    :host ::ng-deep .g3 .p-inputnumber, :host ::ng-deep .g3 .p-select, :host ::ng-deep .g3 input { width: 100%; }
    :host ::ng-deep .w-full { width: 100%; }
    h4 { margin: 14px 0 6px; font-size: .78rem; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
    .panels-wrap { overflow: auto; border: 1px solid var(--line); border-radius: 10px; padding: 8px; background: #fbfaff; }
    .panels { display: grid; gap: 8px; width: max-content; min-width: 100%; }
    :host ::ng-deep .panel .p-select { width: 100%; min-width: 0; }
    .scroll-hint { margin-bottom: 6px; }
    .panel { display: grid; gap: 4px; padding: 6px; border: 1px dashed var(--line); border-radius: 8px; }
    .panel small { color: var(--muted); font-size: .7rem; }
    .panel .pno { display: flex; align-items: center; gap: 6px; }
    .num-badge { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid #5235d6;
      color: #5235d6; font-weight: 700; font-size: .68rem; background: #fff; }
    .panel.joined { background: var(--accent-softer); }
    .panel .jn { font-size: .78rem; padding: 6px 0; }
    .panel .tr { color: var(--brass-dark); font-weight: 600; }
    .check.sm { margin-top: 2px; font-size: .74rem; gap: 6px; }
    .hint2 { display: block; margin-top: 6px; font-size: .76rem; }
    .check { display: inline-flex; gap: 8px; align-items: center; margin-top: 10px; }
    .warn { display: block; margin-top: 8px; color: #8a4b00; }
    .preview { border: 1px solid var(--line); border-radius: 10px; padding: 10px; display: grid; gap: 8px; background: #fff; position: sticky; top: 0; }
    .cap { margin: 0; text-align: center; font-size: .78rem; }
    .costing { margin-top: 16px; border-top: 1px solid var(--line); padding-top: 10px; }
    .costing summary { cursor: pointer; font-weight: 700; color: var(--ink); margin-bottom: 10px; }
    .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 10px; }
    @media (max-width: 700px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .cards div { background: #eef3fb; border-radius: 10px; padding: 8px 12px; display: grid; }
    .cards small { color: var(--muted); font-size: .72rem; }
    .cards b { font-size: 1rem; }
    .cards .hi b { color: #1f4f8a; font-size: 1.15rem; }
    .ctbl td { padding: 4px 6px; vertical-align: middle; }
    .ctbl .c-item { width: 100%; min-width: 220px; }
    .ctbl .c-unit { width: 64px; }
    :host ::ng-deep .c-num { width: 110px; text-align: right; }
    :host ::ng-deep .c-pct { width: 84px; text-align: right; margin-left: 10px; }
    .ctbl tfoot td { font-weight: 700; }
    .ctbl .mg { display: flex; align-items: center; justify-content: flex-start; }
    .ctbl .up td { font-size: 1.05rem; color: var(--brass-dark); }
    .print-opt { display: flex; gap: 8px; align-items: center; margin: 0 0 10px; padding: 8px 10px; border-radius: 8px;
      background: var(--accent-softer); border: 1px solid var(--accent-line); width: fit-content; }
    .c-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
    .grow { flex: 1; }
    .spec { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.6fr) auto; gap: 6px; align-items: center; margin-bottom: 6px; }
    .spec input { width: 100%; }
    h4 .opt { text-transform: none; letter-spacing: 0; font-weight: 400; }
  `,
})
export class DesignEditor {
  readonly visible = model(false);
  /** The line's drawing when the dialog opens; null = a new one. */
  readonly design = input<Design | null>(null);
  /** The code a new drawing gets (W1, D2...). */
  readonly suggestedLabel = input('W1');
  /** The line's costing when the dialog opens; null = start from the drawing. */
  readonly costing = input<Costing | null>(null);
  /** The drawing to keep (or null to take it off the line), with its costing. */
  readonly saved = output<DesignResult>();

  protected readonly products = (Object.keys(PRODUCT_LABELS) as ProductType[]).map((code) => ({ code, name: PRODUCT_LABELS[code] }));
  protected readonly materials = MATERIALS;
  protected readonly glass = GLASS;
  protected readonly openings = (Object.keys(OPENING_LABELS) as OpeningType[]).map((code) => ({ code, name: OPENING_LABELS[code] }));
  protected readonly fills = [{ code: 'GLASS', name: 'Glass' }, { code: 'SOLID', name: 'Solid panel' }];
  protected readonly grills = [{ code: null, name: 'No grill' }, ...(Object.keys(GRILL_LABELS) as Grill[]).map((code) => ({ code, name: 'Grill: ' + GRILL_LABELS[code].toLowerCase() }))];
  protected readonly shutters = [{ code: null, name: 'No shutter' }, ...(Object.keys(SHUTTER_LABELS) as Shutter[]).map((code) => ({ code, name: 'Shutter: ' + SHUTTER_LABELS[code] }))];
  /** Titles offered while typing a specification line (any other title can be typed). */
  protected readonly specLabels = ['Hardware', 'Handle', 'Lock', 'Hinges', 'Rollers', 'Gasket', 'Glass thickness', 'Sealant', 'Finish', 'Warranty'];
  protected readonly trackOptions = [{ value: undefined, name: 'Automatic' }, { value: 2, name: '2 tracks' }, { value: 3, name: '3 tracks' }, { value: 4, name: '4 tracks' }];
  protected readonly presets = PRESETS.map((p) => ({ id: p.id, name: p.name, design: designFromPreset(p, '') }));

  /** The drawing being edited (bound with ngModel); bump() after each change so the preview redraws. */
  protected w: Design = designFromPreset(PRESETS[0], 'W1');
  private readonly ver = signal(0);
  protected readonly hadDesign = signal(false);
  /** The window fills the screen (its maximise button). */
  protected maximized = false;
  /** The costing being edited; its rows follow the drawing until one is changed by hand. */
  protected cost: Costing = { rows: [], marginPct: 25 };
  protected applyRate = true;
  protected readonly costView = computed(() => {
    this.ver();
    return totals(this.cost, this.w);
  });
  protected readonly areaM2 = computed(() => ((this.view().width * this.view().height) / 1e6).toFixed(2));
  protected readonly warning = signal('');

  protected readonly view = computed<Design>(() => {
    this.ver();
    return structuredClone(this.w);
  });
  protected readonly type = computed(() => typeText(this.view()));
  protected readonly grillNote = computed(() => grillText(this.view()));
  protected readonly shutterNote = computed(() => panelShutterText(this.view()));
  protected readonly hasSliding = computed(() => this.view().panels.some((p) => p.opening === 'SLIDING_L' || p.opening === 'SLIDING_R'));
  /** Automatic, or a track: 1 is the front (outside) channel, the last one the back (inside). */
  protected readonly trackChoices = computed(() => {
    const n = this.view().tracks ?? 0;
    return [{ value: null, name: 'Track: automatic' },
      ...Array.from({ length: n }, (_, k) => ({ value: k + 1, name: `Track ${k + 1}${k === 0 ? ' (outside)' : k === n - 1 ? ' (inside)' : ''}` }))];
  });
  protected readonly area = computed(() => sqftOf(this.view()).toFixed(2));
  protected readonly seriesOptions = computed(() => {
    this.ver();
    return MATERIALS.find((m) => m.code === this.w.material)?.series ?? [];
  });
  protected readonly colorOptions = computed(() => {
    this.ver();
    const codes = MATERIALS.find((m) => m.code === this.w.material)?.colors ?? [];
    return COLORS.filter((c) => codes.includes(c.code));
  });

  constructor() {
    // each time the dialog opens: start from the line's drawing, or a new sliding window
    effect(() => {
      if (!this.visible()) return;
      const d = this.design();
      const c = this.costing();
      untracked(() => {
        this.hadDesign.set(!!d);
        this.warning.set('');
        this.w = d ? structuredClone(d) : designFromPreset(PRESETS[0], this.suggestedLabel());
        this.cost = c ? structuredClone(c) : { rows: [], marginPct: defaultCosting(this.w).marginPct };
        this.applyRate = !c;
        this.bump();
      });
    });
  }

  protected bump(): void {
    // until a row is changed by hand, the costing is worked out again from the drawing
    if (!this.cost.edited) this.cost.rows = defaultCosting(this.w).rows;
    this.ver.update((v) => v + 1);
  }

  protected costChanged(): void {
    this.cost.edited = true;
    this.ver.update((v) => v + 1);
  }

  protected addRow(): void {
    this.cost.rows.push({ item: '', qty: 1, unit: 'nos', rate: 0 });
    this.costChanged();
  }

  protected removeRow(i: number): void {
    this.cost.rows.splice(i, 1);
    this.costChanged();
  }

  protected recalc(): void {
    this.cost.edited = false;
    this.bump();
  }

  protected amount(r: { qty: number; rate: number }): number {
    return rowAmount(r as never);
  }

  protected n(v: number | null | undefined): string {
    return (+(v ?? 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  protected row(i: number): number {
    return Math.floor(i / this.w.columns.length);
  }

  protected joined(i: number): boolean {
    return isMerged(this.w, this.row(i), i % this.w.columns.length);
  }

  /** A sliding panel, or a fixed one in a sliding row, once the frame has its tracks. */
  protected slides(i: number): boolean {
    return !!this.w.tracks && onTrack(this.w, this.row(i), i % this.w.columns.length);
  }

  protected trackNo(i: number): number {
    return trackOf(this.w, this.row(i), i % this.w.columns.length);
  }

  protected tracksChanged(): void {
    this.w.panels.forEach((p) => { if (p.track && (!this.w.tracks || p.track > this.w.tracks)) delete p.track; });
    this.bump();
  }

  protected setTrack(p: Panel, t: number | null): void {
    if (t) p.track = t; else delete p.track;
    this.bump();
  }

  protected setGrill(p: Panel, g: Grill | null): void {
    if (g) p.grill = g; else delete p.grill;
    this.bump();
  }

  protected setShutter(p: Panel, k: Shutter | null): void {
    if (k) p.shutter = k; else delete p.shutter;
    this.bump();
  }

  /** The panel's number on the drawing: the real panels counted left to right, top to bottom. */
  protected panelNo(i: number): number {
    let n = 0;
    for (let k = 0; k <= i; k++) if (!this.joined(k)) n++;
    return n;
  }

  protected addSpec(): void {
    (this.w.specs ??= []).push({ label: '', value: '' });
  }

  protected removeSpec(i: number): void {
    this.w.specs?.splice(i, 1);
  }

  protected setJoined(p: Panel, on: boolean): void {
    if (on) p.mergeUp = true; else delete p.mergeUp;
    this.bump();
  }

  protected cellName(i: number): string {
    const n = this.w.columns.length, r = Math.floor(i / n), c = i % n;
    return this.w.rows.length > 1 ? `Row ${r + 1}, panel ${c + 1}` : `Panel ${c + 1}`;
  }

  protected usePreset(id: string): void {
    const p = PRESETS.find((x) => x.id === id)!;
    const keep = { label: this.w.label, location: this.w.location, specs: this.w.specs };
    this.w = { ...designFromPreset(p, keep.label || this.suggestedLabel()), location: keep.location, ...(keep.specs ? { specs: keep.specs } : {}) };
    if (p.productType !== 'WINDOW' && /^W\d*$/.test(this.w.label)) this.w.label = this.w.label.replace('W', 'D');
    if (p.productType === 'WINDOW' && /^D\d*$/.test(this.w.label)) this.w.label = this.w.label.replace('D', 'W');
    this.warning.set('');
    this.bump();
  }

  protected typeChanged(): void {
    if (this.w.productType === 'FRAME') {
      this.w.columns = [this.w.width];
      this.w.rows = [this.w.height];
      this.w.panels = [];
      this.w.glass = 'NONE';
    } else if (!this.w.panels.length) {
      this.w.panels = this.cells(this.w.columns.length * this.w.rows.length, this.w.productType === 'DOOR' ? 'DOOR_L' : 'CASEMENT_L');
      if (this.w.glass === 'NONE') this.w.glass = 'CLR5';
    }
    this.bump();
  }

  protected materialChanged(): void {
    const m = MATERIALS.find((x) => x.code === this.w.material) ?? MATERIALS[0];
    if (!m.series.some((s) => s.code === this.w.series)) this.w.series = m.series[0].code;
    if (!m.colors.includes(this.w.color)) this.w.color = m.colors[0];
    this.bump();
  }

  /** A new overall size: the divisions are spread evenly over it again. */
  protected sizeChanged(which: 'w' | 'h'): void {
    const total = which === 'w' ? this.w.width : this.w.height;
    if (!total || total < 100) return;
    if (which === 'w') this.w.columns = evenSplit(total, this.w.columns.length);
    else this.w.rows = evenSplit(total, this.w.rows.length);
    this.warning.set('');
    this.bump();
  }

  protected setCount(which: 'cols' | 'rows', n: number | null): void {
    const count = Math.max(1, Math.min(which === 'cols' ? 8 : 4, Math.round(n ?? 1)));
    const oldCols = this.w.columns.length, oldRows = this.w.rows.length;
    const cols = which === 'cols' ? count : oldCols, rows = which === 'rows' ? count : oldRows;
    if (cols === oldCols && rows === oldRows) return;
    if (which === 'cols') this.w.columns = evenSplit(this.w.width, cols);
    else this.w.rows = evenSplit(this.w.height, rows);
    // keep the panels that are still there, add fixed glass for the new ones
    const panels: Panel[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        panels.push(r < oldRows && c < oldCols ? this.w.panels[r * oldCols + c] : { opening: 'FIXED', fill: 'GLASS' });
      }
    }
    this.w.panels = panels;
    this.bump();
  }

  /** Typed widths or heights, e.g. "600, 600, 600". The last one takes up any difference from the overall size. */
  protected setParts(which: 'cols' | 'rows', typed: string): void {
    const total = which === 'cols' ? this.w.width : this.w.height;
    const parts = String(typed).split(/[,+\s]+/).map((s) => Math.round(Number(s))).filter((v) => v > 0);
    const count = which === 'cols' ? this.w.columns.length : this.w.rows.length;
    if (parts.length !== count) {
      this.warning.set(`Enter ${count} ${which === 'cols' ? 'widths' : 'heights'}, one for each ${which === 'cols' ? 'panel' : 'row'}.`);
      this.bump();
      return;
    }
    const sum = parts.reduce((a, b) => a + b, 0);
    const last = parts[count - 1] + (total - sum);
    if (last <= 0) {
      this.warning.set(`They add up to ${sum} mm, more than the ${which === 'cols' ? 'width' : 'height'} (${total} mm).`);
      this.bump();
      return;
    }
    this.warning.set(sum !== total ? `They added up to ${sum} mm: the last one is now ${last} mm to make ${total} mm.` : '');
    parts[count - 1] = last;
    if (which === 'cols') this.w.columns = parts; else this.w.rows = parts;
    this.bump();
  }

  protected done(): void {
    const d = structuredClone(this.w);
    d.label = d.label?.trim() || this.suggestedLabel();
    d.location = d.location?.trim() ?? '';
    if (d.tracks == null) delete d.tracks;
    d.specs = (d.specs ?? []).map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label || s.value);
    if (!d.specs.length) delete d.specs;
    this.saved.emit({ design: d, costing: totals(structuredClone(this.cost), d), applyRate: this.applyRate });
    this.visible.set(false);
  }

  protected remove(): void {
    this.saved.emit({ design: null, costing: null, applyRate: false });
    this.visible.set(false);
  }

  private cells(n: number, opening: OpeningType): Panel[] {
    return Array.from({ length: n }, () => ({ opening, fill: 'GLASS' as const }));
  }
}

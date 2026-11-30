/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Door and window drawings on quotation and invoice lines: the shape of a design, the profile catalogue the drawings
// are measured from, the ready-made layouts, and the texts printed beside a drawing. Ported from Company-Product
// (window-quotes: models.ts, presets.ts, pricing-engine.ts, quote-math.ts and the catalogue in catalog.json).
// A line keeps its design as JSON (voucher_lines.design); parseDesign() reads it back safely.

export type ProductType = 'WINDOW' | 'DOOR' | 'FRAME';
export type OpeningType =
  | 'FIXED'
  | 'CASEMENT_L' | 'CASEMENT_R'
  | 'TILT_TURN_L' | 'TILT_TURN_R'
  | 'TOP_HUNG'
  | 'SLIDING_L' | 'SLIDING_R'
  | 'DOOR_L' | 'DOOR_R';
export type Fill = 'GLASS' | 'SOLID';

export type Grill = 'BARS' | 'HBARS' | 'GRID';
/**
 * A shutter over the panel: louvred (frame-colour slats; air and light pass), solid (closed; no air or light), or glass
 * louvres (horizontal glass blades across the whole panel; light passes, air when the blades are open).
 */
export type Shutter = 'LOUVRE' | 'SOLID' | 'GLASS_LOUVRE';

/**
 * One panel (cell) of the grid.
 * track: the sliding channel it runs in, 1 = front (outside) … tracks = back (inside); used when Design.tracks is set.
 * grill: safety bars inside the panel (vertical bars, horizontal bars, or a grid); none when unset.
 * shutter: a louvred (air and light pass) or solid (no air or light) shutter over the panel; none when unset.
 * mergeUp: joined with the panel above into one tall panel (a door through two rows); its own opening, fill and grill are
 * not used then: the panel above decides them.
 */
export interface Panel { opening: OpeningType; fill: Fill; track?: number; grill?: Grill; shutter?: Shutter; mergeUp?: boolean; }

/** A line typed in by hand for the printed "Profile & specification", e.g. Handle : Black, SS 304. */
export interface SpecLine { label: string; value: string; }

/** One door, window or frame, in millimetres. */
export interface Design {
  /** Its code on the drawing, e.g. W1, D2. */
  label: string;
  /** Where it goes, e.g. Living room. */
  location?: string;
  productType: ProductType;
  material: string;
  series: string;
  color: string;
  glass: string;
  width: number;
  height: number;
  /** Widths, left → right. */
  columns: number[];
  /** Heights, top → bottom. */
  rows: number[];
  /** Row-major: row * columns.length + col. */
  panels: Panel[];
  mesh: boolean;
  /** Sliding channels in the frame (2, 3 or 4); unset = sliding sashes alternate on two. */
  tracks?: number;
  /** Extra lines typed in for the printed "Profile & specification", after the ones worked out from the drawing. */
  specs?: SpecLine[];
}

export interface ProfileSeries { code: string; name: string; kind: string; frameDepth: number; frameFace: number; sashFace: number; mullionFace: number; }
export interface MaterialDef { code: string; name: string; colors: string[]; series: ProfileSeries[]; }
export interface ColorDef { code: string; name: string; hex: string; }
export interface GlassDef { code: string; name: string; }

export const OPENING_LABELS: Record<OpeningType, string> = {
  FIXED: 'Fixed',
  CASEMENT_L: 'Casement – hinge left', CASEMENT_R: 'Casement – hinge right',
  TILT_TURN_L: 'Tilt & Turn – hinge left', TILT_TURN_R: 'Tilt & Turn – hinge right',
  TOP_HUNG: 'Top hung',
  SLIDING_L: 'Sliding ← left', SLIDING_R: 'Sliding → right',
  DOOR_L: 'Door leaf – hinge left', DOOR_R: 'Door leaf – hinge right',
};
export const PRODUCT_LABELS: Record<ProductType, string> = { WINDOW: 'Window', DOOR: 'Door', FRAME: 'Frame only' };

export const GRILL_LABELS: Record<Grill, string> = { BARS: 'Vertical bars', HBARS: 'Horizontal bars', GRID: 'Grid' };
export const SHUTTER_LABELS: Record<Shutter, string> = {
  LOUVRE: 'Louvred – air & light pass', SOLID: 'Solid – no air / light',
  GLASS_LOUVRE: 'Glass louvres – light pass, air when open',
};

export const isOpening = (o: OpeningType) => o !== 'FIXED';
export const isSliding = (o: OpeningType) => o === 'SLIDING_L' || o === 'SLIDING_R';
export const isHinged = (o: OpeningType) => /CASEMENT|TILT_TURN|DOOR/.test(o);
export const hingeLeft = (o: OpeningType) => o.endsWith('_L');

// ------------------------------------------------------------------ the profile catalogue (Company-Product catalog.json)

const S = (code: string, name: string, kind: string, frameDepth: number, frameFace: number, sashFace: number, mullionFace: number): ProfileSeries =>
  ({ code, name, kind, frameDepth, frameFace, sashFace, mullionFace });

export const MATERIALS: MaterialDef[] = [
  { code: 'UPVC', name: 'uPVC', colors: ['WHITE', 'GOLDEN_OAK', 'ANTHRACITE', 'WALNUT'], series: [
    S('UPVC-C60', 'uPVC Casement 60', 'CASEMENT', 60, 58, 76, 82), S('UPVC-S88', 'uPVC Sliding 2-Track 88', 'SLIDING', 88, 50, 70, 70),
    S('UPVC-D70', 'uPVC Door 70', 'DOOR', 70, 64, 110, 90)] },
  { code: 'ALUMINIUM', name: 'Aluminium', colors: ['SILVER', 'ANTHRACITE', 'BLACK', 'CHAMPAGNE', 'WOOD_FINISH'], series: [
    S('ALU-C50', 'Aluminium Casement 50', 'CASEMENT', 50, 45, 60, 70), S('ALU-S92', 'Aluminium Sliding 2-Track 92', 'SLIDING', 92, 40, 55, 60),
    S('ALU-D65', 'Aluminium Door 65', 'DOOR', 65, 55, 95, 80)] },
  { code: 'WPC', name: 'WPC (Wood Plastic Composite)', colors: ['WPC_NATURAL', 'WALNUT', 'TEAK_LAMINATE', 'WHITE'], series: [
    S('WPC-F100', 'WPC Door Frame 100x60', 'DOOR', 100, 60, 30, 60), S('WPC-W70', 'WPC Window Frame 70', 'CASEMENT', 70, 55, 60, 60)] },
  { code: 'WOOD', name: 'Wood (Teak / Sal)', colors: ['TEAK_NATURAL', 'WALNUT', 'MAHOGANY'], series: [
    S('WOOD-T125', 'Teak Frame 125x62', 'DOOR', 125, 62, 100, 75), S('WOOD-S100', 'Sal Window Frame 100x62', 'CASEMENT', 100, 62, 62, 75)] },
  { code: 'STEEL', name: 'Steel', colors: ['GREY_PRIMER', 'BLACK', 'ANTHRACITE', 'WOOD_FINISH'], series: [
    S('STL-Z16', 'Steel Z-Section 1.6mm', 'CASEMENT', 40, 35, 35, 40), S('STL-D100', 'Steel Door Frame 100 (Pressed)', 'DOOR', 100, 50, 45, 50)] },
];

export const COLORS: ColorDef[] = [
  { code: 'WHITE', name: 'White', hex: '#f4f4f2' }, { code: 'GOLDEN_OAK', name: 'Golden Oak (laminate)', hex: '#b5803f' },
  { code: 'ANTHRACITE', name: 'Anthracite Grey', hex: '#3c4044' }, { code: 'WALNUT', name: 'Walnut', hex: '#5d4030' },
  { code: 'SILVER', name: 'Silver Anodised', hex: '#c3c7cb' }, { code: 'BLACK', name: 'Black Powder Coat', hex: '#1f2124' },
  { code: 'CHAMPAGNE', name: 'Champagne Anodised', hex: '#cbb994' }, { code: 'WOOD_FINISH', name: 'Wood Finish Coat', hex: '#8a5a36' },
  { code: 'WPC_NATURAL', name: 'WPC Natural', hex: '#d8c7a8' }, { code: 'TEAK_LAMINATE', name: 'Teak Laminate', hex: '#9c6a3c' },
  { code: 'TEAK_NATURAL', name: 'Teak Natural Polish', hex: '#a0703f' }, { code: 'MAHOGANY', name: 'Mahogany Polish', hex: '#6b2f22' },
  { code: 'GREY_PRIMER', name: 'Grey Primer', hex: '#8d9195' },
];

export const GLASS: GlassDef[] = [
  { code: 'NONE', name: 'No glass' }, { code: 'CLR5', name: '5mm Clear Float' }, { code: 'FRS5', name: '5mm Frosted' },
  { code: 'TGH6', name: '6mm Toughened' }, { code: 'LAM638', name: '6.38mm Laminated' }, { code: 'DGU20', name: 'DGU 5+10+5 (Double Glazed)' },
];

export function materialOf(d: Design): MaterialDef {
  return MATERIALS.find((m) => m.code === d.material) ?? MATERIALS[0];
}

export function seriesOf(d: Design): ProfileSeries {
  const m = materialOf(d);
  return m.series.find((s) => s.code === d.series) ?? m.series[0];
}

export function colorOf(d: Design): ColorDef {
  return COLORS.find((c) => c.code === d.color) ?? COLORS[0];
}

/** The printed specification of a design. */
export function specOf(d: Design) {
  const m = materialOf(d), s = seriesOf(d);
  return {
    product: PRODUCT_LABELS[d.productType],
    material: m.name,
    series: `${s.name}, ${s.frameDepth} mm deep`,
    seriesName: s.name,
    color: colorOf(d).name,
    glass: d.productType === 'FRAME' ? '—' : GLASS.find((g) => g.code === d.glass)?.name ?? d.glass,
    type: typeText(d),
    openings: d.productType === 'FRAME' ? null : openingsText(d),
    channels: channelText(d),
    shutters: shutterText(d),
    extras: d.mesh ? 'Mosquito mesh' : null,
    grill: grillText(d),
    shutter: panelShutterText(d),
  };
}

// ------------------------------------------------------------------ ready-made layouts (Company-Product presets.ts)

const P = (opening: OpeningType, fill: Fill = 'GLASS'): Panel => ({ opening, fill });
/** A panel joined with the one above it. */
const M = (): Panel => ({ opening: 'FIXED', fill: 'GLASS', mergeUp: true });

export interface Preset {
  id: string; name: string; productType: ProductType; material: string; series: string; color: string;
  width: number; height: number; columns: number[]; rows: number[]; panels: Panel[];
}

export const PRESETS: Preset[] = [
  { id: 'slider2', name: '2-Track Sliding Window', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-S88', color: 'WHITE',
    width: 1800, height: 1200, columns: [900, 900], rows: [1200], panels: [P('SLIDING_R'), P('SLIDING_L')] },
  { id: 'slider3', name: '3-Panel Sliding Window', productType: 'WINDOW', material: 'ALUMINIUM', series: 'ALU-S92', color: 'SILVER',
    width: 2400, height: 1350, columns: [800, 800, 800], rows: [1350], panels: [P('SLIDING_R'), P('FIXED'), P('SLIDING_L')] },
  { id: 'cas3', name: 'Casement – Fixed – Casement', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60', color: 'WHITE',
    width: 1800, height: 1500, columns: [600, 600, 600], rows: [1500], panels: [P('CASEMENT_L'), P('FIXED'), P('CASEMENT_R')] },
  { id: 'cas-vent', name: 'Casement Pair + Top Vent', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60', color: 'WHITE',
    width: 1500, height: 1800, columns: [750, 750], rows: [450, 1350], panels: [P('TOP_HUNG'), P('FIXED'), P('CASEMENT_L'), P('CASEMENT_R')] },
  { id: 'tt1', name: 'Tilt & Turn Single', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60', color: 'WHITE',
    width: 800, height: 1400, columns: [800], rows: [1400], panels: [P('TILT_TURN_L')] },
  { id: 'vent', name: 'Bathroom Ventilator', productType: 'WINDOW', material: 'ALUMINIUM', series: 'ALU-C50', color: 'SILVER',
    width: 600, height: 450, columns: [600], rows: [450], panels: [P('TOP_HUNG')] },
  { id: 'door1', name: 'Single Door – Solid', productType: 'DOOR', material: 'WPC', series: 'WPC-F100', color: 'WPC_NATURAL',
    width: 900, height: 2100, columns: [900], rows: [2100], panels: [P('DOOR_L', 'SOLID')] },
  { id: 'door-fan', name: 'Single Door + Glass Fanlight', productType: 'DOOR', material: 'WOOD', series: 'WOOD-T125', color: 'TEAK_NATURAL',
    width: 1000, height: 2400, columns: [1000], rows: [300, 2100], panels: [P('FIXED'), P('DOOR_R', 'SOLID')] },
  { id: 'french', name: 'French Door (Double)', productType: 'DOOR', material: 'UPVC', series: 'UPVC-D70', color: 'WHITE',
    width: 1600, height: 2200, columns: [800, 800], rows: [2200], panels: [P('DOOR_L'), P('DOOR_R')] },
  { id: 'slide-door', name: 'Sliding Patio Door', productType: 'DOOR', material: 'ALUMINIUM', series: 'ALU-S92', color: 'ANTHRACITE',
    width: 2400, height: 2200, columns: [1200, 1200], rows: [2200], panels: [P('SLIDING_R'), P('SLIDING_L')] },
  { id: 'steel-door', name: 'Steel Safety Door', productType: 'DOOR', material: 'STEEL', series: 'STL-D100', color: 'GREY_PRIMER',
    width: 1000, height: 2100, columns: [1000], rows: [2100], panels: [P('DOOR_L', 'SOLID')] },
  { id: 'door-cum-window', name: 'Door cum Window (4 sections)', productType: 'DOOR', material: 'UPVC', series: 'UPVC-D70', color: 'WHITE',
    width: 3000, height: 2100, columns: [600, 900, 900, 600], rows: [900, 1200],
    panels: [P('CASEMENT_L'), P('DOOR_L'), P('DOOR_R'), P('CASEMENT_R'),
      P('FIXED'), M(), M(), P('FIXED')] },
  { id: 'frame', name: 'Door Frame Only (Chowkhat)', productType: 'FRAME', material: 'WPC', series: 'WPC-F100', color: 'WPC_NATURAL',
    width: 1000, height: 2100, columns: [1000], rows: [2100], panels: [] },
];

export function designFromPreset(p: Preset, label: string): Design {
  return {
    label, location: '', productType: p.productType, material: p.material, series: p.series, color: p.color,
    glass: p.productType === 'FRAME' ? 'NONE' : 'CLR5', width: p.width, height: p.height,
    columns: [...p.columns], rows: [...p.rows], panels: p.panels.map((x) => ({ ...x })), mesh: false,
  };
}

/** Split evenly; the last division absorbs rounding. */
export function evenSplit(total: number, n: number): number[] {
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each));
}

// ------------------------------------------------------------------ geometry (Company-Product pricing-engine.ts)

/** The panel as stored at a cell, even when it is joined with the one above. */
export function rawPanel(d: Design, row: number, col: number): Panel {
  return d.panels?.[row * d.columns.length + col] ?? { opening: 'FIXED', fill: 'GLASS' };
}

/** The cell is part of the panel above it. */
export function isMerged(d: Design, row: number, col: number): boolean {
  return row > 0 && !!rawPanel(d, row, col).mergeUp;
}

/** The last row a panel reaches down to (itself, or the rows joined below it). */
export function blockEnd(d: Design, row: number, col: number): number {
  let e = row;
  while (e + 1 < d.rows.length && isMerged(d, e + 1, col)) e++;
  return e;
}

/** The panel that covers a cell: its own, or for a joined cell the one it is joined to. */
export function panelAt(d: Design, row: number, col: number): Panel {
  let r = row;
  while (isMerged(d, r, col)) r--;
  return rawPanel(d, r, col);
}

/** The real panels, without the cells joined to the one above (for counts and texts). */
export function ownPanels(d: Design): Panel[] {
  const n = d.columns.length;
  return (d.panels ?? []).filter((_, i) => !isMerged(d, Math.floor(i / n), i % n));
}

/** A row with at least one sliding sash. */
export function rowSlides(d: Design, row: number): boolean {
  return d.columns.some((_, c) => isSliding(panelAt(d, row, c).opening));
}

/** The panel runs in a sliding channel: a sliding sash, or (with the channels set) a fixed sash in a sliding row. */
export function onTrack(d: Design, row: number, col: number): boolean {
  const p = panelAt(d, row, col);
  if (isSliding(p.opening)) return true;
  return !!d.tracks && d.tracks > 1 && p.opening === 'FIXED' && d.productType !== 'FRAME' && rowSlides(d, row);
}

/** The panel's channel, 1 = front (outside) … tracks = back (inside); without its own, the panels alternate. */
export function trackOf(d: Design, row: number, col: number): number {
  const n = Math.max(2, d.tracks ?? 2);
  const own = panelAt(d, row, col).track;
  if (own && own >= 1) return Math.min(own, n);
  let idx = 0;
  for (let c = 0; c < col; c++) if (onTrack(d, row, c)) idx++;
  return (idx % n) + 1;
}

/** The parts made to add up to the total: the last one takes up the difference (or all are made equal). */
export function normalise(parts: number[] | undefined, total: number, what: string, warnings: string[]): number[] {
  if (!parts || parts.length === 0) return [total];
  const out = [...parts];
  const sum = out.reduce((a, b) => a + b, 0);
  if (sum !== total) {
    const last = out[out.length - 1] + (total - sum);
    if (last <= 0) {
      warnings.push(`Invalid ${what}, divided equally`);
      const n = out.length, each = Math.floor(total / n);
      out.fill(each);
      out[n - 1] = total - each * (n - 1);
    } else {
      warnings.push(`Adjusted last of ${what} by ${total - sum}mm to match overall size`);
      out[out.length - 1] = last;
    }
  }
  return out;
}

// ------------------------------------------------------------------ texts (Company-Product quote-math.ts)

/** Square millimetres in a square foot. */
export const MM2_PER_SQFT = 92903.04;
export const sqftOf = (d: Design) => (d.width * d.height) / MM2_PER_SQFT;

/** "Casement – 3 Panels", "Sliding – 3 Panels / 3 Track" */
export function typeText(d: Design): string {
  if (d.productType === 'FRAME') return 'Frame only';
  const own = ownPanels(d);
  const kinds = new Set(own.map((p) => OPENING_LABELS[p.opening].split(' –')[0].split(' ←')[0].split(' →')[0]));
  const n = own.length;
  const tracks = d.tracks ? ` / ${d.tracks} Track` : '';
  return `${[...kinds].join(' + ')}${n > 1 ? ` – ${n} Panels` : ''}${tracks}`;
}

/** "600 + 600 + 600 = 1800 mm" for more than one column; else null. */
export function shutterText(d: Design): string | null {
  return d.productType !== 'FRAME' && d.columns.length > 1 ? `${d.columns.join(' + ')} = ${d.width} mm` : null;
}

/** Sliding channels, left to right. */
export function channelText(d: Design): string | null {
  if (!d.tracks) return null;
  const list: number[] = [];
  d.rows.forEach((_, r) => d.columns.forEach((_, c) => { if (onTrack(d, r, c)) list.push(trackOf(d, r, c)); }));
  return `${d.tracks}-track frame` + (list.length ? ` · channels ${list.join(', ')} (left to right, 1 = front)` : '');
}

/** "2 × Casement – hinge left, 1 × Fixed (solid)" */
export function openingsText(d: Design): string {
  const count = new Map<string, number>();
  ownPanels(d).forEach((p) => {
    const k = OPENING_LABELS[p.opening] + (p.fill === 'SOLID' ? ' (solid)' : '');
    count.set(k, (count.get(k) ?? 0) + 1);
  });
  return [...count].map(([k, n]) => `${n} × ${k}`).join(', ');
}

/** "Vertical bars: panels 1, 4 · Grid: panel 2", numbering the real panels left to right, top to bottom; null = none. */
export function grillText(d: Design): string | null {
  if (d.productType === 'FRAME') return null;
  const by = new Map<Grill, number[]>();
  ownPanels(d).forEach((p, i) => { if (p.grill) by.set(p.grill, [...(by.get(p.grill) ?? []), i + 1]); });
  if (!by.size) return null;
  return [...by].map(([g, list]) => `${GRILL_LABELS[g]}: panel${list.length > 1 ? 's' : ''} ${list.join(', ')}`).join(' · ');
}

/** "Louvred – air & light pass: panels 1, 3 · Solid – no air / light: panel 2", numbered like grillText(); null = none. */
export function panelShutterText(d: Design): string | null {
  if (d.productType === 'FRAME') return null;
  const by = new Map<Shutter, number[]>();
  ownPanels(d).forEach((p, i) => { if (p.shutter) by.set(p.shutter, [...(by.get(p.shutter) ?? []), i + 1]); });
  if (!by.size) return null;
  return [...by].map(([k, list]) => `${SHUTTER_LABELS[k]}: panel${list.length > 1 ? 's' : ''} ${list.join(', ')}`).join(' · ');
}

// ------------------------------------------------------------------ reading a saved design

const OPENINGS = Object.keys(OPENING_LABELS) as OpeningType[];
const mm = (v: unknown, min = 50, max = 20000) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * A design from a line's JSON, every field checked and coerced (the drawing's SVG is built from these values, so
 * nothing but numbers and known codes may reach it). null when there is no usable design.
 */
export function parseDesign(json: string | null | undefined): Design | null {
  if (!json) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const productType: ProductType = raw['productType'] === 'DOOR' || raw['productType'] === 'FRAME' ? raw['productType'] : 'WINDOW';
  const width = mm(raw['width'], 100), height = mm(raw['height'], 100);
  const list = (v: unknown, total: number) => {
    const a = Array.isArray(v) ? v.slice(0, 12).map((x) => mm(x, 1)) : [];
    return a.length ? a : [total];
  };
  const columns = list(raw['columns'], width), rows = list(raw['rows'], height);
  const rawPanels = Array.isArray(raw['panels']) ? raw['panels'] : [];
  const panels: Panel[] = productType === 'FRAME' ? [] : Array.from({ length: columns.length * rows.length }, (_, i) => {
    const p = (rawPanels[i] ?? {}) as Record<string, unknown>;
    const opening = OPENINGS.includes(p['opening'] as OpeningType) ? (p['opening'] as OpeningType) : 'FIXED';
    const track = Number(p['track']);
    const grill = p['grill'] === 'BARS' || p['grill'] === 'HBARS' || p['grill'] === 'GRID' ? p['grill'] : null;
    const shutter = p['shutter'] === 'LOUVRE' || p['shutter'] === 'SOLID' || p['shutter'] === 'GLASS_LOUVRE' ? p['shutter'] : null;
    const mergeUp = i >= columns.length && p['mergeUp'] === true;
    return { opening, fill: p['fill'] === 'SOLID' ? 'SOLID' : 'GLASS', ...(track >= 1 && track <= 4 ? { track: Math.round(track) } : {}),
      ...(grill ? { grill } : {}), ...(shutter ? { shutter } : {}), ...(mergeUp ? { mergeUp: true } : {}) } as Panel;
  });
  const material = MATERIALS.find((m) => m.code === raw['material']) ?? MATERIALS[0];
  const series = material.series.find((s) => s.code === raw['series']) ?? material.series[0];
  const tracks = Number(raw['tracks']);
  const specs = (Array.isArray(raw['specs']) ? raw['specs'] : []).slice(0, 20)
    .map((x) => ({ label: text((x as Record<string, unknown>)?.['label'], 40).trim(), value: text((x as Record<string, unknown>)?.['value'], 200).trim() }))
    .filter((x) => x.label || x.value);
  return {
    label: text(raw['label'], 20) || (productType === 'WINDOW' ? 'W1' : 'D1'),
    location: text(raw['location'], 60),
    productType, material: material.code, series: series.code,
    color: COLORS.find((c) => c.code === raw['color'])?.code ?? material.colors[0],
    glass: GLASS.find((g) => g.code === raw['glass'])?.code ?? 'CLR5',
    width, height, columns, rows, panels, mesh: raw['mesh'] === true,
    ...(tracks >= 2 && tracks <= 4 ? { tracks: Math.round(tracks) } : {}),
    ...(specs.length ? { specs } : {}),
  };
}

/** "1800 × 1200 mm" */
export const sizeText = (d: Design) => `${d.width} × ${d.height} mm`;

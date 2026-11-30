/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// The internal costing of a drawn door or window: rows of item, quantity, unit and rate, a margin, and from them the
// cost, the unit price and the price per sq ft. Starting rows come from the drawing with the rates of Company-Product's
// window catalogue (window-quotes/pricing-engine.ts, catalog.json); every row can then be changed, added or removed.
// Kept on the quotation line as JSON (voucher_lines.costing) and never printed.
import { blockEnd, Design, isMerged, isOpening, MM2_PER_SQFT, normalise, OpeningType, onTrack, panelAt, rowSlides, seriesOf, materialOf } from './design';

export interface CostRow { item: string; qty: number; unit: string; rate: number; }

export interface Costing {
  rows: CostRow[];
  marginPct: number;
  /** Worked out from the rows and margin when saved, so the data holds them too. */
  cost?: number; margin?: number; unitPrice?: number; areaSqft?: number; perSqft?: number;
  /** The rows were changed by hand (so a new drawing does not replace them). */
  edited?: boolean;
  /** Show this costing on the printed quotation / invoice (off unless ticked). */
  print?: boolean;
}

// ------------------------------------------------------------------ rates (Company-Product catalog.json)

const SETTINGS = { wastagePct: 8, marginPct: 25, meshRatePerSqm: 350, installationRatePerSqm: 250, grillRatePerSqm: 1500, louvreRatePerSqm: 2600, shutterRatePerSqm: 2200, glassLouvreRatePerSqm: 3200 };
/** Per series: frame, sash and mullion rate per running metre. */
const SERIES_RATES: Record<string, [number, number, number]> = {
  'UPVC-C60': [450, 520, 480], 'UPVC-S88': [520, 480, 450], 'UPVC-D70': [560, 780, 560],
  'ALU-C50': [680, 720, 700], 'ALU-S92': [640, 600, 620], 'ALU-D65': [820, 950, 820],
  'WPC-F100': [380, 0, 380], 'WPC-W70': [340, 360, 340],
  'WOOD-T125': [1400, 1100, 1200], 'WOOD-S100': [900, 850, 900],
  'STL-Z16': [520, 480, 500], 'STL-D100': [750, 650, 700],
};
/** Per material: labour per sqm, solid panel per sqm, steel reinforcement per metre. */
const MATERIAL_RATES: Record<string, [number, number, number]> = {
  UPVC: [600, 1800, 90], ALUMINIUM: [700, 2200, 0], WPC: [450, 2200, 0], WOOD: [900, 4500, 0], STEEL: [650, 3000, 0],
};
const COLOR_SURCHARGE: Record<string, number> = {
  GOLDEN_OAK: 15, ANTHRACITE: 18, WALNUT: 15, BLACK: 10, CHAMPAGNE: 12, WOOD_FINISH: 20, TEAK_LAMINATE: 12, MAHOGANY: 8,
};
const GLASS_RATES: Record<string, [string, number]> = {
  CLR5: ['5mm Clear Float', 450], FRS5: ['5mm Frosted', 650], TGH6: ['6mm Toughened', 950], LAM638: ['6.38mm Laminated', 1800],
  DGU20: ['DGU 5+10+5 (Double Glazed)', 2400],
};
const HARDWARE: Record<OpeningType, [string, number]> = {
  FIXED: ['Glazing beads & packers', 80], CASEMENT_L: ['Casement set (hinges + handle + espag)', 1450],
  CASEMENT_R: ['Casement set (hinges + handle + espag)', 1450], TILT_TURN_L: ['Tilt & Turn hardware set', 3800],
  TILT_TURN_R: ['Tilt & Turn hardware set', 3800], TOP_HUNG: ['Friction stays + handle', 1100],
  SLIDING_L: ['Rollers + crescent lock + guides', 950], SLIDING_R: ['Rollers + crescent lock + guides', 950],
  DOOR_L: ['Door set (3 hinges, lock body, cylinder, handle)', 4200], DOOR_R: ['Door set (3 hinges, lock body, cylinder, handle)', 4200],
};

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const SASH_OVERLAP = 8;

/** The starting costing of a drawing: profiles, glass, panels, hardware, mesh, grill, wastage, labour and installation. */
export function defaultCosting(d: Design): Costing {
  const warnings: string[] = [];
  const ps = seriesOf(d), mat = materialOf(d);
  const [frameRate, sashRate, mullionRate] = SERIES_RATES[ps.code] ?? [0, 0, 0];
  const [labourRate, solidRate, reinforcementRate] = MATERIAL_RATES[mat.code] ?? [0, 0, 0];
  const cf = 1 + (COLOR_SURCHARGE[d.color] ?? 0) / 100;
  const W = d.width, H = d.height;
  const cols = normalise(d.columns, W, 'widths', warnings), rows = normalise(d.rows, H, 'heights', warnings);
  const frameOnly = d.productType === 'FRAME';
  const nc = frameOnly ? 0 : cols.length, nr = frameOnly ? 1 : rows.length;
  const F = ps.frameFace, M = ps.mullionFace, S = ps.sashFace;

  const frameMm = frameOnly ? 2 * H + W : 2 * (W + H);
  let mullionMm = 0;
  for (let r = 0; r < nr; r++) {
    for (let c = 1; c < nc; c++) {
      if (!(onTrack(d, r, c - 1) && onTrack(d, r, c))) mullionMm += rows[r];
    }
  }
  // transoms: between rows, except where a column's panel runs through
  for (let r = 1; r < nr; r++) for (let c = 0; c < nc; c++) if (!isMerged(d, r, c)) mullionMm += cols[c];

  let sashMm = 0, glassSqm = 0, solidSqm = 0, openingSqm = 0, grillSqm = 0, louvreSqm = 0, shutterSqm = 0, glassLouvreSqm = 0;
  const hw = new Map<string, [number, number]>();
  for (let r = 0; r < nr; r++) {
    for (let c = 0; c < nc; c++) {
      if (isMerged(d, r, c)) continue;
      const p = panelAt(d, r, c);
      const r2_ = blockEnd(d, r, c);
      let ch = 0;
      for (let k = r; k <= r2_; k++) ch += rows[k];
      const cw = cols[c];
      const dl = c === 0 ? F : M / 2, dr = c === nc - 1 ? F : M / 2;
      const dt = r === 0 ? F : M / 2, db = r2_ === nr - 1 ? F : M / 2;
      const clearW = cw - dl - dr, clearH = ch - dt - db;
      let gw = clearW, gh = clearH;
      if (isOpening(p.opening) || onTrack(d, r, c)) {
        const sw = clearW + 2 * SASH_OVERLAP, sh = clearH + 2 * SASH_OVERLAP;
        sashMm += 2 * (sw + sh);
        gw = sw - 2 * S;
        gh = sh - 2 * S;
        if (isOpening(p.opening)) openingSqm += (cw * ch) / 1e6;
      }
      const a = (Math.max(0, gw) * Math.max(0, gh)) / 1e6;
      if (p.fill === 'SOLID') solidSqm += a; else glassSqm += a;
      if (p.grill) grillSqm += a;
      if (p.shutter === 'LOUVRE') louvreSqm += a; else if (p.shutter === 'SOLID') shutterSqm += a;
      else if (p.shutter === 'GLASS_LOUVRE') glassLouvreSqm += a;
      const [name, price] = HARDWARE[p.opening];
      const e = hw.get(name) ?? [0, price];
      e[0]++;
      hw.set(name, e);
    }
  }

  const out: CostRow[] = [];
  const add = (item: string, qty: number, unit: string, rate: number) => out.push({ item, qty: r3(qty), unit, rate: r2(rate) });
  const tracks = !frameOnly && d.tracks && d.tracks > 2 && rows.some((_, r) => rowSlides(d, r)) ? d.tracks : 2;
  add(`${ps.name} - outer frame${tracks > 2 ? ` (${tracks}-track)` : ''}`, frameMm / 1000, 'm', (frameRate * cf * tracks) / 2);
  if (mullionMm > 0) add('Mullion / transom', mullionMm / 1000, 'm', mullionRate * cf);
  if (sashMm > 0 && sashRate > 0) add('Sash / shutter profile', sashMm / 1000, 'm', sashRate * cf);
  if (reinforcementRate > 0) add('Steel reinforcement', (frameMm + mullionMm + sashMm) / 1000, 'm', reinforcementRate);
  const glass = GLASS_RATES[d.glass];
  if (glassSqm > 0 && glass) add(glass[0], glassSqm, 'sqm', glass[1]);
  if (solidSqm > 0) add(`${mat.name} solid panel / board`, solidSqm, 'sqm', solidRate * cf);
  hw.forEach(([count, price], name) => add(name, count, 'set', price));
  if (d.mesh && openingSqm > 0) add('Mosquito mesh', openingSqm, 'sqm', SETTINGS.meshRatePerSqm);
  if (grillSqm > 0) add('Safety grill (MS bars, painted)', grillSqm, 'sqm', SETTINGS.grillRatePerSqm);
  if (louvreSqm > 0) add('Louvred shutter (air & light pass)', louvreSqm, 'sqm', SETTINGS.louvreRatePerSqm * cf);
  if (glassLouvreSqm > 0) add('Glass louvres (blades, frame & operator)', glassLouvreSqm, 'sqm', SETTINGS.glassLouvreRatePerSqm);
  if (shutterSqm > 0) add('Solid shutter (no air / light)', shutterSqm, 'sqm', SETTINGS.shutterRatePerSqm * cf);
  const profileCost = out.filter((x) => x.unit === 'm').reduce((s, x) => s + x.qty * x.rate, 0);
  add(`Profile cutting wastage ${SETTINGS.wastagePct}%`, 1, 'lot', (profileCost * SETTINGS.wastagePct) / 100);
  const areaSqm = (W * H) / 1e6;
  add('Fabrication labour', areaSqm, 'sqm', labourRate);
  add('Installation at site', areaSqm, 'sqm', SETTINGS.installationRatePerSqm);
  return totals({ rows: out, marginPct: SETTINGS.marginPct }, d);
}

/** The costing with its cost, margin, unit price (rounded to the rupee), area and price per sq ft worked out. */
export function totals(c: Costing, d: Design): Costing {
  const cost = r2(c.rows.reduce((s, x) => s + rowAmount(x), 0));
  const marginPct = Math.max(0, Math.min(500, +c.marginPct || 0));
  const margin = r2((cost * marginPct) / 100);
  const unitPrice = Math.round(cost + margin);
  const areaSqft = r2((d.width * d.height) / MM2_PER_SQFT);
  return { ...c, marginPct, cost, margin, unitPrice, areaSqft, perSqft: areaSqft ? r2(unitPrice / areaSqft) : 0 };
}

export const rowAmount = (x: CostRow) => r2((+x.qty || 0) * (+x.rate || 0));

/** A saved costing read back safely; null when there is none. */
export function parseCosting(json: string | null | undefined): Costing | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json);
    if (!raw || !Array.isArray(raw.rows)) return null;
    const rows: CostRow[] = raw.rows.slice(0, 60).map((x: Record<string, unknown>) => ({
      item: String(x['item'] ?? '').slice(0, 120), qty: +(x['qty'] as number) || 0, unit: String(x['unit'] ?? '').slice(0, 12),
      rate: +(x['rate'] as number) || 0,
    }));
    return { rows, marginPct: +raw.marginPct || 0, edited: raw.edited === true, print: raw.print === true, cost: +raw.cost || 0, margin: +raw.margin || 0,
      unitPrice: +raw.unitPrice || 0, areaSqft: +raw.areaSqft || 0, perSqft: +raw.perSqft || 0 };
  } catch {
    return null;
  }
}

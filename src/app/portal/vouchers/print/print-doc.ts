/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Costing, parseCosting } from '../../drawings/costing';
import { Design, parseDesign, sqftOf } from '../../drawings/design';
import { Brand, LineView, STATES, Voucher } from '../../models';

/** Everything a printed invoice or quotation shows, whichever style prints it. */
export interface PrintDoc {
  v: Voucher;
  company: Brand | null;
  /** The company's logo as a data URL; null = none. */
  logo: string | null;
  /** "Quotation", "Tax invoice", "Credit note"... */
  title: string;
}

/** A line with its drawing and costing read back (null when it has none). */
export interface PrintLine { l: LineView; design: Design | null; costing: Costing | null; }

export const printLines = (v: Voucher): PrintLine[] =>
  v.lines.map((l) => ({ l, design: parseDesign(l.design), costing: printedCosting(l.costing) }));

/** A line's costing when it is to be printed (its "Show on the printed PDF" box ticked); else null. */
export function printedCosting(json?: string | null): Costing | null {
  const c = parseCosting(json);
  return c?.print && c.rows.length ? c : null;
}

/** The ready-made document colour pairs (dark, accent). */
export const DOC_COLOR_SETS: { name: string; dark: string; accent: string }[] = [
  { name: 'Black & gold', dark: '#1d1d1d', accent: '#c9a13b' },
  { name: 'Navy & sky', dark: '#1f3a5f', accent: '#7fb3e0' },
  { name: 'Forest & lime', dark: '#1e4d3a', accent: '#9bc53d' },
  { name: 'Maroon & sand', dark: '#5a1e2b', accent: '#e0b07a' },
  { name: 'Charcoal & orange', dark: '#2b2f36', accent: '#f28c28' },
  { name: 'Indigo & lavender', dark: '#2e2470', accent: '#b9a6ff' },
];

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** a mixed with b: t = 0 is a, 1 is b. */
const mix = (a: string, b: string, t: number) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

/** What a printout's colours are: dark (bars), accent (text on the bars), soft (shaded cells), label (small headings), rule. */
export interface DocColors { dark: string; accent: string; soft: string; label: string; rule: string; plain: boolean; }

/** No colours chosen: plain black on white, no filled bars or shading (the default). */
export const PLAIN_DOC_COLORS: DocColors = { dark: '#ffffff', accent: '#111111', soft: '#ffffff', label: '#444444', rule: '#111111', plain: true };

/**
 * The colours a printout uses for a company. With document colours chosen: dark (bars and headings), accent (titles on
 * the bars, the rule under the letterhead), soft (shaded cells: the accent faded to almost white) and label (small
 * headings: between the two). Without: plain, black on white.
 */
export function docColors(c: Brand | null): DocColors {
  const ok = (x?: string | null) => !!x && /^#[0-9a-f]{6}$/i.test(x);
  if (!ok(c?.docColorDark) || !ok(c?.docColorAccent)) return PLAIN_DOC_COLORS;
  const dark = c!.docColorDark!, accent = c!.docColorAccent!;
  return { dark, accent, soft: mix(accent, '#ffffff', 0.8), label: mix(accent, dark, 0.55),
    rule: `linear-gradient(90deg, ${dark}, ${accent} 40%, ${accent} 60%, ${dark})`, plain: false };
}

/** "Kerala" for "32". */
export const stateName = (code?: string | null) => STATES.find((s) => s.code === code)?.name.replace(/^\d+ · /, '') ?? code ?? '';

/** The bullet points of a text, one per line, without a leading "*" or "-". */
export const points = (text?: string | null): string[] =>
  (text ?? '').split(/\r?\n/).map((s) => s.trim().replace(/^[*-]\s*/, '')).filter(Boolean);

/** The note before the items, with the sign-off it ends with (if any) taken out to be printed as a signature block. */
export interface IntroParts { body: string; signFor: string | null; signAs: string | null; }

/**
 * Splits the sign-off off the end of the note before the items: a last line "Authorized Signatory" (with or without a
 * "For <name>" line above it), or a last line "For <company name>". Anything else stays in the note as typed.
 */
export function introParts(text: string | null | undefined, companyName?: string | null): IntroParts {
  const lines = (text ?? '').split(/\r?\n/);
  const trimEnd = () => { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); };
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  trimEnd();
  let signAs: string | null = null, signFor: string | null = null;
  if (lines.length && /^\s*authori[sz]ed\s+signator(y|ies)\s*[.:]?\s*$/i.test(lines[lines.length - 1])) {
    signAs = lines.pop()!.trim().replace(/[.:]$/, '');
    trimEnd();
  }
  const last = lines[lines.length - 1]?.trim() ?? '';
  const m = /^for\s+(.{1,80}?)[\s,.:]*$/i.exec(last);
  if (m && (signAs || (companyName && squash(m[1]) === squash(companyName)))) {
    signFor = m[1];
    lines.pop();
    trimEnd();
  }
  return { body: lines.join('\n'), signFor, signAs };
}

/** "dd-mm-yyyy" from an ISO date. */
export const dmy = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '');

/** The company's bank lines for the print; empty when it has none. */
export function bankRows(c: Brand | null): [string, string][] {
  if (!c) return [];
  return ([['Account name', c.legalName || c.name], ['A/c No.', c.bankAccountNumber], ['Bank', c.bankName], ['IFSC', c.ifscCode], ['UPI', c.upiId]] as [string, string | undefined][])
    .filter((r): r is [string, string] => !!r[1]?.trim() && (r[0] !== 'Account name' || !!c.bankAccountNumber));
}

/** The GST rates on the lines: one rate prints beside CGST / SGST / IGST, several do not. */
export function singleRate(v: Voucher): number | null {
  const rates = [...new Set(v.lines.filter((l) => l.gstRate).map((l) => l.gstRate))];
  return rates.length === 1 ? rates[0] : null;
}

/** The unit counts area (sq ft / sq m) rather than pieces. */
export const isAreaUnit = (unit?: string | null) => /sq|sft|sqm|m2|ft2/i.test(unit ?? '');

/** Pieces and square feet of the drawn lines, for the quotation total. */
export function drawnTotals(lines: PrintLine[]): { pieces: number; sqft: number } {
  let pieces = 0, sqft = 0;
  for (const p of lines) {
    if (!p.design) continue;
    const qty = p.l.qty ?? 1;
    if (isAreaUnit(p.l.unit)) {
      sqft += qty;
      pieces += p.l.pieces || 1;
    } else {
      pieces += qty;
      sqft += sqftOf(p.design) * qty;
    }
  }
  return { pieces, sqft: Math.round(sqft * 100) / 100 };
}

/**
 * The discounts: what the lines come to at their rates (gross), the discount on the total, the line discounts (the rest)
 * and both together; and the label of the discount on the total ("10%" or "").
 */
export function discountOf(v: Voucher): { gross: number; discount: number; bill: number; lines: number; billLabel: string } {
  const r = (x: number) => Math.round(x * 100) / 100;
  const gross = r(v.lines.reduce((s, l) => s + (l.qty ?? 0) * (l.rate ?? 0), 0));
  const discount = Math.max(0, r(gross - v.taxableTotal));
  const bill = r(v.billDiscount ?? 0);
  return { gross, discount, bill, lines: Math.max(0, r(discount - bill)), billLabel: v.billDiscountType === 'PCT' ? `${v.billDiscountValue}%` : '' };
}

/** A line's value after its own discount, before its share of the discount on the total (what its column shows). */
export function lineValue(l: { qty?: number; rate?: number; discountPct?: number; amount: number }, v: Voucher): number {
  if (!v.billDiscount) return l.amount;
  const gross = (l.qty ?? 0) * (l.rate ?? 0);
  return Math.round((gross - (gross * (l.discountPct ?? 0)) / 100) * 100) / 100;
}

/** "2 Pcs · 46.5 Sqft" for a line billed by area, else "3 Nos". */
export function qtyWithPieces(l: { qty?: number; unit?: string; pieces?: number | null }): string {
  const q = `${qtyText(l.qty)} ${l.unit ?? ''}`.trim();
  return l.pieces && isAreaUnit(l.unit) ? `${qtyText(l.pieces)} Pcs · ${q}` : q;
}

/** "Rupees ... Only" is what the backend sends; keep it as it is. */
export const words = (v: Voucher) => v.amountInWords;

/** Two decimals, Indian grouping. */
export const n2 = (v: number | null | undefined) =>
  (Number(v) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A quantity without trailing zeros. */
export const qtyText = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

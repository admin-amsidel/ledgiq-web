/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Layout engine: Design + profile geometry -> dimensioned SVG drawings (front elevation + top/plan view).
// Pure functions returning SVG strings, so the same code runs in Angular, in the quotation print view.
// Ported from Company-Product (window-quotes/layout-engine.ts).
import {
  Design, Grill, Shutter, ProfileSeries, OpeningType, isOpening, isSliding, isHinged, hingeLeft, panelAt, normalise, onTrack, trackOf, isMerged, blockEnd,
} from './design';

const C = {
  line: '#1d2733', glass: '#cfe6f5', glassEdge: '#7fa9c4', rebate: '#8f9aa3',
  dim: '#5235d6', symbol: '#2b3a48', wall: '#b9b2a6', floor: '#6b6458',
};

const SHORT: Record<OpeningType, string> = {
  FIXED: 'FIXED', CASEMENT_L: 'CASEMENT', CASEMENT_R: 'CASEMENT', TILT_TURN_L: 'TILT & TURN', TILT_TURN_R: 'TILT & TURN',
  TOP_HUNG: 'TOP HUNG', SLIDING_L: 'SLIDING', SLIDING_R: 'SLIDING', DOOR_L: 'DOOR', DOOR_R: 'DOOR',
};

export interface DrawOptions { frameHex: string; showLabels?: boolean; }

const f = (n: number) => (Math.round(n * 10) / 10).toString();

class Pen {
  out: string[] = [];
  constructor(public ts: number, public sw: number) {}
  rect(x: number, y: number, w: number, h: number, fill: string, stroke = C.line, extra = '') {
    if (w <= 0 || h <= 0) return;
    this.out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${f(this.sw)}" ${extra}/>`);
  }
  line(x1: number, y1: number, x2: number, y2: number, stroke = C.line, w = this.sw, extra = '') {
    this.out.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${stroke}" stroke-width="${f(w)}" ${extra}/>`);
  }
  poly(pts: [number, number][], stroke = C.symbol, extra = '', w = this.sw) {
    this.out.push(`<polyline points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${f(w)}" ${extra}/>`);
  }
  path(d: string, stroke = C.symbol, extra = '') {
    this.out.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${f(this.sw)}" ${extra}/>`);
  }
  text(x: number, y: number, s: string, size = this.ts, fill = C.dim, extra = '') {
    this.out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" fill="${fill}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" ${extra}>${s}</text>`);
  }
  /** Horizontal dimension between x1..x2 at height y; extension lines start at fromY. */
  dimH(x1: number, x2: number, y: number, fromY: number, label: string) {
    const t = this.ts * 0.35, dir = y > fromY ? 1 : -1;
    this.line(x1, fromY + dir * t * 0.6, x1, y + dir * t, C.dim, this.sw * 0.7);
    this.line(x2, fromY + dir * t * 0.6, x2, y + dir * t, C.dim, this.sw * 0.7);
    this.line(x1, y, x2, y, C.dim, this.sw * 0.8);
    this.line(x1 - t, y + t, x1 + t, y - t, C.dim, this.sw * 1.4);
    this.line(x2 - t, y + t, x2 + t, y - t, C.dim, this.sw * 1.4);
    this.text((x1 + x2) / 2, y - this.ts * 0.3, label);
  }
  /** Vertical dimension between y1..y2 at x; extension lines start at fromX. */
  dimV(y1: number, y2: number, x: number, fromX: number, label: string) {
    const t = this.ts * 0.35, dir = x > fromX ? 1 : -1;
    this.line(fromX + dir * t * 0.6, y1, x + dir * t, y1, C.dim, this.sw * 0.7);
    this.line(fromX + dir * t * 0.6, y2, x + dir * t, y2, C.dim, this.sw * 0.7);
    this.line(x, y1, x, y2, C.dim, this.sw * 0.8);
    this.line(x - t, y1 + t, x + t, y1 - t, C.dim, this.sw * 1.4);
    this.line(x - t, y2 + t, x + t, y2 - t, C.dim, this.sw * 1.4);
    const cx = x - this.ts * 0.3, cy = (y1 + y2) / 2;
    this.text(cx, cy, label, this.ts, C.dim, `transform="rotate(-90 ${f(cx)} ${f(cy)})"`);
  }
  /** A number inside a circle (the panel's number). */
  badge(x: number, y: number, r: number, s: string) {
    this.out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#ffffff" stroke="${C.dim}" stroke-width="${f(this.sw * 1.2)}"/>`);
    this.text(x, y + r * 0.36, s, r * 1.05, C.dim, 'font-weight="700"');
  }
  arrow(x1: number, y: number, x2: number) {
    const h = this.ts * 0.45, d = x2 > x1 ? -1 : 1;
    this.line(x1, y, x2, y, C.symbol, this.sw * 1.2);
    this.poly([[x2 + d * h, y - h * 0.6], [x2, y], [x2 + d * h, y + h * 0.6]], C.symbol, '', this.sw * 1.2);
  }
}

function sizes(W: number, H: number) {
  const K = Math.max(W, H);
  return { ts: Math.min(Math.max(K * 0.028, 22), 90), sw: Math.max(K * 0.0016, 1.5) };
}

function wrap(vb: [number, number, number, number], body: string[], title: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(f).join(' ')}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${title}">` +
    `<defs><pattern id="hatch" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<rect width="40" height="40" fill="${C.wall}"/><line x1="0" y1="0" x2="0" y2="40" stroke="#8c8579" stroke-width="6"/></pattern></defs>` +
    body.join('') + `</svg>`;
}

// ------------------------------------------------------------------ FRONT VIEW

export function frontViewSvg(d: Design, ps: ProfileSeries, o: DrawOptions): string {
  const W = d.width, H = d.height;
  const warn: string[] = [];
  const cols = normalise(d.columns, W, '', warn), rows = normalise(d.rows, H, '', warn);
  const { ts, sw } = sizes(W, H);
  const p = new Pen(ts, sw);
  const gap = ts * 1.8;
  const F = ps.frameFace, M = ps.mullionFace, S = ps.sashFace, OV = 8;
  const frameOnly = d.productType === 'FRAME';
  const isDoor = d.productType === 'DOOR' || frameOnly;

  // outer frame
  p.rect(0, 0, W, H, o.frameHex);

  if (frameOnly) {
    p.rect(F, F, W - 2 * F, H - F + sw, '#ffffff', 'none');
    p.poly([[F, H], [F, F], [W - F, F], [W - F, H]], C.line);
    p.text(W / 2, H * 0.4, 'CLEAR OPENING', ts * 0.9, C.symbol);
    p.dimH(F, W - F, H * 0.62, H * 0.62, f(W - 2 * F));
    p.dimV(F, H, F + ts * 1.6, F, f(H - F));
  } else {
    let y0 = 0, no = 0;
    const badges: [number, number, number, number][] = [];
    for (let r = 0; r < rows.length; r++) {
      let x0 = 0;
      for (let c = 0; c < cols.length; c++) {
        // a cell joined with the one above was drawn with it
        if (isMerged(d, r, c)) { x0 += cols[c]; continue; }
        const r2 = blockEnd(d, r, c);
        let blockH = 0;
        for (let k = r; k <= r2; k++) blockH += rows[k];
        const pn = panelAt(d, r, c);
        const left = c > 0 ? panelAt(d, r, c - 1) : null, right = c < cols.length - 1 ? panelAt(d, r, c + 1) : null;
        const ot = onTrack(d, r, c);
        const slideL = !!left && ot && onTrack(d, r, c - 1);
        const slideR = !!right && ot && onTrack(d, r, c + 1);
        const dl = c === 0 ? F : slideL ? 0 : M / 2, dr = c === cols.length - 1 ? F : slideR ? 0 : M / 2;
        const dt = r === 0 ? F : M / 2, db = r2 === rows.length - 1 ? F : M / 2;
        const cx = x0 + dl, cy = y0 + dt, cw = cols[c] - dl - dr, ch = blockH - dt - db;

        p.rect(cx, cy, cw, ch, C.rebate);
        let gx = cx, gy = cy, gw = cw, gh = ch;
        if (isOpening(pn.opening) || ot) {
          const ovL = slideL ? S / 2 : OV, ovR = slideR ? S / 2 : OV;
          const sx = cx - ovL, sy = cy - OV, sW = cw + ovL + ovR, sH = ch + 2 * OV;
          p.rect(sx, sy, sW, sH, o.frameHex);
          gx = sx + S; gy = sy + S; gw = sW - 2 * S; gh = sH - 2 * S;
        }
        if (pn.fill === 'SOLID') {
          p.rect(gx, gy, gw, gh, o.frameHex);
          const i = Math.min(gw, gh) * 0.12;
          p.rect(gx + i, gy + i, gw - 2 * i, gh - 2 * i, o.frameHex, C.line, 'opacity="0.85"');
        } else {
          p.rect(gx, gy, gw, gh, C.glass, C.glassEdge);
          const k = Math.min(gw, gh) * 0.18;
          p.line(gx + gw * 0.62, gy + k, gx + gw * 0.62 + k, gy, '#ffffff', sw * 2, 'opacity="0.8"');
          p.line(gx + gw * 0.62, gy + k * 1.8, gx + gw * 0.62 + k * 1.8, gy, '#ffffff', sw * 1.2, 'opacity="0.8"');
        }
        if (pn.shutter) drawShutter(p, pn.shutter, gx, gy, gw, gh, o.frameHex);
        if (pn.grill) drawGrill(p, pn.grill, gx, gy, gw, gh);
        drawSymbol(p, pn.opening, gx, gy, gw, gh, S, H - (y0 + blockH), isDoor);
        if (o.showLabels !== false) p.text(gx + gw / 2, gy + gh - ts * 0.5, SHORT[pn.opening], ts * 0.6, C.symbol, 'opacity="0.75"');
        // the panel's number (left to right, top to bottom, as in the printed grill / shutter notes), drawn last on top
        const br = Math.min(ts * 0.75, Math.min(gw, gh) * 0.22);
        badges.push([gx + gw / 2, gy + Math.max(br * 1.3, gh * 0.28), br, ++no]);
        x0 += cols[c];
      }
      y0 += rows[r];
    }
    badges.forEach(([bx, by, br, n]) => p.badge(bx, by, br, String(n)));
  }

  // floor line for doors
  if (isDoor) {
    p.rect(-gap * 0.8, H, W + gap * 1.6, ts * 0.5, 'url(#hatch)', 'none');
    p.line(-gap * 0.8, H, W + gap * 0.8, H, C.floor, sw * 1.5);
  }

  // dimensions
  const chainW = !frameOnly && cols.length > 1, chainH = !frameOnly && rows.length > 1;
  const base = H + (isDoor ? ts * 0.6 : 0);
  if (chainW) { let x = 0; cols.forEach(w => { p.dimH(x, x + w, base + gap, base, f(w)); x += w; }); }
  p.dimH(0, W, base + gap * (chainW ? 2 : 1), base, f(W));
  if (chainH) { let y = 0; rows.forEach(h => { p.dimV(y, y + h, W + gap, W, f(h)); y += h; }); }
  p.dimV(0, H, W + gap * (chainH ? 2 : 1), W, f(H));

  const vb: [number, number, number, number] = [-gap, -gap * 0.7, W + gap * 3.4, H + gap * 3.4 + (isDoor ? ts : 0)];
  return wrap(vb, p.out, `Front view ${W} x ${H} mm`);
}

/** Safety bars inside a panel: vertical or horizontal bars about every 125 mm; a grid has vertical bars and rails about every 250 mm. */
function drawGrill(p: Pen, g: Grill, x: number, y: number, w: number, h: number) {
  const bar = Math.max(12, p.sw * 3), col = '#4a5058', edge = '#2b3036';
  if (g === 'HBARS') {
    const m = Math.max(2, Math.round(h / 125));
    for (let i = 1; i < m; i++) p.rect(x, y + (h * i) / m - bar / 2, w, bar, col, edge, 'opacity="0.85"');
    return;
  }
  const n = Math.max(2, Math.round(w / 125));
  for (let i = 1; i < n; i++) p.rect(x + (w * i) / n - bar / 2, y, bar, h, col, edge, 'opacity="0.85"');
  if (g === 'GRID') {
    const m = Math.max(2, Math.round(h / 250));
    for (let i = 1; i < m; i++) p.rect(x, y + (h * i) / m - bar / 2, w, bar, col, edge, 'opacity="0.85"');
  }
}

/**
 * A shutter over a panel, in the frame colour: louvred has angled slats with light showing between them (air and
 * light pass); solid is closed boards (no air or light); glass louvres are horizontal glass blades across the whole panel.
 */
function drawShutter(p: Pen, k: Shutter, x: number, y: number, w: number, h: number, hex: string) {
  if (k === 'GLASS_LOUVRE') {
    p.rect(x, y, w, h, '#a9d8ef', C.glassEdge);
    const n = Math.max(3, Math.round(h / 100)), pitch = h / n;
    for (let i = 0; i < n; i++) {
      const by = y + i * pitch;
      // each blade: a lighter top edge and a darker overlap line where it meets the blade below
      p.line(x, by + pitch * 0.12, x + w, by + pitch * 0.12, '#ffffff', p.sw * 1.2, 'opacity="0.7"');
      if (i > 0) p.line(x, by, x + w, by, '#2f5f7a', p.sw * 1.1);
    }
    return;
  }
  const st = Math.min(Math.max(Math.min(w, h) * 0.06, 25), 60);
  p.rect(x, y, w, h, hex);
  const ix = x + st, iy = y + st, iw = w - 2 * st, ih = h - 2 * st;
  if (iw <= 0 || ih <= 0) return;
  if (k === 'LOUVRE') {
    // the open gaps between the blades, in sky blue, so the air and light paths read clearly
    p.rect(ix, iy, iw, ih, '#bfe3f7', C.line);
    const n = Math.max(4, Math.round(ih / 110)), pitch = ih / n;
    const blade = pitch * 0.56, face = blade * 0.55;
    for (let i = 0; i < n; i++) {
      const sy = iy + i * pitch + (pitch - blade) / 2;
      // an angled blade seen from outside: the lit top face, then the shaded underside tilting away
      p.rect(ix, sy, iw, face, hex, C.line);
      p.rect(ix, sy + face, iw, blade - face, hex, C.line);
      p.rect(ix, sy + face, iw, blade - face, '#000000', 'none', 'opacity="0.22"');
      // the blade's shadow falling into the gap below it
      p.rect(ix, sy + blade, iw, Math.min(pitch - blade, p.sw * 3), '#000000', 'none', 'opacity="0.12"');
    }
  } else {
    p.rect(ix, iy, iw, ih, hex, C.line);
    const n = Math.max(2, Math.round(iw / 120));
    for (let i = 1; i < n; i++) p.line(ix + (iw * i) / n, iy, ix + (iw * i) / n, iy + ih, C.line, p.sw * 0.8, 'opacity="0.6"');
  }
}

function drawSymbol(p: Pen, op: OpeningType, x: number, y: number, w: number, h: number, S: number, bottomFromFloor: number, isDoor: boolean) {
  const dash = `stroke-dasharray="${f(p.ts * 0.5)} ${f(p.ts * 0.3)}"`;
  const hw = Math.max(S * 0.3, p.ts * 0.35), hh = p.ts * 2.2;
  if (isHinged(op)) {
    const L = hingeLeft(op);
    p.poly(L ? [[x + w, y], [x, y + h / 2], [x + w, y + h]] : [[x, y], [x + w, y + h / 2], [x, y + h]], C.symbol, dash);
    if (op.startsWith('TILT_TURN')) p.poly([[x, y], [x + w / 2, y + h], [x + w, y]], C.symbol, dash);
    // handle on the lock side, in the sash profile; doors at ~1000mm from floor
    let hy = y + h / 2 - hh / 2;
    if (op.startsWith('DOOR') && isDoor) hy = Math.min(Math.max(y + h - (1000 - bottomFromFloor) - hh / 2, y), y + h - hh);
    const hx = L ? x + w + S / 2 - hw / 2 : x - S / 2 - hw / 2;
    p.rect(hx, hy, hw, hh, '#d9dde1');
  } else if (op === 'TOP_HUNG') {
    p.poly([[x, y + h], [x + w / 2, y], [x + w, y + h]], C.symbol, dash);
    p.rect(x + w / 2 - hh / 2, y + h + S / 2 - hw / 2, hh, hw, '#d9dde1');
  } else if (isSliding(op)) {
    const toRight = op === 'SLIDING_R';
    p.arrow(toRight ? x + w * 0.3 : x + w * 0.7, y + h / 2, toRight ? x + w * 0.7 : x + w * 0.3);
    const hx = toRight ? x - S / 2 - hw / 2 : x + w + S / 2 - hw / 2;
    p.rect(hx, y + h / 2 - hh / 2, hw, hh, '#d9dde1');
  }
}

// ------------------------------------------------------------------ TOP (PLAN) VIEW

/** Horizontal section seen from above. Windows open outward (down), doors open inward (up). */
export function topViewSvg(d: Design, ps: ProfileSeries, o: DrawOptions): string {
  const W = d.width, H = d.height;
  const warn: string[] = [];
  const cols = normalise(d.columns, W, '', warn), rows = normalise(d.rows, H, '', warn);
  const { ts, sw } = sizes(W + 2 * Math.max(W * 0.1, 180), 600);
  const p = new Pen(ts, sw);
  const gap = ts * 1.8;
  const F = ps.frameFace, M = ps.mullionFace, D = ps.frameDepth;
  const frameOnly = d.productType === 'FRAME';
  const isDoor = d.productType === 'DOOR';
  const T = Math.max(230, D + 80);           // wall thickness
  const fy = (T - D) / 2;                    // frame band top
  const wl = Math.max(W * 0.1, 180);         // wall stub length

  // which row to cut: doors -> bottom row, otherwise the tallest row
  let sr = rows.length - 1;
  if (!isDoor) sr = rows.indexOf(Math.max(...rows));

  // walls
  p.rect(-wl, 0, wl, T, 'url(#hatch)');
  p.rect(W, 0, wl, T, 'url(#hatch)');

  // jambs
  p.rect(0, fy, F, D, o.frameHex);
  p.rect(W - F, fy, F, D, o.frameHex);

  let maxDown = 0, maxUp = 0;
  if (frameOnly) {
    p.rect(F, fy, W - 2 * F, D, 'none', C.line, `stroke-dasharray="${f(ts * 0.4)} ${f(ts * 0.3)}" opacity="0.5"`);
    p.text(W / 2, fy + D / 2 + ts * 0.35, 'CLEAR OPENING ' + f(W - 2 * F), ts * 0.7, C.symbol);
  } else {
    const dash = `stroke-dasharray="${f(ts * 0.4)} ${f(ts * 0.25)}"`;
    const channels = d.tracks && d.tracks > 1 && cols.some((_, c) => onTrack(d, sr, c)) ? d.tracks : 0;
    if (channels) {
      // the running channels (rails) between the jambs
      for (let k = 1; k <= channels; k++) {
        const ty = fy + D - (D * (k - 0.5)) / channels;
        p.line(F, ty, W - F, ty, C.rebate, sw * 0.6, `stroke-dasharray="${f(ts * 0.25)} ${f(ts * 0.2)}"`);
      }
      p.text(W + wl / 2, -ts * 0.5, channels + '-TRACK', ts * 0.65, C.dim);
    }
    let x0 = 0, track = 0;
    for (let c = 0; c < cols.length; c++) {
      const pn = panelAt(d, sr, c);
      const left = c > 0 ? panelAt(d, sr, c - 1) : null, right = c < cols.length - 1 ? panelAt(d, sr, c + 1) : null;
      const ot = onTrack(d, sr, c);
      const slideL = !!left && ot && onTrack(d, sr, c - 1);
      const slideR = !!right && ot && onTrack(d, sr, c + 1);
      // mullion at right boundary
      if (c < cols.length - 1 && !slideR) p.rect(x0 + cols[c] - M / 2, fy, M, D, o.frameHex);
      const dl = c === 0 ? F : slideL ? 0 : M / 2, dr = c === cols.length - 1 ? F : slideR ? 0 : M / 2;
      const cx = x0 + dl, cw = cols[c] - dl - dr;
      const mid = fy + D / 2;

      if (isHinged(pn.opening)) {
        const L = hingeLeft(pn.opening);
        const dir = isDoor ? -1 : 1;                 // -1 = up (inside), +1 = down (outside)
        const edgeY = dir > 0 ? fy + D : fy;
        const hx = L ? cx : cx + cw;
        const th = Math.min(Math.max(D * 0.55, 35), 60);
        p.rect(L ? hx : hx - th, dir > 0 ? edgeY : edgeY - cw, th, cw, o.frameHex);
        const tipX = hx, tipY = edgeY + dir * cw, endX = L ? hx + cw : hx - cw, endY = edgeY;
        const a1 = Math.atan2(tipY - edgeY, tipX - hx), a2 = Math.atan2(endY - edgeY, endX - hx);
        let dlt = a2 - a1; while (dlt > Math.PI) dlt -= 2 * Math.PI; while (dlt <= -Math.PI) dlt += 2 * Math.PI;
        p.path(`M${f(tipX)},${f(tipY)} A${f(cw)},${f(cw)} 0 0 ${dlt > 0 ? 1 : 0} ${f(endX)},${f(endY)}`, C.symbol, dash);
        p.line(cx, edgeY, cx + cw, edgeY, C.symbol, sw * 0.6, 'opacity="0.5"');
        if (dir > 0) maxDown = Math.max(maxDown, cw); else maxUp = Math.max(maxUp, cw);
      } else if (ot && channels) {
        // chosen channels: 1 = front (outside, bottom of the plan) … n = back (inside, top)
        const k = trackOf(d, sr, c);
        const ty = fy + D - (D * (k - 0.5)) / channels;
        const th = Math.max(D / channels * 0.6, 10);
        // sashes in different channels overlap at the interlock; in the same channel they butt
        const ovL = slideL && trackOf(d, sr, c - 1) !== k ? 40 : 0, ovR = slideR && trackOf(d, sr, c + 1) !== k ? 40 : 0;
        p.rect(cx - ovL, ty - th / 2, cw + ovL + ovR, th, o.frameHex);
        p.rect(cx - ovL + th * 0.6, ty - Math.min(th * 0.18, 4), cw + ovL + ovR - th * 1.2, Math.min(th * 0.36, 8),
          pn.fill === 'SOLID' ? o.frameHex : C.glass, pn.fill === 'SOLID' ? C.line : C.glassEdge);
        if (isSliding(pn.opening)) {
          const toRight = pn.opening === 'SLIDING_R', ay = fy + D + ts * 0.9;
          p.arrow(toRight ? cx + cw * 0.35 : cx + cw * 0.65, ay, toRight ? cx + cw * 0.65 : cx + cw * 0.35);
        } else p.text(cx + cw / 2, fy + D + ts * 1.1, 'FIXED', ts * 0.55, C.symbol);
        p.text(cx + cw / 2, fy - ts * 0.35, 'CH ' + k, ts * 0.55, C.dim);
        maxDown = Math.max(maxDown, ts * 1.4);
        maxUp = Math.max(maxUp, ts * 0.9);
      } else if (isSliding(pn.opening)) {
        const ty = fy + D * (track % 2 === 0 ? 0.32 : 0.68);
        const th = Math.max(D * 0.22, 14);
        const ovL = slideL ? 40 : 0, ovR = slideR ? 40 : 0;
        p.line(cx - ovL, ty, cx + cw + ovR, ty, C.line, sw * 0.6, 'opacity="0.5"');
        p.rect(cx - ovL, ty - th / 2, cw + ovL + ovR, th, o.frameHex);
        const toRight = pn.opening === 'SLIDING_R', ay = fy + D + ts * 0.9;
        p.arrow(toRight ? cx + cw * 0.35 : cx + cw * 0.65, ay, toRight ? cx + cw * 0.65 : cx + cw * 0.35);
        maxDown = Math.max(maxDown, ts * 1.4);
        track++;
      } else {
        const gt = pn.fill === 'SOLID' ? Math.max(D * 0.4, 24) : 12;
        p.rect(cx, mid - gt / 2, cw, gt, pn.fill === 'SOLID' ? o.frameHex : C.glass, pn.fill === 'SOLID' ? C.line : C.glassEdge);
        if (pn.opening === 'TOP_HUNG') p.text(cx + cw / 2, fy + D + ts * 1.1, 'TOP HUNG', ts * 0.6, C.symbol);
      }
      if (!isSliding(pn.opening)) track = 0;
      x0 += cols[c];
    }
  }

  // INSIDE / OUTSIDE labels on the wall stubs
  p.text(-wl / 2, -ts * 0.5, 'INSIDE', ts * 0.65, C.floor);
  p.text(-wl / 2, T + ts * 1.1, 'OUTSIDE', ts * 0.65, C.floor);

  // dimensions below everything
  const base = T + maxDown;
  const chain = !frameOnly && cols.length > 1;
  if (chain) { let x = 0; cols.forEach(w => { p.dimH(x, x + w, base + gap, base, f(w)); x += w; }); }
  p.dimH(0, W, base + gap * (chain ? 2 : 1), base, f(W));
  p.dimV(fy, fy + D, W + wl + gap * 0.9, W + wl, f(D));

  const top = -(maxUp + gap);
  const vb: [number, number, number, number] = [-wl - gap * 0.6, top, W + 2 * wl + gap * 2.2, base + gap * (chain ? 2.7 : 1.9) - top];
  return wrap(vb, p.out, `Top view ${W} mm wide, ${D} mm frame depth`);
}

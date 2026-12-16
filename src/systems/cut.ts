// Cutting rules (Task 2 in the task guide). Plain numbers in inches, no 3D.
// A sheet is described in its own flat coordinates: u runs along the length (0..96),
// v runs across the width from the factory edge you hook the tape on (0..48).

/** Pieces are cut a little smaller than the gap so they slide in without crushing an edge. */
export const ALLOWANCE_IN = 0.25;
export const cutSizeFor = (measuredIn: number) => measuredIn - ALLOWANCE_IN;
/** Marks snap to the nearest 1/16 in, the finest tick on the tape. */
export const snap16 = (x: number) => Math.round(x * 16) / 16;

export type Stars = 0 | 1 | 2 | 3;
/** Grade an error in inches: 1/16 is a pro, 1/8 is fine, 1/4 is rough, more is a redo. */
export function starsForError(err: number): Stars {
  const e = Math.abs(err) - 1e-9;
  return e <= 1 / 16 ? 3 : e <= 1 / 8 ? 2 : e <= 1 / 4 ? 1 : 0;
}

// ---------- 2.1 choose the sheet ----------
export interface Stock { id: string; lengthIn: number; widthIn: number; damaged?: boolean }
export interface Need { lengthIn: number; widthIn: number }
/** Can this sheet or offcut give the piece, and how much is wasted (sq in)? */
export function checkStock(s: Stock, need: Need): { fits: boolean; wasteSqIn: number; reason?: string } {
  if (s.lengthIn + 1e-9 < need.lengthIn) return { fits: false, wasteSqIn: 0, reason: `too short: ${s.lengthIn} in, the piece needs ${need.lengthIn} in` };
  if (s.widthIn + 1e-9 < need.widthIn) return { fits: false, wasteSqIn: 0, reason: `too narrow: ${s.widthIn} in, the piece needs ${need.widthIn} in` };
  return { fits: true, wasteSqIn: s.lengthIn * s.widthIn - need.lengthIn * need.widthIn };
}
/** Leftovers at least 12 x 24 in go to the offcut pile, smaller ones to the scrap bin. */
export const keepOffcut = (aIn: number, bIn: number) => Math.min(aIn, bIn) >= 12 && Math.max(aIn, bIn) >= 24;

// ---------- 2.3 marks and 2.4 chalk line ----------
export interface Mark { u: number; v: number }
export interface Line { u1: number; v1: number; u2: number; v2: number }
/** Where the line crosses the sheet at length u. */
export function lineV(l: Line, u: number) { return l.u2 === l.u1 ? l.v1 : l.v1 + (l.v2 - l.v1) * (u - l.u1) / (l.u2 - l.u1); }
/** How far the snapped line misses each mark (the small red gap in the game). */
export function lineMiss(l: Line, marks: Mark[]) { return marks.map((m) => Math.abs(lineV(l, m.u) - m.v)); }

// ---------- 2.5 score ----------
export interface Sample { t: number; u: number; v: number }
/** Speeds in inches per second. A steady pull of a 96 in line takes 2.5 to 8 seconds. */
export const SPEED = { slow: 10, fast: 40 } as const;
export type SpeedZone = 'slow' | 'good' | 'fast';
export const speedZone = (s: number): SpeedZone => (s < SPEED.slow ? 'slow' : s > SPEED.fast ? 'fast' : 'good');
/** Pulling too fast makes the blade jump: how far (in) it can wander at this speed. */
export const wobbleAt = (s: number) => Math.max(0, s - SPEED.fast) * 0.006;
/** How deep one stroke goes at this speed (1 = through the paper and 1/8 in into the gypsum). */
export const depthAt = (s: number) => Math.max(0.25, Math.min(1, 1 - (s - 24) / 50));

export interface StrokeStats { coverage: number; meanOff: number; maxOff: number; signedOff: number; speed: number; depth: number; slowShare: number; fastShare: number }
/**
 * Summarise the knife strokes over the line between uFrom and uTo.
 * Coverage counts each inch of the line touched by any stroke.
 */
export function strokeStats(strokes: Sample[][], l: Line, uFrom = 0, uTo = 96): StrokeStats {
  const cells = new Float32Array(Math.ceil(uTo - uFrom)); // best depth reached in each 1 in cell
  let offSum = 0, signed = 0, maxOff = 0, n = 0, dist = 0, time = 0, slow = 0, fast = 0, moving = 0;
  for (const s of strokes) {
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i], dt = b.t - a.t; if (dt <= 0) continue;
      const du = Math.abs(b.u - a.u), sp = du / dt; dist += du; time += dt;
      const off = b.v - lineV(l, b.u); offSum += Math.abs(off); signed += off; maxOff = Math.max(maxOff, Math.abs(off)); n++;
      if (du > 0.05) { moving++; if (sp < SPEED.slow) slow++; else if (sp > SPEED.fast) fast++; }
      const lo = Math.max(0, Math.floor(Math.min(a.u, b.u) - uFrom)), hi = Math.min(cells.length - 1, Math.floor(Math.max(a.u, b.u) - uFrom));
      for (let c = lo; c <= hi; c++) cells[c] = Math.min(1.4, cells[c] + depthAt(sp) * (hi > lo ? 1 : 0.2));
    }
  }
  let covered = 0, depthSum = 0; for (const d of cells) { if (d > 0) covered++; depthSum += Math.min(1, d); }
  return {
    coverage: covered / cells.length, meanOff: n ? offSum / n : 0, maxOff, signedOff: n ? signed / n : 0,
    speed: time ? dist / time : 0, depth: depthSum / cells.length, slowShare: moving ? slow / moving : 0, fastShare: moving ? fast / moving : 0,
  };
}
export type Depth = 'deep' | 'ok' | 'shallow';
export const depthLabel = (d: number): Depth => (d >= 0.8 ? 'deep' : d >= 0.6 ? 'ok' : 'shallow');

// ---------- 2.6 snap and 2.7 back-cut ----------
export type SnapResult = 'clean' | 'bulge' | 'broken';
/** A deep, even score breaks clean. A shallow one leaves a bulge to rasp, or breaks off the line and wastes the sheet. */
export const snapResult = (depth: number): SnapResult => (depth >= 0.75 ? 'clean' : depth >= 0.45 ? 'bulge' : 'broken');
/** The back paper is cut cleanly if the knife ran nearly the whole fold; otherwise it tears. */
export const backCutClean = (coverage: number, maxOff: number) => coverage >= 0.9 && maxOff <= 0.75;

// ---------- 2.8 rasp ----------
/** Rasp work needed to make the edge straight (a bulge needs more). */
export const raspNeed = (snap: SnapResult) => (snap === 'bulge' ? 1.6 : 1);
/** Rasping past straight shaves the piece: 1/32 in for each extra quarter of work. */
export const raspLoss = (work: number, need: number) => Math.max(0, work - need * 1.25) / 0.25 / 32;
export type Edge = 'rough' | 'smooth' | 'over';
export const edgeState = (work: number, need: number): Edge => (work < need ? 'rough' : raspLoss(work, need) > 1 / 16 ? 'over' : 'smooth');

// ---------- 2.9 check and the grade ----------
/** The finished width: where the line runs on average, where the knife actually went, minus what the rasp took. */
export function pieceWidth(l: Line, signedOff: number, loss: number, uFrom = 0, uTo = 96) {
  return (lineV(l, uFrom) + lineV(l, uTo)) / 2 + signedOff - loss;
}
export interface CutResult {
  sizeErr: number; maxOff: number; strokes: number; snap: SnapResult; backCutTorn: boolean; edge: Edge; usedRightStock: boolean;
}
/** Weights from the task guide: size 35%, straight 25%, clean break 20%, smooth edge 10%, waste and time 10%. */
export function cutScore(r: CutResult) {
  const size = starsForError(r.sizeErr) / 3;
  const straight = starsForError(r.maxOff) / 3;
  const brk = Math.max(0, (r.snap === 'clean' ? 1 : r.snap === 'bulge' ? 0.5 : 0) - (r.strokes > 1 ? 0.34 : 0) - (r.backCutTorn ? 0.34 : 0));
  const edge = r.edge === 'smooth' ? 1 : r.edge === 'over' ? 0.5 : 0;
  const waste = r.usedRightStock ? 1 : 0.4;
  const parts = { size, straight, break: brk, edge, waste };
  const total = size * 0.35 + straight * 0.25 + brk * 0.2 + edge * 0.1 + waste * 0.1;
  const stars: Stars = r.snap === 'broken' || starsForError(r.sizeErr) === 0 ? 0 : total >= 0.85 ? 3 : total >= 0.6 ? 2 : 1;
  return { parts, total, stars };
}

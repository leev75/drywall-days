import { nearestStud, studsUnder, type ScrewDepth, type Sheet, type Wall } from './wallModel';

// How the screw gun meter (0..1) maps to depth. The green band is GOOD_MIN..GOOD_MAX.
export const GOOD_MIN = 0.62;
export const GOOD_MAX = 0.76;
/** Below this the trigger was only tapped: nothing happens. */
export const TAP = 0.1;
/** A screw must land within this many inches of a stud centre to bite. */
export const STUD_HIT_IN = 1;
/** Screws closer than this to each other are refused. */
export const MIN_SPACING_IN = 4;

export function classifyDepth(t: number): ScrewDepth {
  if (t < GOOD_MIN) return 'proud';
  if (t <= GOOD_MAX) return 'good';
  return 'torn';
}

/** Height of the screw head above the board face in inches (+ is sticking out). */
export function headOffsetIn(t: number): number {
  if (t < GOOD_MIN) return 1.1 * (1 - t / GOOD_MIN) + 0.016;
  if (t <= GOOD_MAX) return -((t - GOOD_MIN) / (GOOD_MAX - GOOD_MIN)) * 0.047;
  return -0.047 - ((t - GOOD_MAX) / (1 - GOOD_MAX)) * 0.157;
}

export function screwStars(depth: ScrewDepth, studDistIn: number): number {
  if (depth !== 'good') return 1;
  return studDistIn < 0.4 ? 3 : 2;
}

export type ScrewResult =
  | { ok: true; depth: ScrewDepth; stars: number; x: number; y: number }
  | { ok: false; reason: 'tap' | 'missed-stud' | 'too-close' };

/** Drive a screw into a sheet. x/y in wall inches, t is the meter value when released. */
export function driveScrew(wall: Wall, sheet: Sheet, x: number, y: number, t: number): ScrewResult {
  if (t < TAP) return { ok: false, reason: 'tap' };
  if (tooClose(sheet, x, y)) return { ok: false, reason: 'too-close' };
  const stud = nearestStud(studsUnder(wall, sheet), x);
  if (stud.dist > STUD_HIT_IN) return { ok: false, reason: 'missed-stud' };
  const depth = classifyDepth(t);
  const stars = screwStars(depth, stud.dist);
  const sx = stud.x + (x - stud.x) * 0.3; // the stud pulls it straight
  sheet.screws.push({ x: sx, y, depth, stars });
  return { ok: true, depth, stars, x: sx, y };
}

export function tooClose(sheet: Sheet, x: number, y: number): boolean {
  return sheet.screws.some((s) => Math.hypot(s.x - x, s.y - y) < MIN_SPACING_IN);
}

export function averageStars(sheet: Sheet): number {
  if (!sheet.screws.length) return 0;
  return sheet.screws.reduce((a, s) => a + s.stars, 0) / sheet.screws.length;
}

export function taskGrade(avg: number): 1 | 2 | 3 {
  return avg >= 2.6 ? 3 : avg >= 1.8 ? 2 : 1;
}

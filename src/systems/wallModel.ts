// The wall model: the heart of the game. Every task reads and writes it.
// Units are inches, measured from the left corner of the wall and up from the floor.

export type ScrewDepth = 'proud' | 'good' | 'torn';

export interface Screw { x: number; y: number; depth: ScrewDepth; stars: number }
export interface Sheet { id: string; x: number; y: number; w: number; h: number; gapIn: number; screws: Screw[] }
export interface Wall {
  id: string;
  widthIn: number;
  heightIn: number;
  studs: number[];
  sheets: Sheet[];
  stage: 'framed' | 'hung' | 'screwed' | 'taped' | 'coat1' | 'coat2' | 'coat3' | 'sanded';
}

/** Real framing: studs 16 in on centre measured from the corner, a corner stud at each end. */
export function studLayout(widthIn: number, spacingIn = 16, studThickIn = 1.5): number[] {
  const half = studThickIn / 2;
  const studs: number[] = [];
  for (let i = 0; ; i++) {
    const x = Math.max(half, i * spacingIn);
    if (x > widthIn - half) break;
    studs.push(x);
  }
  if (widthIn - half - studs[studs.length - 1] > 1e-6) studs.push(widthIn - half);
  return studs;
}

export function makeWall(id: string, widthIn: number, heightIn: number, spacingIn = 16): Wall {
  return { id, widthIn, heightIn, studs: studLayout(widthIn, spacingIn), sheets: [], stage: 'framed' };
}

export function hangSheet(wall: Wall, sheet: Omit<Sheet, 'screws'>): Sheet {
  const s: Sheet = { ...sheet, screws: [] };
  wall.sheets.push(s);
  if (wall.stage === 'framed') wall.stage = 'hung';
  return s;
}

/** Studs that lie under a sheet (including ones under its edges). */
export function studsUnder(wall: Wall, sheet: Sheet): number[] {
  return wall.studs.filter((x) => x >= sheet.x - 1e-6 && x <= sheet.x + sheet.w + 1e-6);
}

export function nearestStud(studs: number[], x: number): { x: number; dist: number } {
  let best = studs[0], d = Infinity;
  for (const s of studs) { const dd = Math.abs(s - x); if (dd < d) { d = dd; best = s; } }
  return { x: best, dist: d };
}

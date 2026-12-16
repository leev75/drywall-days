// The wall model: the heart of the game. Every task reads and writes it.
// Units are inches, measured from the left corner of the wall and up from the floor.

export type ScrewDepth = 'proud' | 'good' | 'torn';

export interface Screw { x: number; y: number; depth: ScrewDepth; stars: number }
export interface Sheet { id: string; x: number; y: number; w: number; h: number; gapIn: number; screws: Screw[] }
export interface Opening { kind: 'door' | 'window'; x: number; y: number; w: number; h: number }
/** One piece of lumber in the wall frame, as a rectangle seen from the room (inches). */
export interface Member { kind: 'stud' | 'king' | 'jack' | 'header' | 'cripple' | 'plate'; x: number; y: number; w: number; h: number }
export interface CutListEntry { label: string; writtenIn: number; trueIn: number; stars: number; cut?: Record<string, unknown> }
export interface Wall {
  id: string;
  widthIn: number;
  heightIn: number;
  /** centres of studs that run the full height (commons and kings): where screws can bite */
  studs: number[];
  openings: Opening[];
  members: Member[];
  sheets: Sheet[];
  /** measurements written on Khelil's clipboard; later steps cut to what was written, not the truth */
  cutList: CutListEntry[];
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

export const STUD_T = 1.5;
export const PLATE_T = 1.5;
export const HEADER_H = 9.25; // doubled 2x10

/**
 * Frame a wall the way a carpenter would: common studs 16 in on centre, and around each opening
 * a king stud and a jack stud on each side, a header across, and short cripples above it.
 * The opening's x/w are the rough opening between the jack faces.
 */
export function frameWall(widthIn: number, heightIn: number, spacingIn = 16, openings: Opening[] = []) {
  const members: Member[] = [];
  const studH = heightIn - PLATE_T * 3; // one bottom plate, a doubled top plate
  const blocked = openings.map((o) => ({ from: o.x - 2 * STUD_T, to: o.x + o.w + 2 * STUD_T, o }));
  const commons = studLayout(widthIn, spacingIn).filter((x) => !blocked.some((b) => x + STUD_T / 2 > b.from && x - STUD_T / 2 < b.to));
  const studs = [...commons];
  for (const x of commons) members.push({ kind: 'stud', x: x - STUD_T / 2, y: PLATE_T, w: STUD_T, h: studH });
  for (const { o, from, to } of blocked) {
    const top = o.y + o.h;
    members.push({ kind: 'king', x: from, y: PLATE_T, w: STUD_T, h: studH }, { kind: 'king', x: to - STUD_T, y: PLATE_T, w: STUD_T, h: studH });
    members.push({ kind: 'jack', x: o.x - STUD_T, y: PLATE_T, w: STUD_T, h: top - PLATE_T }, { kind: 'jack', x: o.x + o.w, y: PLATE_T, w: STUD_T, h: top - PLATE_T });
    members.push({ kind: 'header', x: o.x - STUD_T, y: top, w: o.w + 2 * STUD_T, h: HEADER_H });
    const crTop = heightIn - PLATE_T * 2, crBottom = top + HEADER_H;
    if (crTop - crBottom > 0.5) for (const x of studLayout(widthIn, spacingIn)) if (x - STUD_T / 2 > o.x - STUD_T && x + STUD_T / 2 < o.x + o.w + STUD_T) members.push({ kind: 'cripple', x: x - STUD_T / 2, y: crBottom, w: STUD_T, h: crTop - crBottom });
    studs.push(from + STUD_T / 2, to - STUD_T / 2);
  }
  // bottom plate is cut out at doors
  const doorCuts = openings.filter((o) => o.kind === 'door').sort((a, b) => a.x - b.x);
  let px = 0;
  for (const d of doorCuts) { members.push({ kind: 'plate', x: px, y: 0, w: d.x - px, h: PLATE_T }); px = d.x + d.w; }
  members.push({ kind: 'plate', x: px, y: 0, w: widthIn - px, h: PLATE_T });
  members.push({ kind: 'plate', x: 0, y: heightIn - PLATE_T * 2, w: widthIn, h: PLATE_T * 2 });
  studs.sort((a, b) => a - b);
  return { studs, members };
}

export function makeWall(id: string, widthIn: number, heightIn: number, spacingIn = 16, openings: Opening[] = []): Wall {
  const { studs, members } = frameWall(widthIn, heightIn, spacingIn, openings);
  return { id, widthIn, heightIn, studs, openings, members, sheets: [], cutList: [], stage: 'framed' };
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

/** What is behind a point of the wall, as seen from the room: used to draw the magnified tape view. */
export function surfaceAt(wall: Wall, x: number, y: number): 'sheet' | 'wood' | 'opening' | 'cavity' | 'outside' {
  if (x < 0 || x > wall.widthIn) return 'outside';
  if (wall.sheets.some((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h)) return 'sheet';
  if (wall.members.some((m) => x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h)) return 'wood';
  if (wall.openings.some((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)) return 'opening';
  return 'cavity';
}

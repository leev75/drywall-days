import { describe, expect, it } from 'vitest';
import { hangSheet, makeWall, nearestStud, studLayout, studsUnder } from '../../src/systems/wallModel';

describe('stud layout', () => {
  it('puts studs 16 in on centre from the corner with corner studs at both ends', () => {
    const s = studLayout(100);
    expect(s[0]).toBe(0.75);
    expect(s[1]).toBe(16);
    expect(s[2]).toBe(32);
    expect(s[s.length - 1]).toBe(99.25);
  });
  it('lands a 4 ft sheet edge on a stud centre', () => {
    expect(studLayout(196.85)).toContain(48);
  });
});

describe('hanging', () => {
  it('moves the wall from framed to hung and finds the studs under the sheet', () => {
    const w = makeWall('w', 196.85, 96);
    const sh = hangSheet(w, { id: 's1', x: 0, y: 0, w: 48, h: 96, gapIn: 0.25 });
    expect(w.stage).toBe('hung');
    expect(studsUnder(w, sh)).toEqual([0.75, 16, 32, 48]);
  });
  it('finds the nearest stud', () => {
    expect(nearestStud([0.75, 16, 32], 17.2)).toEqual({ x: 16, dist: expect.closeTo(1.2, 5) });
  });
});

describe('framing around a doorway', () => {
  const door = { kind: 'door' as const, x: 76.625, y: 1.5, w: 38.5, h: 81 };
  const w = makeWall('w', 196.85, 96, 16, [door]);
  it('removes common studs inside the opening and adds kings and jacks', () => {
    expect(w.studs).toContain(64);
    expect(w.studs).not.toContain(80);
    expect(w.studs).not.toContain(96);
    expect(w.studs).toContain(128);
    expect(w.members.filter((m) => m.kind === 'king')).toHaveLength(2);
    const jacks = w.members.filter((m) => m.kind === 'jack');
    expect(jacks.map((j) => j.x)).toEqual([75.125, 115.125]);
  });
  it('puts a header on top of the jacks and cuts the bottom plate', () => {
    const h = w.members.find((m) => m.kind === 'header')!;
    expect(h.y).toBe(82.5);
    expect(h.w).toBe(41.5);
    const plates = w.members.filter((m) => m.kind === 'plate' && m.y === 0);
    expect(plates).toHaveLength(2);
    expect(plates[0].x + plates[0].w).toBe(76.625);
  });
});

describe('what is behind the tape', () => {
  it('tells sheet, wood, cavity and opening apart', async () => {
    const { surfaceAt } = await import('../../src/systems/wallModel');
    const w = makeWall('w', 196.85, 96, 16, [{ kind: 'door', x: 76.625, y: 1.5, w: 38.5, h: 81 }]);
    hangSheet(w, { id: 's', x: 0, y: 0, w: 48, h: 96, gapIn: 0 });
    expect(surfaceAt(w, 20, 48)).toBe('sheet');
    expect(surfaceAt(w, 64, 48)).toBe('wood');
    expect(surfaceAt(w, 56, 48)).toBe('cavity');
    expect(surfaceAt(w, 76, 48)).toBe('wood');
    expect(surfaceAt(w, 77, 48)).toBe('opening');
  });
});

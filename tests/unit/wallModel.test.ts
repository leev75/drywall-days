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

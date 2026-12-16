import { describe, expect, it } from 'vitest';
import { averageStars, classifyDepth, driveScrew, GOOD_MAX, GOOD_MIN, headOffsetIn, taskGrade } from '../../src/systems/scoring';
import { hangSheet, makeWall } from '../../src/systems/wallModel';

const setup = () => { const w = makeWall('w', 196.85, 96); const s = hangSheet(w, { id: 's', x: 0, y: 0, w: 48, h: 96, gapIn: 0 }); return { w, s }; };

describe('screw depth', () => {
  it('classifies the meter into proud, good and torn', () => {
    expect(classifyDepth(0.3)).toBe('proud');
    expect(classifyDepth((GOOD_MIN + GOOD_MAX) / 2)).toBe('good');
    expect(classifyDepth(0.95)).toBe('torn');
  });
  it('head sticks out before the green band, sits just below inside it, sinks deep after', () => {
    expect(headOffsetIn(0.2)).toBeGreaterThan(0.1);
    expect(headOffsetIn(0.7)).toBeLessThanOrEqual(0);
    expect(headOffsetIn(0.7)).toBeGreaterThan(-0.06);
    expect(headOffsetIn(1)).toBeLessThan(-0.15);
  });
});

describe('driving screws', () => {
  it('gives 3 stars for a good depth right on the stud line', () => {
    const { w, s } = setup();
    expect(driveScrew(w, s, 16.1, 40, 0.7)).toMatchObject({ ok: true, depth: 'good', stars: 3 });
  });
  it('gives 2 stars for good depth a little off the line', () => {
    const { w, s } = setup();
    expect(driveScrew(w, s, 16.7, 40, 0.7)).toMatchObject({ ok: true, stars: 2 });
  });
  it('refuses a screw that misses the stud', () => {
    const { w, s } = setup();
    expect(driveScrew(w, s, 24, 40, 0.7)).toEqual({ ok: false, reason: 'missed-stud' });
    expect(s.screws).toHaveLength(0);
  });
  it('refuses screws closer than 4 in to another', () => {
    const { w, s } = setup();
    driveScrew(w, s, 16, 40, 0.7);
    expect(driveScrew(w, s, 16, 42, 0.7)).toEqual({ ok: false, reason: 'too-close' });
  });
  it('ignores a quick tap', () => {
    const { w, s } = setup();
    expect(driveScrew(w, s, 16, 40, 0.05)).toEqual({ ok: false, reason: 'tap' });
  });
  it('averages stars and grades the task', () => {
    const { w, s } = setup();
    driveScrew(w, s, 16, 10, 0.7); driveScrew(w, s, 16, 30, 0.3);
    expect(averageStars(s)).toBe(2);
    expect(taskGrade(2)).toBe(2);
    expect(taskGrade(2.8)).toBe(3);
    expect(taskGrade(1.2)).toBe(1);
  });
});

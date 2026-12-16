import { describe, expect, it } from 'vitest';
import {
  backCutClean, checkStock, cutScore, cutSizeFor, depthLabel, edgeState, keepOffcut, lineMiss, lineV, pieceWidth,
  raspLoss, raspNeed, snap16, snapResult, speedZone, starsForError, strokeStats, type Sample,
} from '../../src/systems/cut';

const line = { u1: 0, v1: 28.375, u2: 96, v2: 28.375 };
/** A straight pull along the line at a given speed (in/s), with an optional offset. */
function pull(speed: number, off = 0, from = 0, to = 96): Sample[] {
  const s: Sample[] = []; const dt = 1 / 60;
  for (let t = 0, u = from; u <= to; t += dt, u += speed * dt) s.push({ t, u, v: 28.375 + off });
  return s;
}

describe('cutting rules', () => {
  it('cuts a quarter inch under the measurement', () => {
    expect(cutSizeFor(28.625)).toBe(28.375);
    expect(snap16(28.38)).toBe(28.375);
  });
  it('grades errors by sixteenths', () => {
    expect(starsForError(1 / 16)).toBe(3); expect(starsForError(0.1)).toBe(2); expect(starsForError(0.2)).toBe(1); expect(starsForError(0.4)).toBe(0);
  });
  it('rejects stock that is too short and counts waste', () => {
    expect(checkStock({ id: 'off', lengthIn: 36, widthIn: 48 }, { lengthIn: 96, widthIn: 28.375 }).fits).toBe(false);
    const ok = checkStock({ id: 'full', lengthIn: 96, widthIn: 48 }, { lengthIn: 96, widthIn: 28.375 });
    expect(ok.fits).toBe(true); expect(ok.wasteSqIn).toBeCloseTo(96 * 19.625);
    expect(keepOffcut(19.625, 96)).toBe(true); expect(keepOffcut(6, 96)).toBe(false);
  });
  it('measures how far a crooked chalk line misses the marks', () => {
    const l = { u1: 2, v1: 28.375, u2: 94, v2: 28.5 };
    expect(lineV(l, 48)).toBeCloseTo(28.4375);
    const [a, b] = lineMiss(l, [{ u: 2, v: 28.375 }, { u: 94, v: 28.375 }]);
    expect(a).toBe(0); expect(b).toBeCloseTo(0.125);
  });
  it('a steady single stroke covers the line and cuts deep', () => {
    const st = strokeStats([pull(20)], line);
    expect(st.coverage).toBeGreaterThan(0.98); expect(depthLabel(st.depth)).toBe('deep'); expect(st.maxOff).toBe(0);
    expect(speedZone(st.speed)).toBe('good'); expect(snapResult(st.depth)).toBe('clean');
  });
  it('a rushed stroke is shallow and snaps badly', () => {
    const st = strokeStats([pull(70)], line);
    expect(speedZone(st.speed)).toBe('fast'); expect(st.depth).toBeLessThan(0.75); expect(snapResult(st.depth)).not.toBe('clean');
  });
  it('a stroke that stops halfway leaves the rest uncut', () => {
    expect(strokeStats([pull(20, 0, 0, 48)], line).coverage).toBeLessThan(0.55);
    expect(strokeStats([pull(20, 0, 0, 48), pull(20, 0, 47, 96)], line).coverage).toBeGreaterThan(0.98);
  });
  it('back-cut and rasp rules', () => {
    expect(backCutClean(0.95, 0.3)).toBe(true); expect(backCutClean(0.6, 0.3)).toBe(false);
    expect(edgeState(0.5, 1)).toBe('rough'); expect(edgeState(1.1, 1)).toBe('smooth'); expect(edgeState(2, 1)).toBe('over');
    expect(raspNeed('bulge')).toBeGreaterThan(raspNeed('clean')); expect(raspLoss(1.25, 1)).toBe(0); expect(raspLoss(1.75, 1)).toBeCloseTo(1 / 16);
  });
  it('finished width follows the line, the knife and the rasp', () => {
    expect(pieceWidth(line, 0.05, 0)).toBeCloseTo(28.425); expect(pieceWidth(line, 0, 1 / 16)).toBeCloseTo(28.3125);
  });
  it('weights the whole cut like the task guide', () => {
    const best = cutScore({ sizeErr: 0.02, maxOff: 0.03, strokes: 1, snap: 'clean', backCutTorn: false, edge: 'smooth', usedRightStock: true });
    expect(best.stars).toBe(3); expect(best.total).toBeCloseTo(1);
    const sloppy = cutScore({ sizeErr: 0.2, maxOff: 0.2, strokes: 2, snap: 'bulge', backCutTorn: true, edge: 'rough', usedRightStock: false });
    expect(sloppy.stars).toBe(1);
    expect(cutScore({ sizeErr: 0.02, maxOff: 0.03, strokes: 1, snap: 'broken', backCutTorn: false, edge: 'smooth', usedRightStock: true }).stars).toBe(0);
  });
});

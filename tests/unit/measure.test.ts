import { describe, expect, it } from 'vitest';
import { formatInches, gradeMeasurement, parseInches } from '../../src/systems/measure';

describe('reading what the player wrote', () => {
  it('understands tape-style numbers', () => {
    expect(parseInches('28 5/8')).toBe(28.625);
    expect(parseInches('28-5/8')).toBe(28.625);
    expect(parseInches('28.625')).toBe(28.625);
    expect(parseInches('28 5/8 in')).toBe(28.625);
    expect(parseInches('28"')).toBe(28);
    expect(parseInches('3/4')).toBe(0.75);
  });
  it('rejects nonsense', () => {
    expect(parseInches('')).toBeNull();
    expect(parseInches('abc')).toBeNull();
    expect(parseInches('5/0')).toBeNull();
  });
});

describe('formatting', () => {
  it('writes inches like a tape', () => {
    expect(formatInches(28.625)).toBe('28 5/8');
    expect(formatInches(16)).toBe('16');
    expect(formatInches(0.5)).toBe('1/2');
    expect(formatInches(12.0625)).toBe('12 1/16');
  });
});

describe('grading', () => {
  it('gives 3 stars within 1/8 inch, fewer as it gets worse, and asks to redo past 1/2 inch', () => {
    expect(gradeMeasurement(28.625, 28.625).stars).toBe(3);
    expect(gradeMeasurement(28.625, 28.5).stars).toBe(3);
    expect(gradeMeasurement(28.625, 28.875).stars).toBe(2);
    expect(gradeMeasurement(28.625, 29).stars).toBe(1);
    expect(gradeMeasurement(28.625, 30)).toMatchObject({ stars: 0, verdict: 'redo' });
  });
});

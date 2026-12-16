// Measuring rules: drywallers read a tape to the nearest 1/8 inch and write it on the cut list.

/** Turn what the player typed into inches. Accepts "28 5/8", "28-5/8", "28.625", "28 5/8 in", "28\"". */
export function parseInches(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/(in(ches)?|["”])\s*$/, '').trim().replace(/-/g, ' ');
  if (!t) return null;
  const mixed = t.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) { const d = +mixed[3]; return d ? +mixed[1] + +mixed[2] / d : null; }
  const frac = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) { const d = +frac[2]; return d ? +frac[1] / d : null; }
  if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  return null;
}

/** Inches as a tape shows them, rounded to the nearest 1/16: 28.625 -> "28 5/8". */
export function formatInches(x: number): string {
  const sixteenths = Math.round(x * 16);
  const whole = Math.floor(sixteenths / 16); let num = sixteenths % 16, den = 16;
  if (!num) return `${whole}`;
  while (num % 2 === 0) { num /= 2; den /= 2; }
  return whole ? `${whole} ${num}/${den}` : `${num}/${den}`;
}

export type MeasureResult = { stars: 0 | 1 | 2 | 3; error: number; verdict: 'spot-on' | 'close' | 'rough' | 'redo' };

/** Grade a written measurement against the true size. Within 1/8 in is a pro measurement. */
export function gradeMeasurement(trueIn: number, writtenIn: number): MeasureResult {
  const error = Math.abs(writtenIn - trueIn);
  if (error <= 1 / 8 + 1e-9) return { stars: 3, error, verdict: 'spot-on' };
  if (error <= 1 / 4 + 1e-9) return { stars: 2, error, verdict: 'close' };
  if (error <= 1 / 2 + 1e-9) return { stars: 1, error, verdict: 'rough' };
  return { stars: 0, error, verdict: 'redo' };
}

import { expect, it } from 'vitest';
import { GameClock } from '../../src/systems/clock';

it('runs from 7:00 and reports overtime after 17:00', () => {
  const c = new GameClock();
  expect(c.label()).toBe('7:00');
  c.tick(90);
  expect(c.label()).toBe('8:30');
  c.tick(600);
  expect(c.overtime).toBe(true);
});

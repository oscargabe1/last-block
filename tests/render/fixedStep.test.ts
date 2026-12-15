import { describe, expect, it } from 'vitest';
import { FixedStepper } from '../../src/render/fixedStep';

describe('FixedStepper', () => {
  it('convierte frames variables en ticks de 50 ms y deja el resto como alpha', () => {
    const s = new FixedStepper(0.05, 5);
    expect(s.advance(16)).toBe(0);
    expect(s.alpha).toBeCloseTo(0.32);
    expect(s.advance(40)).toBe(1);
    expect(s.alpha).toBeCloseTo(0.12);
    expect(s.advance(100)).toBe(2);
  });

  it('limita los ticks por frame tras una pausa larga', () => {
    const s = new FixedStepper(0.05, 5);
    expect(s.advance(5000)).toBe(5);
    expect(s.alpha).toBe(0);
  });
});

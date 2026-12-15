import { describe, expect, it } from 'vitest';
import { hasClearWalk, hasLineOfSight } from '../../src/sim/grid/los';
import { asciiMap } from './helpers';

describe('línea de visión', () => {
  const { grid } = asciiMap(['.......', '...#...', '...#...', '...d...', '.......']);

  it('es libre en campo abierto', () => {
    expect(hasLineOfSight(grid, { x: 0, y: 0 }, { x: 6, y: 0 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 0, y: 4 }, { x: 6, y: 4 })).toBe(true);
  });

  it('un muro la bloquea', () => {
    expect(hasLineOfSight(grid, { x: 0, y: 1 }, { x: 6, y: 1 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 1, y: 2 }, { x: 5, y: 1 })).toBe(false);
  });

  it('una puerta abierta no la bloquea', () => {
    expect(hasLineOfSight(grid, { x: 0, y: 3 }, { x: 6, y: 3 })).toBe(true);
  });

  it('es simétrica', () => {
    const a = { x: 0.3, y: 2.2 };
    const b = { x: 6.1, y: 0.4 };
    expect(hasLineOfSight(grid, a, b)).toBe(hasLineOfSight(grid, b, a));
  });

  it('no se ve a través de una esquina diagonal entre dos muros', () => {
    const g = asciiMap(['.#', '#.']).grid;
    expect(hasLineOfSight(g, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(false);
    expect(hasClearWalk(g, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(false);
  });
});

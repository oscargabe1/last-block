import { describe, expect, it } from 'vitest';
import { findPath } from '../../src/sim/grid/astar';
import { asciiMap, openMap } from './helpers';

describe('A*', () => {
  it('va en línea recta en campo abierto', () => {
    const { grid } = openMap(10, 10);
    const path = findPath(grid, { x: 0, y: 0 }, { x: 5, y: 0 });
    expect(path).toHaveLength(5);
    expect(path?.at(-1)).toEqual({ x: 5, y: 0 });
  });

  it('rodea un muro', () => {
    const { grid } = asciiMap(['.....', '.###.', '..#..', '..#..', '.....']);
    const path = findPath(grid, { x: 0, y: 2 }, { x: 4, y: 2 });
    expect(path).not.toBeNull();
    for (const p of path ?? []) expect(grid.isWalkable(p.x, p.y)).toBe(true);
    expect(path?.at(-1)).toEqual({ x: 4, y: 2 });
  });

  it('no corta esquinas de muros en diagonal', () => {
    const { grid } = asciiMap(['.#', '..']);
    // De (0,0) a (1,1) en diagonal cortaría la esquina de (1,0).
    const path = findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 });
    expect(path).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it('devuelve null si no hay camino o la meta es muro', () => {
    const { grid } = asciiMap(['..#..', '..#..', '..#..']);
    expect(findPath(grid, { x: 0, y: 0 }, { x: 4, y: 0 })).toBeNull();
    expect(findPath(grid, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
  });

  it('pasa por puertas', () => {
    const { grid } = asciiMap(['.....', '##d##', '.....']);
    const path = findPath(grid, { x: 0, y: 0 }, { x: 0, y: 2 });
    expect(path?.some((p) => p.x === 2 && p.y === 1)).toBe(true);
  });

  it('el costo extra cerca de zombies desvía la ruta', () => {
    const { grid } = openMap(9, 7);
    const zombie = { x: 4, y: 3 };
    const extraCost = (x: number, y: number) =>
      Math.hypot(x - zombie.x, y - zombie.y) <= 2 ? 20 : 0;
    const direct = findPath(grid, { x: 0, y: 3 }, { x: 8, y: 3 });
    const avoiding = findPath(grid, { x: 0, y: 3 }, { x: 8, y: 3 }, { extraCost });
    expect(direct?.some((p) => p.x === 4 && p.y === 3)).toBe(true);
    for (const p of avoiding ?? []) {
      expect(Math.hypot(p.x - zombie.x, p.y - zombie.y)).toBeGreaterThan(2);
    }
  });
});

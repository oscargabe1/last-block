import { describe, expect, it } from 'vitest';
import testMapDef from '../../src/data/testMap.json';
import { Grid } from '../../src/sim/grid/Grid';
import { buildTestMap } from '../../src/sim/grid/testMap';

describe('mapa de prueba', () => {
  const grid = buildTestMap(testMapDef);

  it('mide 48×48', () => {
    expect(grid.width).toBe(48);
    expect(grid.height).toBe(48);
  });

  it('tiene calle en los cuatro bordes y banqueta después', () => {
    for (let i = 0; i < 48; i++) {
      expect(grid.get(i, 0)).toBe('street');
      expect(grid.get(i, 47)).toBe('street');
      expect(grid.get(0, i)).toBe('street');
      expect(grid.get(47, i)).toBe('street');
    }
    expect(grid.get(4, 24)).toBe('sidewalk');
    expect(grid.get(5, 24)).toBe('sidewalk');
    expect(grid.get(6, 24)).toBe('grass');
  });

  it('tiene 4 casas como bloques de muro que bloquean el paso', () => {
    expect(testMapDef.houses).toHaveLength(4);
    for (const h of testMapDef.houses) {
      expect(grid.get(h.x, h.y)).toBe('wall');
      expect(grid.get(h.x + h.w - 1, h.y + h.h - 1)).toBe('wall');
      expect(grid.isBlocked(h.x, h.y)).toBe(true);
    }
    const walls = countKind(grid, 'wall');
    expect(walls).toBe(testMapDef.houses.reduce((n, h) => n + h.w * h.h, 0));
  });

  it('fuera de la grilla cuenta como bloqueado', () => {
    expect(grid.isBlocked(-1, 0)).toBe(true);
    expect(grid.isBlocked(48, 10)).toBe(true);
    expect(() => grid.get(48, 0)).toThrow(RangeError);
  });
});

function countKind(grid: Grid, kind: string): number {
  let n = 0;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) if (grid.get(x, y) === kind) n++;
  return n;
}

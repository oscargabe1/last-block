import { describe, expect, it } from 'vitest';
import testMapDef from '../../src/data/testMap.json';
import { findPath } from '../../src/sim/grid/astar';
import { buildTestMap } from '../../src/sim/grid/testMap';

describe('mapa de prueba', () => {
  const { grid, houses } = buildTestMap(testMapDef);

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

  it('tiene 4 casas huecas con muros, puertas e interior', () => {
    expect(houses).toHaveLength(4);
    for (const h of houses) {
      const { x, y, w } = h.rect;
      expect(grid.get(x, y)).toBe('wall');
      expect(grid.get(x + w - 1, y)).toBe('wall');
      expect(h.interior.length).toBeGreaterThan(10);
      for (const t of h.interior) {
        expect(grid.get(t.x, t.y)).toBe('floor');
        expect(grid.buildingAt(t.x, t.y)).toBe(h.id);
      }
      for (const d of h.doors) {
        expect(grid.get(d.x, d.y)).toBe('door');
        expect(grid.isWalkable(d.x, d.y)).toBe(true);
      }
    }
  });

  it('todo el interior de cada casa es alcanzable desde la calle', () => {
    for (const h of houses) {
      for (const t of h.interior) {
        expect(findPath(grid, { x: 0, y: 0 }, t), `casa ${h.id} tile ${t.x},${t.y}`).not.toBeNull();
      }
    }
  });

  it('fuera de la grilla cuenta como bloqueado', () => {
    expect(grid.isBlocked(-1, 0)).toBe(true);
    expect(grid.isBlocked(48, 10)).toBe(true);
    expect(() => grid.get(48, 0)).toThrow(RangeError);
  });
});

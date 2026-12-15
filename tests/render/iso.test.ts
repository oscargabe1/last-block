import { describe, expect, it } from 'vitest';
import {
  depthFor,
  mapScreenBounds,
  screenToTile,
  screenToTileIndex,
  TILE_H,
  TILE_W,
  tileToScreen,
} from '../../src/render/iso';

describe('iso', () => {
  it('usa tile 64×32 (2:1)', () => {
    expect(TILE_W).toBe(64);
    expect(TILE_H).toBe(32);
  });

  it('tileToScreen ubica el origen y los ejes', () => {
    expect(tileToScreen(0, 0)).toEqual({ x: 0, y: 0 });
    expect(tileToScreen(1, 0)).toEqual({ x: 32, y: 16 });
    expect(tileToScreen(0, 1)).toEqual({ x: -32, y: 16 });
    expect(tileToScreen(1, 1)).toEqual({ x: 0, y: 32 });
  });

  it('screenToTile es inversa de tileToScreen', () => {
    for (const [x, y] of [
      [0, 0],
      [47, 47],
      [12.5, 3.25],
      [-3, 8],
    ] as const) {
      const s = tileToScreen(x, y);
      const t = screenToTile(s.x, s.y);
      expect(t.x).toBeCloseTo(x);
      expect(t.y).toBeCloseTo(y);
    }
  });

  it('screenToTileIndex devuelve el tile que contiene el punto', () => {
    const c = tileToScreen(5, 7);
    expect(screenToTileIndex(c.x, c.y)).toEqual({ x: 5, y: 7 });
    // Cerca de las esquinas del rombo, sigue dentro del mismo tile.
    expect(screenToTileIndex(c.x + 30, c.y)).toEqual({ x: 5, y: 7 });
    expect(screenToTileIndex(c.x, c.y - 15)).toEqual({ x: 5, y: 7 });
    // Pasando la esquina derecha entra al tile vecino (x+1, y-1).
    expect(screenToTileIndex(c.x + 34, c.y)).toEqual({ x: 6, y: 6 });
  });

  it('depthFor = x + y + offset: lo de abajo en pantalla se dibuja encima', () => {
    expect(depthFor(3, 4)).toBe(7);
    expect(depthFor(3, 4, 0.5)).toBe(7.5);
    expect(depthFor(5, 5)).toBeGreaterThan(depthFor(5, 4));
  });

  it('mapScreenBounds envuelve el rombo del mapa', () => {
    const b = mapScreenBounds(48, 48, 32);
    expect(b.x).toBe(-48 * 32);
    expect(b.width).toBe(48 * 64);
    expect(b.y).toBe(-16 - 32);
    expect(b.height).toBe(48 * 32 + 32);
  });
});

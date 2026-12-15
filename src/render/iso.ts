import renderConfig from '../data/render.json';

/**
 * Conversión entre coordenadas de tile (grilla ortogonal de la simulación) y pantalla
 * isométrica 2:1. Las coordenadas enteras (x, y) son el centro del tile.
 * Módulo puro (sin Phaser) para poder testearlo.
 */
export const TILE_W = renderConfig.tileWidth;
export const TILE_H = renderConfig.tileHeight;
const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;

export interface Point {
  x: number;
  y: number;
}

export function tileToScreen(tx: number, ty: number): Point {
  return { x: (tx - ty) * HALF_W, y: (tx + ty) * HALF_H };
}

/** Inversa exacta de tileToScreen; devuelve coordenadas de tile continuas. */
export function screenToTile(sx: number, sy: number): Point {
  const a = sx / HALF_W;
  const b = sy / HALF_H;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Tile (entero) que contiene el punto de pantalla. */
export function screenToTileIndex(sx: number, sy: number): Point {
  const t = screenToTile(sx, sy);
  return { x: Math.round(t.x), y: Math.round(t.y) };
}

/** Profundidad de dibujo: depth = x + y (+ offset por altura / tipo de objeto). */
export function depthFor(tx: number, ty: number, offset = 0): number {
  return tx + ty + offset;
}

/** Rectángulo de pantalla que contiene un mapa de width×height tiles (más altura de muros). */
export function mapScreenBounds(
  width: number,
  height: number,
  wallHeight = 0,
): { x: number; y: number; width: number; height: number } {
  const left = tileToScreen(0, height - 1).x - HALF_W;
  const right = tileToScreen(width - 1, 0).x + HALF_W;
  const top = tileToScreen(0, 0).y - HALF_H - wallHeight;
  const bottom = tileToScreen(width - 1, height - 1).y + HALF_H;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

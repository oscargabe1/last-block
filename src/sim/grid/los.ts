import type { Vec } from '../math';
import type { Grid } from './Grid';

/**
 * Recorre (DDA de Amanatides–Woo) todos los tiles que cruza el segmento a→b en coordenadas
 * continuas, donde los enteros son centros de tile. Llama a visit con cada tile, incluido el
 * inicial; si visit devuelve false se detiene y la función devuelve false.
 */
export function traverse(a: Vec, b: Vec, visit: (x: number, y: number) => boolean): boolean {
  // Pasar a un espacio donde los tiles ocupan [i, i+1).
  const ax = a.x + 0.5;
  const ay = a.y + 0.5;
  const bx = b.x + 0.5;
  const by = b.y + 0.5;
  let x = Math.floor(ax);
  let y = Math.floor(ay);
  const endX = Math.floor(bx);
  const endY = Math.floor(by);
  const dx = bx - ax;
  const dy = by - ay;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = stepX > 0 ? (x + 1 - ax) * tDeltaX : stepX < 0 ? (ax - x) * tDeltaX : Infinity;
  let tMaxY = stepY > 0 ? (y + 1 - ay) * tDeltaY : stepY < 0 ? (ay - y) * tDeltaY : Infinity;

  if (!visit(x, y)) return false;
  let guard = Math.abs(endX - x) + Math.abs(endY - y) + 2;
  while ((x !== endX || y !== endY) && guard-- > 0) {
    if (tMaxX < tMaxY) {
      tMaxX += tDeltaX;
      x += stepX;
    } else if (tMaxY < tMaxX) {
      tMaxY += tDeltaY;
      y += stepY;
    } else {
      // Pasa justo por una esquina: revisar ambos vecinos (supercover, conservador).
      if (!visit(x + stepX, y) || !visit(x, y + stepY)) return false;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
      x += stepX;
      y += stepY;
    }
    if (!visit(x, y)) return false;
  }
  return true;
}

/** Línea de visión entre dos puntos: ningún tile intermedio bloquea la visión. */
export function hasLineOfSight(grid: Grid, a: Vec, b: Vec): boolean {
  return traverse(a, b, (x, y) => !grid.blocksVision(x, y));
}

/** Se puede caminar en línea recta entre a y b sin pisar tiles bloqueados. */
export function hasClearWalk(
  grid: Grid,
  a: Vec,
  b: Vec,
  canEnter: (x: number, y: number) => boolean = (x, y) => grid.isWalkable(x, y),
): boolean {
  return traverse(a, b, canEnter);
}

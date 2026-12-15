import type { Grid } from './grid/Grid';
import type { Vec } from './math';

export interface Mover {
  pos: Vec;
  facing: number;
  path: Vec[];
}

/**
 * Avanza a lo largo de path (centros de tile) hasta `speed * dt` tiles.
 * Consume los waypoints alcanzados. Devuelve la distancia recorrida.
 */
export function followPath(m: Mover, speed: number, dt: number): number {
  let budget = speed * dt;
  let moved = 0;
  while (budget > 0 && m.path.length > 0) {
    const wp = m.path[0] as Vec;
    const dx = wp.x - m.pos.x;
    const dy = wp.y - m.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) m.facing = Math.atan2(dy, dx);
    if (d <= budget) {
      m.pos.x = wp.x;
      m.pos.y = wp.y;
      budget -= d;
      moved += d;
      m.path.shift();
    } else {
      m.pos.x += (dx / d) * budget;
      m.pos.y += (dy / d) * budget;
      moved += budget;
      budget = 0;
    }
  }
  return moved;
}

/** Mueve en línea recta hacia target, sin entrar a tiles bloqueados. */
export function stepToward(m: Mover, grid: Grid, target: Vec, distance: number): number {
  const dx = target.x - m.pos.x;
  const dy = target.y - m.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return 0;
  m.facing = Math.atan2(dy, dx);
  const step = Math.min(d, distance);
  return tryMove(m, grid, (dx / d) * step, (dy / d) * step);
}

/** Desplaza si el destino es caminable (deslizando por eje si choca). */
export function tryMove(m: Mover, grid: Grid, dx: number, dy: number): number {
  const nx = m.pos.x + dx;
  const ny = m.pos.y + dy;
  if (grid.isWalkable(Math.round(nx), Math.round(ny))) {
    m.pos.x = nx;
    m.pos.y = ny;
    return Math.hypot(dx, dy);
  }
  if (grid.isWalkable(Math.round(nx), Math.round(m.pos.y))) {
    m.pos.x = nx;
    return Math.abs(dx);
  }
  if (grid.isWalkable(Math.round(m.pos.x), Math.round(ny))) {
    m.pos.y = ny;
    return Math.abs(dy);
  }
  return 0;
}

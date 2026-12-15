export interface Vec {
  x: number;
  y: number;
}

export const vec = (x: number, y: number): Vec => ({ x, y });

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function distSq(a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return dx * dx + dy * dy;
}

/** Ángulo (radianes) de a hacia b. */
export function angleTo(a: Vec, b: Vec): number {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Diferencia angular absoluta en [0, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d < -Math.PI) d += Math.PI * 2;
  if (d > Math.PI) d -= Math.PI * 2;
  return Math.abs(d);
}

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** Tile (entero) que contiene una posición continua. Los enteros son centros de tile. */
export function tileOf(p: Vec): Vec {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

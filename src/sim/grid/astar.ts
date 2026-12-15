import type { Vec } from '../math';
import type { Grid } from './Grid';

export interface PathOptions {
  /** Costo extra por entrar a un tile (p. ej. cerca de zombies). */
  extraCost?: (x: number, y: number) => number;
  /** Tiles transitables (por defecto grid.isWalkable). */
  walkable?: (x: number, y: number) => boolean;
  /** Límite de nodos expandidos, para acotar el costo por tick. */
  maxExpanded?: number;
}

const SQRT2 = Math.SQRT2;
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return dx + dy + (SQRT2 - 2) * Math.min(dx, dy);
}

/** Min-heap de índices de nodo, ordenado por f. */
class Heap {
  private readonly items: number[] = [];
  constructor(private readonly f: Float64Array) {}
  get size(): number {
    return this.items.length;
  }
  push(n: number): void {
    const a = this.items;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[a[p] as number]! <= this.f[n]!) break;
      a[i] = a[p] as number;
      i = p;
    }
    a[i] = n;
  }
  pop(): number {
    const a = this.items;
    const top = a[0] as number;
    const last = a.pop() as number;
    if (a.length > 0) {
      let i = 0;
      const len = a.length;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        let mv = this.f[last]!;
        if (l < len && this.f[a[l] as number]! < mv) {
          m = l;
          mv = this.f[a[l] as number]!;
        }
        if (r < len && this.f[a[r] as number]! < mv) m = r;
        if (m === i) break;
        a[i] = a[m] as number;
        i = m;
      }
      a[i] = last;
    }
    return top;
  }
}

/**
 * A* en 8 direcciones sobre la grilla, sin cortar esquinas de muros.
 * Devuelve la lista de tiles desde el siguiente al inicio hasta la meta (incluida),
 * [] si ya está en la meta, o null si no hay camino.
 */
export function findPath(grid: Grid, start: Vec, goal: Vec, opts: PathOptions = {}): Vec[] | null {
  const { width, height } = grid;
  const walk = opts.walkable ?? ((x: number, y: number) => grid.isWalkable(x, y));
  if (!walk(goal.x, goal.y) || !grid.inBounds(start.x, start.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [];

  const n = width * height;
  const g = new Float64Array(n).fill(Infinity);
  const f = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new Heap(f);
  const maxExpanded = opts.maxExpanded ?? n;

  const si = start.y * width + start.x;
  const gi = goal.y * width + goal.x;
  g[si] = 0;
  f[si] = octile(start.x, start.y, goal.x, goal.y);
  open.push(si);
  let expanded = 0;

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === gi) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (++expanded > maxExpanded) return null;

    const cx = cur % width;
    const cy = (cur - cx) / width;
    for (const [dx, dy, step] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walk(nx, ny)) continue;
      // Diagonal: ambos ortogonales deben ser libres (no se cortan esquinas).
      if (dx !== 0 && dy !== 0 && (!walk(cx + dx, cy) || !walk(cx, cy + dy))) continue;
      const ni = ny * width + nx;
      if (closed[ni]) continue;
      const cost = g[cur]! + step + (opts.extraCost?.(nx, ny) ?? 0);
      if (cost < g[ni]!) {
        g[ni] = cost;
        f[ni] = cost + octile(nx, ny, goal.x, goal.y);
        parent[ni] = cur;
        open.push(ni);
      }
    }
  }

  if (parent[gi] === -1) return null;
  const path: Vec[] = [];
  for (let i = gi; i !== si; i = parent[i]!) {
    const x = i % width;
    path.push({ x, y: (i - x) / width });
  }
  return path.reverse();
}

import mapData from '../../data/map.json';
import { dist, type Vec } from '../math';
import type { World } from '../World';
import type { Zombie } from '../zombies/Zombie';
import { barricadeBreakSeconds } from './barricade';

const M = mapData;

/** Multiplicador de tiempo con varios zombies juntos (misma curva que las barricadas: 1 / 0.7 / 0.4). */
export function crowdFactor(attackers: number): number {
  return barricadeBreakSeconds(attackers) / barricadeBreakSeconds(1);
}

function attackersOf(world: World, t: Vec): number {
  return world.zombies.filter((z: Zombie) => {
    if (z.state !== 'chase' && z.state !== 'investigate') return false;
    const next = z.path[0];
    return (
      next !== undefined && next.x === t.x && next.y === t.y && dist(z.pos, t) <= M.attackRadius
    );
  }).length;
}

/**
 * Puertas: se abren al pasar el personaje y él las cierra detrás; los zombies empujan una
 * puerta cerrada en 3 s (menos con varios) y queda abierta. Barricadas: 10 / 7 / 4 s.
 * Ventanas: un zombie la rompe en 4 s (ruido de radio 6) y queda abierta.
 */
export function updateObstacles(world: World, dt: number): void {
  const { grid } = world;
  const s = world.survivor;

  for (const d of grid.doors.values()) {
    const barricade = grid.barricadeAt(d.x, d.y);
    const sd = dist(s.pos, d);
    // El personaje abre al pasar (las barricadas propias las cruza sin quitarlas).
    if (s.alive && sd <= M.doorOpenDistance && !d.open && !barricade) {
      d.open = true;
      d.openedBy = 'survivor';
      d.closeTimer = 0;
      world.events.emit('doorOpened', { pos: { x: d.x, y: d.y }, by: 'survivor' });
    }
    // …y la cierra detrás si nadie está en el umbral.
    if (d.open && d.openedBy === 'survivor' && sd > M.doorCloseDistance) {
      d.closeTimer += dt;
      const blocked = world.zombies.some((z) => z.state !== 'dead' && dist(z.pos, d) < 0.8);
      if (d.closeTimer >= M.doorCloseDelaySeconds && !blocked) {
        d.open = false;
        d.openedBy = null;
        d.progress = 0;
      }
    }

    const n = attackersOf(world, d);
    if (n === 0) continue;
    if (barricade) {
      const before = barricade.hp;
      barricade.hp -= dt / barricadeBreakSeconds(n);
      if (Math.floor(before * 4) !== Math.floor(barricade.hp * 4)) {
        world.emitNoise({ pos: { x: d.x, y: d.y }, radius: 5, kind: 'barricade', sourceId: null });
      }
      if (barricade.hp <= 0) {
        grid.removeBarricade(d.x, d.y);
        d.open = true;
        d.openedBy = 'zombie';
        world.events.emit('barricadeBroken', {
          houseId: barricade.houseId,
          pos: { x: d.x, y: d.y },
        });
      }
    } else if (!d.open) {
      d.progress += dt / (M.doorPushSeconds * crowdFactor(n));
      if (d.progress >= 1) {
        d.open = true;
        d.openedBy = 'zombie';
        d.progress = 0;
        world.events.emit('doorOpened', { pos: { x: d.x, y: d.y }, by: 'zombie' });
      }
    }
  }

  for (const w of grid.windows.values()) {
    if (w.broken) continue;
    const n = attackersOf(world, w);
    if (n === 0) continue;
    w.progress += dt / (M.windowBreakSeconds * crowdFactor(n));
    if (w.progress >= 1) {
      w.broken = true;
      world.emitNoise({
        pos: { x: w.x, y: w.y },
        radius: M.windowBreakNoiseRadius,
        kind: 'barricade',
        sourceId: null,
      });
      world.events.emit('windowBroken', { houseId: w.houseId, pos: { x: w.x, y: w.y } });
    }
  }
}

import itemsData from '../../data/items.json';
import { dist, tileOf, type Vec } from '../math';
import type { World } from '../World';

const TH = itemsData.throwables;

export interface ThrownItem {
  kind: 'firecracker' | 'flare';
  pos: Vec;
  pulsesLeft: number;
  timer: number;
}

/** Zombies que persiguen al personaje cerca de él. */
export function chasersNear(world: World): number {
  const s = world.survivor;
  return world.zombies.filter(
    (z) => (z.state === 'chase' || z.state === 'lunge') && dist(z.pos, s.pos) <= TH.chaserRadius,
  ).length;
}

/**
 * Durante Huir o Esconderse, con 2+ zombies persiguiendo: lanza un petardo (o bengala)
 * a 6–8 tiles, del lado contrario a su ruta de escape, para desviar a los perseguidores.
 */
export function maybeThrowDistraction(world: World, escapeDir: number): boolean {
  const s = world.survivor;
  const ai = s.ai;
  if (ai.throwCooldown > 0) return false;
  const kind = s.inventory.firecracker > 0 ? 'firecracker' : s.inventory.flare > 0 ? 'flare' : null;
  if (!kind || chasersNear(world) < TH.minChasers) return false;

  // Probar direcciones alrededor de "detrás" de la ruta de escape.
  const back = escapeDir + Math.PI;
  for (const offset of [0, 0.5, -0.5, 1, -1]) {
    const a = back + offset;
    const d = world.rng.range(TH.throwMinDistance, TH.throwMaxDistance);
    const t = tileOf({ x: s.pos.x + Math.cos(a) * d, y: s.pos.y + Math.sin(a) * d });
    if (!world.grid.isWalkable(t.x, t.y)) continue;
    s.inventory[kind]--;
    s.stats.itemsUsed++;
    ai.throwCooldown = TH.cooldownSeconds;
    const cfg = TH[kind];
    world.thrown.push({ kind, pos: t, pulsesLeft: cfg.pulses, timer: 0 });
    world.events.emit('itemThrown', { item: kind, pos: t });
    return true;
  }
  return false;
}

/** Petardo: un estallido; bengala: atrae en pulsos durante 15 s. */
export function updateThrown(world: World, dt: number): void {
  for (const t of world.thrown) {
    t.timer -= dt;
    if (t.timer > 0 || t.pulsesLeft <= 0) continue;
    const cfg = TH[t.kind];
    world.emitNoise({
      pos: { ...t.pos },
      radius: cfg.noiseRadius,
      kind: 'distraction',
      sourceId: null,
    });
    t.pulsesLeft--;
    t.timer = cfg.pulseIntervalSeconds;
  }
  world.thrown = world.thrown.filter((t) => t.pulsesLeft > 0);
}

import { hasLineOfSight } from '../grid/los';
import { dist } from '../math';
import type { World } from '../World';
import type { Zombie } from '../zombies/Zombie';

/** Zombies que el personaje ve: dentro del radio de visión y con línea de visión. */
export function visibleZombies(world: World): Zombie[] {
  const s = world.survivor;
  const r = s.derived.visionRadius;
  return world.zombies.filter(
    (z) =>
      z.state !== 'dead' && dist(s.pos, z.pos) <= r && hasLineOfSight(world.grid, s.pos, z.pos),
  );
}

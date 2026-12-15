import aiData from '../../../data/ai.json';
import type { Directives } from '../../config';
import { dist } from '../../math';
import { isPanicking } from '../../rules/combat';
import type { World } from '../../World';
import type { Zombie } from '../../zombies/Zombie';
import { visibleZombies } from '../perception';

/** Lo que la IA percibe en este ciclo de decisión. */
export interface AiContext {
  world: World;
  visible: Zombie[];
  nearest: Zombie | null;
  nearestDist: number;
  /** Visibles que lo persiguen (ya lo vieron). */
  aware: Zombie[];
  panic: boolean;
  /** Directivas efectivas (Impulsivo puede forzar agresividad). */
  directives: Directives;
  /** Zombies conocidos (vistos hace poco) a menos de r. */
  knownWithin: (r: number) => number;
}

export function buildContext(world: World): AiContext {
  const s = world.survivor;
  const visible = visibleZombies(world);
  let nearest: Zombie | null = null;
  let nearestDist = Infinity;
  for (const z of visible) {
    const d = dist(z.pos, s.pos);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = z;
    }
  }
  const aware = visible.filter(
    (z) => (z.state === 'chase' || z.state === 'lunge') && z.seesSurvivor,
  );
  const directives = { ...s.directives };
  if (s.ai.impulseTimer > 0) {
    directives.aggression = 100;
    directives.weaponsUse = 100;
  }
  const knownWithin = (r: number) => {
    let n = 0;
    for (const { pos, time } of s.ai.lastSeen.values()) {
      if (world.time - time <= aiData.hunt.memorySeconds && dist(pos, s.pos) <= r) n++;
    }
    return n;
  };
  return {
    world,
    visible,
    nearest,
    nearestDist,
    aware,
    panic: isPanicking(world),
    directives,
    knownWithin,
  };
}

import { distSq } from '../math';
import type { World } from '../World';
import { investigate } from '../zombies/zombieAi';

/**
 * Reparte los ruidos en cola a los zombies dentro del radio.
 * - Gemido (contagio): solo pone a investigar a zombies que deambulan.
 * - Distracción (petardo, bengala): también desvía a los que persiguen sin ver al personaje.
 * - El resto (pasos, disparos, rastro, forcejeo…): pone a investigar a quien deambula o investiga.
 */
export function deliverNoises(world: World): void {
  const noises = world.noiseQueue;
  if (noises.length === 0) return;
  world.noiseQueue = [];
  for (const n of noises) {
    const r2 = n.radius * n.radius;
    for (const z of world.zombies) {
      if (z.id === n.sourceId) continue;
      if (distSq(z.pos, n.pos) > r2) continue;
      if (n.kind === 'moan') {
        if (z.state === 'wander') investigate(world, z, n.pos);
      } else if (n.kind === 'distraction') {
        const chasingBlind = z.state === 'chase' && !z.seesSurvivor;
        if (z.state === 'wander' || z.state === 'investigate' || chasingBlind) {
          if (chasingBlind) z.state = 'wander';
          investigate(world, z, n.pos);
        }
      } else if (z.state === 'wander' || z.state === 'investigate') {
        investigate(world, z, n.pos);
      }
    }
  }
}

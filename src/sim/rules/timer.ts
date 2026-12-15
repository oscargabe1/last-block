import type { World } from '../World';
import { MATCH_DURATION } from '../World';

/** Fin de partida por tiempo: sobrevivir los 5:00. */
export function updateTimer(world: World): void {
  if (!world.outcome && world.time >= MATCH_DURATION - 1e-9) world.end('survived');
}

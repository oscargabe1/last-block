import survivorData from '../../data/survivor.json';
import zombieData from '../../data/zombies.json';
import { hasLineOfSight } from '../grid/los';
import { angleDiff, angleTo, degToRad, dist } from '../math';
import { zombieVisionFactor } from '../rules/interventions';
import type { World } from '../World';
import type { Zombie } from './Zombie';

const HALF_CONE = degToRad(zombieData.visionConeDeg / 2);
const FLASHLIGHT_HALF = degToRad(survivorData.perception.flashlightHalfAngleDeg);

/**
 * El personaje está iluminado para este zombie: la linterna apunta hacia él, o está bajo
 * un poste de luz o junto a un fuego.
 */
export function isLitFor(world: World, z: Zombie): boolean {
  const s = world.survivor;
  if (isUnderLight(world, s.pos)) return true;
  return (
    dist(s.pos, z.pos) <= survivorData.perception.flashlightRange &&
    angleDiff(s.facing, angleTo(s.pos, z.pos)) <= FLASHLIGHT_HALF
  );
}

/** Bajo un poste de luz o junto a un auto en llamas. */
export function isUnderLight(world: World, p: { x: number; y: number }): boolean {
  return world.lights.some((l) => dist(l.pos, p) <= l.radius);
}

/** Rango de visión actual del zombie hacia el personaje (4 tiles, 7 si está iluminado). */
export function zombieVisionRange(world: World, z: Zombie): number {
  const base = isLitFor(world, z) ? zombieData.visionRangeLit : zombieData.visionRange;
  return base * zombieVisionFactor(world);
}

/** Cono de 120°, rango 4/7 y línea de visión. */
export function zombieCanSeeSurvivor(world: World, z: Zombie): boolean {
  const s = world.survivor;
  if (!s.alive || s.hidden) return false;
  const d = dist(z.pos, s.pos);
  if (d > zombieVisionRange(world, z)) return false;
  if (d > 1e-6 && angleDiff(z.facing, angleTo(z.pos, s.pos)) > HALF_CONE) return false;
  return hasLineOfSight(world.grid, z.pos, s.pos);
}

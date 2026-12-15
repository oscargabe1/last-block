import charactersData from '../../data/characters.json';
import grappleData from '../../data/grapple.json';
import itemsData from '../../data/items.json';
import { dist } from '../math';
import { tryMove } from '../movement';
import type { World } from '../World';
import type { Zombie } from '../zombies/Zombie';
import { killZombie } from './combat';

const G = grappleData;

/** Duración del forcejeo: 3.0 s − 0.15 s por punto de Fuerza arriba de 5. */
export function grappleDuration(strength: number, multiplier = 1): number {
  const base = G.baseDurationSeconds + G.durationPerStrengthAbove5 * (strength - 5);
  return Math.max(G.minDurationSeconds, base * multiplier);
}

/** Duración de la herida: 2.0 s − 0.2 s por punto de Fuerza arriba de 5. */
export function woundDuration(strength: number): number {
  return Math.max(0, G.woundBaseSeconds + G.woundPerStrengthAbove5 * (strength - 5));
}

/** Multiplicador de velocidad del personaje (herida: −40%). */
export function woundSpeedMultiplier(woundTimer: number): number {
  return woundTimer > 0 ? 1 - G.woundSpeedPenalty : 1;
}

/**
 * Contacto zombie ↔ personaje. Un zombie inmoviliza (forcejeo); un segundo contacto durante
 * el forcejeo mata. La ventana de gracia evita que el mismo zombie lo agarre al instante.
 */
export function checkContacts(world: World): void {
  const s = world.survivor;
  if (!s.alive || world.outcome) return;
  for (const z of world.zombies) {
    if (!z.active) continue;
    if (dist(z.pos, s.pos) > G.contactDistance) continue;
    if (s.grapple) {
      if (z.id !== s.grapple.zombieId) {
        killSurvivor(world, z.id);
        return;
      }
      continue;
    }
    if (s.grace && s.grace.zombieId === z.id) continue;
    startGrapple(world, z);
  }
}

export function startGrapple(world: World, z: Zombie): void {
  const s = world.survivor;
  let multiplier =
    s.character.ability === 'steelArms' ? charactersData.abilities.steelArms.grappleMultiplier : 1;
  // El botiquín acorta el forcejeo una vez.
  const medkit = s.inventory.medkit > 0;
  if (medkit) {
    s.inventory.medkit--;
    s.stats.itemsUsed++;
    multiplier *= itemsData.medkitGrappleMultiplier;
    world.events.emit('itemUsed', { item: 'medkit' });
  }
  const duration = grappleDuration(s.character.stats.strength, multiplier);
  s.grapple = { zombieId: z.id, duration, remaining: duration, noiseTimer: G.noiseIntervalSeconds };
  s.mode = 'grappled';
  s.path = [];
  s.running = false;
  z.state = 'grapple';
  z.path = [];
  world.emitNoise({ pos: { ...s.pos }, radius: G.noiseRadius, kind: 'grapple', sourceId: null });
  world.events.emit('grappleStarted', { zombieId: z.id, duration, medkit });
}

export function updateGrapple(world: World, dt: number): void {
  const s = world.survivor;
  if (s.grace) {
    s.grace.remaining -= dt;
    if (s.grace.remaining <= 0) s.grace = null;
  }
  const g = s.grapple;
  if (!g || !s.alive) return;
  g.remaining -= dt;
  g.noiseTimer -= dt;
  if (g.noiseTimer <= 0 && g.remaining > 0) {
    g.noiseTimer += G.noiseIntervalSeconds;
    world.emitNoise({ pos: { ...s.pos }, radius: G.noiseRadius, kind: 'grapple', sourceId: null });
  }
  if (g.remaining <= 0) releaseGrapple(world);
}

/** Fin del forcejeo: empujón y derribo (o remate), herida y ventana de gracia. */
export function releaseGrapple(world: World): void {
  const s = world.survivor;
  const g = s.grapple;
  if (!g) return;
  const z = world.zombieById(g.zombieId);
  const strength = s.character.stats.strength;
  const finished = s.hasMeleeWeapon && strength >= G.finisherMinStrength;

  if (z) {
    if (finished) {
      killZombie(world, z, 'finisher', false, s.melee.id);
    } else {
      z.state = 'knockdown';
      z.timer = G.knockdownSeconds;
      z.path = [];
      const d = dist(s.pos, z.pos);
      const ux = d > 1e-6 ? (z.pos.x - s.pos.x) / d : Math.cos(s.facing);
      const uy = d > 1e-6 ? (z.pos.y - s.pos.y) / d : Math.sin(s.facing);
      tryMove(z, world.grid.zombieCanEnter, ux * G.pushDistance, uy * G.pushDistance);
    }
  }

  const woundSeconds = woundDuration(strength);
  s.woundTimer = woundSeconds;
  s.grapple = null;
  s.grace = { zombieId: g.zombieId, remaining: G.graceSeconds };
  s.mode = 'active';
  s.decisionTimer = 0;
  world.events.emit('grappleEnded', { zombieId: g.zombieId, finished, woundSeconds });
}

export function killSurvivor(world: World, zombieId: number): void {
  const s = world.survivor;
  s.mode = 'dead';
  s.grapple = null;
  s.path = [];
  world.events.emit('survivorDied', { zombieId, time: world.time });
  world.end('died');
}

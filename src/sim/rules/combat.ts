import traitsData from '../../data/traits.json';
import weaponsData from '../../data/weapons.json';
import type { KillCause } from '../events';
import type { WeaponDef } from '../config';
import { dist } from '../math';
import type { FirearmState } from '../survivor/Survivor';
import type { World } from '../World';
import type { Zombie } from '../zombies/Zombie';

const W = weaponsData;
const T = traitsData.rules;

/** Zombies vivos (no muertos) a menos de r tiles del personaje. */
export function zombiesNear(world: World, r: number): number {
  const s = world.survivor;
  return world.zombies.filter((z) => z.state !== 'dead' && dist(z.pos, s.pos) <= r).length;
}

/** Pánico: 3+ zombies visibles y sin Sangre fría. */
export function isPanicking(world: World): boolean {
  const s = world.survivor;
  return !s.traits.noPanic && s.ai.visibleIds.length >= T.panicVisibleCount;
}

/**
 * Probabilidad de acierto: base + Puntería, con caída por distancia más allá de la mitad del
 * alcance, Nervioso (−30% con 2+ zombies cerca) y pánico.
 */
export function hitChance(world: World, weapon: WeaponDef, distance: number): number {
  const s = world.survivor;
  let p = W.hitChanceBase + W.hitChancePerAim * s.character.stats.aim;
  const start = weapon.range * W.rangeFalloffStart;
  if (distance > start) {
    const t = Math.min(1, (distance - start) / Math.max(1e-6, weapon.range - start));
    p *= 1 - t * (1 - W.rangeFalloffMin);
  }
  if (zombiesNear(world, T.nervousNearDistance) >= T.nervousNearCount) {
    p *= s.traits.nervousAimMultiplier;
  }
  if (isPanicking(world)) p *= T.panicAimMultiplier;
  return Math.max(0, Math.min(1, p));
}

/** Probabilidad de headshot dado un acierto. */
export function headshotChance(world: World): number {
  return Math.min(1, W.headshotChancePerAim * world.survivor.character.stats.aim);
}

export function killZombie(
  world: World,
  z: Zombie,
  cause: KillCause,
  headshot: boolean,
  weapon: string,
): void {
  if (z.state === 'dead') return;
  z.state = 'dead';
  z.path = [];
  const st = world.survivor.stats;
  if (cause === 'firearm') st.firearmKills++;
  else st.meleeKills++;
  world.events.emit('zombieKilled', { id: z.id, cause, headshot, weapon });
}

function damage(
  world: World,
  z: Zombie,
  amount: number,
  cause: KillCause,
  weapon: string,
  stun: number,
) {
  z.health -= amount;
  if (z.health <= 0) {
    killZombie(world, z, cause, false, weapon);
    return;
  }
  // Un golpe aturde: deja de avanzar un momento.
  z.state = 'stunned';
  z.timer = stun;
  z.path = [];
}

/** Dispara un tiro con el arma indicada al zombie. Devuelve si acertó. */
export function fireAt(world: World, gun: FirearmState, z: Zombie): boolean {
  const s = world.survivor;
  if (gun.mag <= 0) return false;
  gun.mag--;
  s.stats.shots++;
  const def = gun.def;
  world.emitNoise({ pos: { ...s.pos }, radius: def.noise, kind: 'shot', sourceId: null });

  // Headshot de Moreau: primer disparo a un zombie que no lo ha visto = baja segura.
  const sure = s.character.ability === 'headshot' && !z.hasSeenSurvivor && !z.wasShot;
  z.wasShot = true;
  const d = dist(s.pos, z.pos);
  const hit = sure || world.rng.chance(hitChance(world, def, d));
  const headshot = hit && (sure || world.rng.chance(headshotChance(world)));
  world.events.emit('shotFired', { weapon: def.id, targetId: z.id, hit, headshot });
  if (!hit) return false;
  s.stats.hits++;
  if (headshot) {
    s.stats.headshots++;
    killZombie(world, z, 'firearm', true, def.id);
  } else {
    damage(world, z, def.damage, 'firearm', def.id, W.bodyStunSeconds);
  }
  return true;
}

/** Golpe cuerpo a cuerpo (siempre acierta dentro del alcance). */
export function meleeHit(world: World, weapon: WeaponDef, z: Zombie): void {
  const s = world.survivor;
  world.emitNoise({ pos: { ...s.pos }, radius: weapon.noise, kind: 'melee', sourceId: null });
  world.events.emit('meleeHit', { weapon: weapon.id, targetId: z.id });
  damage(world, z, weapon.damage, 'melee', weapon.id, W.meleeStunSeconds);
}

/** Recarga: pasa balas de la reserva al cargador. */
export function reload(world: World, gun: FirearmState): number {
  const need = (gun.def.magazine ?? 0) - gun.mag;
  const rounds = Math.max(0, Math.min(need, gun.reserve));
  gun.mag += rounds;
  gun.reserve -= rounds;
  if (rounds > 0) world.events.emit('reloaded', { weapon: gun.def.id, rounds });
  return rounds;
}

/** Arma de fuego a usar: con Uso de armas bajo prefiere la más silenciosa. */
export function chooseFirearm(world: World, requireLoaded: boolean): FirearmState | null {
  const s = world.survivor;
  const quiet = s.directives.weaponsUse < 50;
  const usable = s.firearms.filter((f) => (requireLoaded ? f.mag > 0 : f.mag + f.reserve > 0));
  if (usable.length === 0) return null;
  return (
    usable.sort((a, b) => (quiet ? a.def.noise - b.def.noise : b.def.range - a.def.range))[0] ??
    null
  );
}

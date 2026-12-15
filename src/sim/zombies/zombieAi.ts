import mapData from '../../data/map.json';
import pressureData from '../../data/pressure.json';
import zombieData from '../../data/zombies.json';
import { findPath, type PathOptions } from '../grid/astar';
import { hasClearWalk } from '../grid/los';
import { dist, tileOf, type Vec } from '../math';
import { followPath, stepToward, tryMove } from '../movement';
import type { World } from '../World';
import { zombieCanSeeSurvivor } from './perception';
import type { Zombie } from './Zombie';

const Z = zombieData;
const WANDER_MAX_EXPANDED = 600;

/** Velocidad de caminar del zombie: 55% de la velocidad de caminar del personaje. */
export function zombieSpeed(world: World): number {
  return world.survivor.derived.walkSpeed * Z.speedFactor;
}

/**
 * A* para zombies: las barricadas cuentan como transitables con costo extra; al llegar
 * a una se detienen frente a ella y la golpean (ver rules/barricade.ts).
 */
export function zombiePath(world: World, from: Vec, to: Vec, opts: PathOptions = {}): Vec[] | null {
  const grid = world.grid;
  return findPath(grid, from, to, {
    ...opts,
    walkable: grid.zombiePathable,
    extraCost: (x, y) => {
      if (grid.isBarricaded(x, y)) return pressureData.barricadePathCost;
      if (!grid.isZombieBreakable(x, y)) return 0;
      return grid.structureAt(x, y) === 'door' ? mapData.doorPathCost : mapData.windowPathCost;
    },
  });
}

/** Pasa a investigar un punto (ruido, gemido o última posición conocida). */
export function investigate(world: World, z: Zombie, target: Vec): void {
  if (z.state === 'investigate' && z.target && dist(z.target, target) < 1) return;
  z.state = 'investigate';
  z.target = { x: target.x, y: target.y };
  z.timer = 0;
  z.path = zombiePath(world, tileOf(z.pos), nearestWalkable(world, tileOf(target))) ?? [];
}

function nearestWalkable(world: World, t: Vec): Vec {
  if (world.grid.isWalkable(t.x, t.y)) return t;
  for (let r = 1; r <= 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (world.grid.isWalkable(t.x + dx, t.y + dy)) return { x: t.x + dx, y: t.y + dy };
      }
    }
  }
  return t;
}

export function updateZombie(world: World, z: Zombie, dt: number): void {
  if (z.lungeCooldown > 0) z.lungeCooldown = Math.max(0, z.lungeCooldown - dt);

  switch (z.state) {
    case 'dead':
    case 'grapple':
      return;
    case 'knockdown':
      z.timer -= dt;
      if (z.timer <= 0) {
        z.state = 'wander';
        z.timer = 0;
      }
      return;
    case 'stunned':
      z.timer -= dt;
      if (z.timer <= 0) {
        // Tras recibir un golpe o un disparo sabe dónde está el personaje.
        z.timer = 0;
        z.state = 'chase';
        z.target = { ...world.survivor.pos };
        z.unseenTimer = 0;
        z.path = [];
      }
      return;
  }

  const s = world.survivor;
  const sees = zombieCanSeeSurvivor(world, z);
  if (sees) {
    z.hasSeenSurvivor = true;
    z.target = { ...s.pos };
    z.unseenTimer = 0;
    if (z.state !== 'chase' && z.state !== 'lunge') startChase(world, z);
  }
  z.seesSurvivor = sees;

  switch (z.state) {
    case 'lunge':
      updateLunge(world, z, dt);
      return;
    case 'chase':
      updateChase(world, z, dt, sees);
      return;
    case 'investigate':
      updateInvestigate(world, z, dt);
      return;
    case 'wander':
      updateWander(world, z, dt);
      return;
  }
}

function startChase(world: World, z: Zombie): void {
  z.state = 'chase';
  z.path = [];
  z.repathTimer = 0;
  z.moanTimer = 0;
  world.events.emit('zombieSawSurvivor', { id: z.id });
}

function updateChase(world: World, z: Zombie, dt: number, sees: boolean): void {
  const s = world.survivor;
  if (!sees) {
    z.unseenTimer += dt;
    if (z.unseenTimer >= Z.memorySeconds || !s.alive) {
      world.events.emit('zombieLostSurvivor', { id: z.id });
      investigate(world, z, z.target ?? z.pos);
      return;
    }
  }

  // Gemido: contagio a los zombies cercanos.
  z.moanTimer -= dt;
  if (z.moanTimer <= 0) {
    z.moanTimer = Z.moanIntervalSeconds;
    world.emitNoise({ pos: { ...z.pos }, radius: Z.moanRadius, kind: 'moan', sourceId: z.id });
  }

  // Lunge de 1 tile cuando está a 1.5 tiles.
  if (sees && z.lungeCooldown <= 0 && dist(z.pos, s.pos) <= Z.lungeTriggerDistance) {
    z.state = 'lunge';
    z.lungeRemaining = Z.lungeDistance;
    z.lungeDir = Math.atan2(s.pos.y - z.pos.y, s.pos.x - z.pos.x);
    z.facing = z.lungeDir;
    z.path = [];
    updateLunge(world, z, dt);
    return;
  }

  const target = z.target ?? s.pos;
  const speed = zombieSpeed(world);
  const canEnter = world.grid.zombieCanEnter;
  if (hasClearWalk(world.grid, z.pos, target, canEnter)) {
    z.path = [];
    stepToward(z, canEnter, target, speed * dt);
    return;
  }
  z.repathTimer -= dt;
  if (z.path.length === 0 || z.repathTimer <= 0) {
    z.repathTimer = Z.chaseRepathSeconds;
    z.path = zombiePath(world, tileOf(z.pos), nearestWalkable(world, tileOf(target))) ?? [];
  }
  followPath(z, speed, dt, canEnter);
}

function updateLunge(world: World, z: Zombie, dt: number): void {
  const step = Math.min(z.lungeRemaining, Z.lungeSpeed * dt);
  const moved = tryMove(
    z,
    world.grid.zombieCanEnter,
    Math.cos(z.lungeDir) * step,
    Math.sin(z.lungeDir) * step,
  );
  z.lungeRemaining -= step;
  if (z.lungeRemaining <= 1e-6 || moved === 0) {
    z.state = 'chase';
    z.lungeCooldown = Z.lungeCooldownSeconds;
  }
}

function updateInvestigate(world: World, z: Zombie, dt: number): void {
  if (z.path.length > 0) {
    // Frente a una barricada se queda golpeándola: la ruta no se vacía hasta romperla.
    followPath(z, zombieSpeed(world), dt, world.grid.zombieCanEnter);
    return;
  }
  z.timer += dt;
  if (z.timer >= Z.investigateLingerSeconds) {
    z.state = 'wander';
    z.target = null;
    z.timer = 0;
  }
}

function updateWander(world: World, z: Zombie, dt: number): void {
  if (z.path.length > 0) {
    followPath(z, zombieSpeed(world) * Z.wanderSpeedFactor, dt, world.grid.zombieCanEnter);
    if (world.grid.isZombieBreakable(z.path[0]?.x ?? -1, z.path[0]?.y ?? -1)) z.path = [];
    if (z.path.length === 0)
      z.timer = world.rng.range(Z.wanderIdleMinSeconds, Z.wanderIdleMaxSeconds);
    return;
  }
  if (z.timer > 0) {
    z.timer -= dt;
    return;
  }
  const from = tileOf(z.pos);
  for (let i = 0; i < 6; i++) {
    const t = {
      x: from.x + world.rng.int(-Z.wanderRadius, Z.wanderRadius),
      y: from.y + world.rng.int(-Z.wanderRadius, Z.wanderRadius),
    };
    if (!world.grid.zombieCanEnter(t.x, t.y)) continue;
    const path = findPath(world.grid, from, t, {
      maxExpanded: WANDER_MAX_EXPANDED,
      walkable: world.grid.zombieCanEnter,
    });
    if (path && path.length > 0) {
      z.path = path;
      return;
    }
  }
  z.timer = Z.wanderIdleMinSeconds;
}

/** Empuja a los zombies demasiado juntos para que no se apilen en el mismo punto. */
export function separateZombies(world: World): void {
  const zs = world.zombies;
  const minD = Z.separationDistance;
  for (let i = 0; i < zs.length; i++) {
    const a = zs[i] as Zombie;
    if (!a.active) continue;
    for (let j = i + 1; j < zs.length; j++) {
      const b = zs[j] as Zombie;
      if (!b.active) continue;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      if (Math.abs(dx) > minD || Math.abs(dy) > minD) continue;
      const d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      const push = (minD - d) / 2;
      const ux = d > 1e-6 ? dx / d : 1;
      const uy = d > 1e-6 ? dy / d : 0;
      tryMove(a, world.grid.zombieCanEnter, -ux * push, -uy * push);
      tryMove(b, world.grid.zombieCanEnter, ux * push, uy * push);
    }
  }
}

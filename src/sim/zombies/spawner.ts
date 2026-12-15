import spawnData from '../../data/spawn.json';
import weaponsData from '../../data/weapons.json';
import { dist, type Vec } from '../math';
import type { Density, World } from '../World';
import { investigate } from './zombieAi';
import { Zombie } from './Zombie';

const S = spawnData;

export interface SpawnerState {
  waveTimer: number;
  wave: number;
}

export function densityConfig(density: Density) {
  return S.densities[density];
}

function farFromSurvivor(world: World, t: Vec): boolean {
  return dist(t, world.survivor.pos) >= S.minDistanceFromSurvivor;
}

function spawnZombie(world: World, pos: Vec, wave: number | null): Zombie {
  const z = new Zombie(
    world.nextZombieId++,
    pos,
    world.rng.range(-Math.PI, Math.PI),
    world.rng.int(weaponsData.zombieHealthMin, weaponsData.zombieHealthMax),
  );
  world.zombies.push(z);
  world.events.emit('zombieSpawned', { id: z.id, pos: { ...pos }, wave });
  return z;
}

/** Elige `count` tiles distintos al azar de la lista (sin reemplazo). */
function pickDistinct(world: World, tiles: Vec[], count: number): Vec[] {
  const pool = tiles.slice();
  const out: Vec[] = [];
  while (out.length < count && pool.length > 0) {
    const i = world.rng.int(0, pool.length - 1);
    out.push(pool[i] as Vec);
    pool[i] = pool[pool.length - 1] as Vec;
    pool.pop();
  }
  return out;
}

/** Spawn inicial: 70% en la calle, 30% dentro de casas, nunca a menos de 8 tiles. */
export function initialSpawn(world: World): void {
  const total = densityConfig(world.density).initial;
  const inside = Math.round(total * (1 - S.streetFraction));
  const outdoorTiles: Vec[] = [];
  const interiorTiles: Vec[] = [];
  const { grid } = world;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = { x, y };
      if (!farFromSurvivor(world, t)) continue;
      if (grid.isOutdoor(x, y)) outdoorTiles.push(t);
      else if (grid.isInterior(x, y)) interiorTiles.push(t);
    }
  }
  for (const t of pickDistinct(world, interiorTiles, inside)) spawnZombie(world, t, null);
  for (const t of pickDistinct(world, outdoorTiles, total - inside)) spawnZombie(world, t, null);
}

/** Tamaño de la oleada n (1-based): base + incremento·(n−1). */
export function waveSize(density: Density, wave: number): number {
  const d = densityConfig(density);
  return d.waveBase + d.waveIncrement * (wave - 1);
}

/** Oleadas desde los bordes cada 30 s, respetando el límite de zombies vivos. */
export function updateWaves(world: World, dt: number): void {
  const sp = world.spawner;
  sp.waveTimer += dt;
  if (sp.waveTimer < S.waveIntervalSeconds - 1e-9) return;
  sp.waveTimer -= S.waveIntervalSeconds;
  sp.wave++;

  const cap = densityConfig(world.density).maxAlive;
  const alive = world.zombies.filter((z) => z.state !== 'dead').length;
  const count = Math.max(0, Math.min(waveSize(world.density, sp.wave), cap - alive));

  const { grid } = world;
  const edge: Vec[] = [];
  const inner: Vec[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (!grid.isWalkable(x, y)) continue;
      const onEdge = x === 0 || y === 0 || x === grid.width - 1 || y === grid.height - 1;
      if (onEdge && farFromSurvivor(world, { x, y })) edge.push({ x, y });
      else if (!onEdge) inner.push({ x, y });
    }
  }
  const spawned = pickDistinct(world, edge, count);
  // Las oleadas caminan hacia el último edificio donde el personaje estuvo quieto.
  const refuge = world.houses.find((h) => h.id === world.refuge.lastRefuge);
  for (const t of spawned) {
    const z = spawnZombie(world, t, sp.wave);
    investigate(world, z, refuge ? world.rng.pick(refuge.interior) : world.rng.pick(inner));
  }
  world.events.emit('waveSpawned', {
    wave: sp.wave,
    count: spawned.length,
    targetHouse: refuge?.id ?? null,
  });
}

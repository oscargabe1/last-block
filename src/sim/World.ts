import simConfig from '../data/sim.json';
import spawnData from '../data/spawn.json';
import testMapDef from '../data/testMap.json';
import { EventBus, type MatchResult, type Noise } from './events';
import type { Grid } from './grid/Grid';
import { buildTestMap, type GameMap, type House } from './grid/testMap';
import { Rng } from './rng';
import { updateGrapple, checkContacts } from './rules/grapple';
import { deliverNoises } from './rules/noise';
import { updateTimer } from './rules/timer';
import { decideSimple } from './survivor/simpleAi';
import { DEFAULT_CHARACTER, type CharacterDef } from './survivor/stats';
import { Survivor } from './survivor/Survivor';
import { updateSurvivor } from './survivor/survivorUpdate';
import { initialSpawn, updateWaves, type SpawnerState } from './zombies/spawner';
import type { Zombie } from './zombies/Zombie';
import { separateZombies, updateZombie } from './zombies/zombieAi';

/** Duración de un tick de simulación en segundos (paso fijo). */
export const TICK_DT = 1 / simConfig.tickRate;
export const MATCH_DURATION = simConfig.matchDurationSeconds;

export type Density = keyof typeof spawnData.densities;

export interface WorldConfig {
  seed: number;
  density?: Density;
  character?: CharacterDef;
  /** Mapa a usar (por defecto el de prueba). Útil en tests. */
  map?: GameMap;
  /** Posición inicial fija (tests). Si se omite, se elige con el RNG. */
  survivorStart?: { x: number; y: number };
  /** Desactiva el spawn inicial y las oleadas (tests). */
  noSpawns?: boolean;
}

export interface Outcome {
  result: MatchResult;
  time: number;
}

export class World {
  readonly seed: number;
  readonly density: Density;
  readonly rng: Rng;
  readonly grid: Grid;
  readonly houses: House[];
  readonly events = new EventBus();
  readonly survivor: Survivor;
  zombies: Zombie[] = [];
  tick = 0;
  outcome: Outcome | null = null;
  /** Ruidos emitidos que los zombies procesan en el siguiente reparto. */
  noiseQueue: Noise[] = [];
  spawner: SpawnerState = { waveTimer: 0, wave: 0 };
  nextZombieId = 1;
  readonly noSpawns: boolean;

  constructor(config: WorldConfig) {
    this.seed = config.seed;
    this.density = config.density ?? (spawnData.defaultDensity as Density);
    this.rng = new Rng(config.seed);
    const map = config.map ?? buildTestMap(testMapDef);
    this.grid = map.grid;
    this.houses = map.houses;
    this.noSpawns = config.noSpawns ?? false;

    const start = config.survivorStart ?? this.pickSurvivorStart();
    this.survivor = new Survivor(config.character ?? DEFAULT_CHARACTER, start);
    if (!this.noSpawns) initialSpawn(this);
  }

  get time(): number {
    return this.tick * TICK_DT;
  }

  get timeLeft(): number {
    return Math.max(0, MATCH_DURATION - this.time);
  }

  get finished(): boolean {
    return this.outcome !== null;
  }

  zombieById(id: number): Zombie | undefined {
    return this.zombies.find((z) => z.id === id);
  }

  emitNoise(noise: Noise): void {
    if (noise.radius <= 0) return;
    this.noiseQueue.push(noise);
    this.events.emit('noise', noise);
  }

  end(result: MatchResult): void {
    if (this.outcome) return;
    this.outcome = { result, time: this.time };
    this.events.emit('matchEnded', { result, time: this.time });
  }

  /** Avanza un tick de paso fijo. */
  step(): void {
    if (this.outcome) return;
    this.tick++;
    const dt = TICK_DT;
    const s = this.survivor;
    s.prev = { ...s.pos };
    for (const z of this.zombies) z.prev = { ...z.pos };

    // 1. Personaje: decide cada 0.25 s y ejecuta cada tick.
    s.decisionTimer -= dt;
    if (s.decisionTimer <= 0 && s.mode !== 'grappled' && s.alive) {
      s.decisionTimer += simConfig.decisionIntervalSeconds;
      decideSimple(this);
    }
    updateSurvivor(this, dt);
    updateGrapple(this, dt);

    // 2. Zombies: oyen, perciben, se mueven.
    deliverNoises(this);
    for (const z of this.zombies) updateZombie(this, z, dt);
    separateZombies(this);

    // 3. Reglas.
    checkContacts(this);
    this.zombies = this.zombies.filter((z) => z.state !== 'dead');
    if (!this.noSpawns) updateWaves(this, dt);
    updateTimer(this);
  }

  /** Corre la simulación hasta que termine (o hasta maxTicks). Útil en tests. */
  runToEnd(maxTicks = Math.ceil(MATCH_DURATION / TICK_DT) + 1): Outcome | null {
    for (let i = 0; i < maxTicks && !this.outcome; i++) this.step();
    return this.outcome;
  }

  private pickSurvivorStart(): { x: number; y: number } {
    const candidates: { x: number; y: number }[] = [];
    for (let y = 0; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) {
        if (this.grid.get(x, y) === 'sidewalk') candidates.push({ x, y });
      }
    }
    return this.rng.pick(candidates);
  }
}

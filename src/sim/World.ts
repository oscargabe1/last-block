import simConfig from '../data/sim.json';
import block01 from '../../public/assets/maps/block01.json';
import { defaultMatchConfig, type Density, type MatchConfig } from './config';
import { EventBus, type MatchResult, type Noise } from './events';
import type { Grid } from './grid/Grid';
import type { GameMap, House, LightSource } from './grid/testMap';
import { parseTiledMap, type TiledMapJson } from './map/tiledMap';
import type { Vec } from './math';
import { Rng } from './rng';
import { updateObstacles } from './rules/obstacles';
import { applyVariations, type SlotCar } from './rules/variations';
import { checkContacts, updateGrapple } from './rules/grapple';
import { updateThrown, type ThrownItem } from './rules/items';
import {
  createInterventionState,
  updateInterventions,
  type Command,
  type InterventionState,
} from './rules/interventions';
import { createLootPoints, type LootPoint } from './rules/loot';
import { deliverNoises } from './rules/noise';
import { createRefugeState, updateRefuge, type RefugeState } from './rules/refuge';
import { attachScoring, createScoreState, updateStreak, type ScoreState } from './rules/score';
import { updateTimer } from './rules/timer';
import { decide, tickAction } from './survivor/ai/UtilityAi';
import { Survivor } from './survivor/Survivor';
import { postUpdateSurvivor, preUpdateSurvivor } from './survivor/survivorUpdate';
import { initialSpawn, updateWaves, type SpawnerState } from './zombies/spawner';
import type { Zombie } from './zombies/Zombie';
import { separateZombies, updateZombie } from './zombies/zombieAi';

/** Duración de un tick de simulación en segundos (paso fijo). */
export const TICK_DT = 1 / simConfig.tickRate;
export const MATCH_DURATION = simConfig.matchDurationSeconds;

export type { Density };

export interface WorldOptions {
  /** Mapa a usar (por defecto el de prueba). Útil en tests. */
  map?: GameMap;
  /** Posición inicial fija (tests). Si se omite, se elige con el RNG. */
  survivorStart?: Vec;
  /** Desactiva el spawn inicial y las oleadas (tests). */
  noSpawns?: boolean;
}

export interface Outcome {
  result: MatchResult;
  time: number;
}

/** La cuadra de Tiled (public/assets/maps/block01.json). Cada mundo la parsea de nuevo: es mutable. */
export function defaultMap(): GameMap {
  return parseTiledMap(block01 as unknown as TiledMapJson).map;
}

export class World {
  readonly config: MatchConfig;
  readonly rng: Rng;
  readonly grid: Grid;
  readonly houses: House[];
  readonly events = new EventBus();
  readonly survivor: Survivor;
  zombies: Zombie[] = [];
  loot: LootPoint[] = [];
  thrown: ThrownItem[] = [];
  furnitureUsed = new Map<number, number>();
  /** Postes y fuegos del mapa. */
  readonly lights: LightSource[];
  /** Autos puestos por la semilla en lugares opcionales. */
  readonly slotCars: SlotCar[];
  /** Centros de todos los autos (fijos y de la semilla). */
  readonly cars: Vec[];
  /** Posturas, milagros e Influencia del jugador. */
  readonly interventions: InterventionState = createInterventionState();
  /** Señal del jugador (milagro de M4). */
  signal: Vec | null = null;
  tick = 0;
  outcome: Outcome | null = null;
  /** Ruidos emitidos que los zombies procesan en el siguiente reparto. */
  noiseQueue: Noise[] = [];
  spawner: SpawnerState = { waveTimer: 0, wave: 0 };
  readonly score: ScoreState = createScoreState();
  readonly refuge: RefugeState;
  nextZombieId = 1;
  readonly noSpawns: boolean;

  constructor(config: Partial<MatchConfig> & { seed: number }, options: WorldOptions = {}) {
    this.config = { ...defaultMatchConfig(config.seed), ...config };
    this.rng = new Rng(this.config.seed);
    const map = options.map ?? defaultMap();
    this.grid = map.grid;
    this.houses = map.houses;
    this.lights = map.lights ?? [];
    this.noSpawns = options.noSpawns ?? false;
    this.slotCars = applyVariations(this, map.carSlots ?? []);
    this.cars = [...(map.cars ?? []), ...this.slotCars.map((c) => ({ ...c.slot.center }))];

    const start = options.survivorStart ?? this.pickSurvivorStart(map.spawnPoints ?? []);
    this.survivor = new Survivor(this.config, start);
    this.grid.parkour = this.survivor.character.ability === 'parkour';
    this.refuge = createRefugeState(start);
    this.loot = createLootPoints(this);
    attachScoring(this);
    if (!this.noSpawns) initialSpawn(this);
  }

  get seed(): number {
    return this.config.seed;
  }

  get density(): Density {
    return this.config.density;
  }

  get scarceAmmo(): boolean {
    return this.config.scarceAmmo;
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

  houseName(id: number): string {
    return this.houses.find((h) => h.id === id)?.name ?? `casa ${id + 1}`;
  }

  emitNoise(noise: Noise): void {
    if (noise.radius <= 0) return;
    this.noiseQueue.push(noise);
    this.events.emit('noise', noise);
  }

  /** Encola una intervención del jugador; se aplica al inicio del siguiente tick. */
  command(cmd: Command): void {
    this.interventions.commands.push(cmd);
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

    // 0. Intervenciones del jugador (posturas, milagros) e Influencia.
    updateInterventions(this, dt);

    // 1. Personaje: decide cada 0.25 s y ejecuta su acción cada tick.
    preUpdateSurvivor(this, dt);
    s.decisionTimer -= dt;
    if (s.decisionTimer <= 0) {
      s.decisionTimer = simConfig.decisionIntervalSeconds;
      decide(this);
    }
    tickAction(this, dt);
    postUpdateSurvivor(this, dt);
    updateGrapple(this, dt);
    updateThrown(this, dt);

    // 2. Zombies: oyen, perciben, se mueven.
    deliverNoises(this);
    for (const z of this.zombies) updateZombie(this, z, dt);
    separateZombies(this);
    updateObstacles(this, dt);

    // 3. Reglas.
    checkContacts(this);
    this.zombies = this.zombies.filter((z) => z.state !== 'dead');
    updateRefuge(this, dt);
    if (!this.noSpawns) updateWaves(this, dt);
    updateStreak(this, dt);
    updateTimer(this);
  }

  /** Corre la simulación hasta que termine (o hasta maxTicks). Útil en tests. */
  runToEnd(maxTicks = Math.ceil(MATCH_DURATION / TICK_DT) + 1): Outcome | null {
    for (let i = 0; i < maxTicks && !this.outcome; i++) this.step();
    return this.outcome;
  }

  private pickSurvivorStart(spawns: readonly Vec[]): Vec {
    const usable = spawns.filter((p) => this.grid.isWalkable(p.x, p.y));
    if (usable.length > 0) return this.rng.pick(usable);
    const candidates: Vec[] = [];
    for (let y = 0; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) {
        if (this.grid.get(x, y) === 'sidewalk') candidates.push({ x, y });
      }
    }
    return this.rng.pick(candidates);
  }
}

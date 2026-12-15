import simConfig from '../data/sim.json';
import testMapDef from '../data/testMap.json';
import { EventBus } from './events';
import type { Grid } from './grid/Grid';
import { buildTestMap } from './grid/testMap';

/** Duración de un tick de simulación en segundos (paso fijo). */
export const TICK_DT = 1 / simConfig.tickRate;

/**
 * Estado del mundo. En M0 solo contiene la grilla del mapa de prueba y el contador de ticks;
 * RNG con semilla, personaje y zombies llegan en M1.
 */
export class World {
  readonly grid: Grid;
  readonly events = new EventBus();
  tick = 0;

  constructor(grid: Grid = buildTestMap(testMapDef)) {
    this.grid = grid;
  }

  /** Avanza un tick de paso fijo. */
  step(): void {
    this.tick++;
  }

  get elapsedSeconds(): number {
    return this.tick * TICK_DT;
  }
}

import pressureData from '../../data/pressure.json';
import { dist, type Vec } from '../math';
import type { World } from '../World';

const P = pressureData;

export interface RefugeState {
  /** Edificio actual y segundos seguidos dentro de él. */
  building: number;
  buildingTime: number;
  trailTimer: number;
  trailActive: boolean;
  /** Último edificio donde estuvo quieto (destino de las oleadas). */
  lastRefuge: number | null;
  /** Inquietud: crece con el tiempo quieto en la misma zona. */
  anchor: Vec;
  stillTime: number;
  restlessness: number;
}

export function createRefugeState(pos: Vec): RefugeState {
  return {
    building: -1,
    buildingTime: 0,
    trailTimer: 0,
    trailActive: false,
    lastRefuge: null,
    anchor: { ...pos },
    stillTime: 0,
    restlessness: 0,
  };
}

/** Radio del rastro tras t segundos en el mismo edificio (0 antes de los 40 s). */
export function trailRadius(secondsInBuilding: number): number {
  if (secondsInBuilding < P.trailStartSeconds) return 0;
  const steps = Math.floor((secondsInBuilding - P.trailStartSeconds) / P.trailStepSeconds);
  return P.trailBaseRadius + P.trailGrowthPerStep * steps;
}

/** Ritmo al que crece la inquietud según la directiva de Exploración (Atrincherado la reduce). */
export function restlessGrowth(exploration: number): number {
  return P.restlessGrowthMin + ((P.restlessGrowthMax - P.restlessGrowthMin) * exploration) / 100;
}

export function updateRefuge(world: World, dt: number): void {
  const s = world.survivor;
  const r = world.refuge;
  if (!s.alive) return;

  // Inquietud.
  if (dist(s.pos, r.anchor) > P.restlessAnchorRadius) {
    r.anchor = { ...s.pos };
    r.stillTime = 0;
  } else {
    r.stillTime += dt * restlessGrowth(s.directives.exploration);
  }
  r.restlessness = Math.min(1, r.stillTime / P.restlessFullSeconds);

  // Tiempo en el mismo edificio → refugio y rastro.
  if (s.building !== r.building) {
    r.building = s.building;
    r.buildingTime = 0;
    r.trailTimer = 0;
    r.trailActive = false;
  }
  if (r.building < 0) return;
  r.buildingTime += dt;
  if (r.buildingTime >= P.refugeStillSeconds) r.lastRefuge = r.building;

  const radius = trailRadius(r.buildingTime);
  if (radius <= 0) return;
  if (!r.trailActive) {
    r.trailActive = true;
    world.events.emit('trailStarted', { houseId: r.building });
  }
  r.trailTimer -= dt;
  if (r.trailTimer <= 0) {
    r.trailTimer = P.trailPulseSeconds;
    world.emitNoise({ pos: { ...s.pos }, radius, kind: 'trail', sourceId: null });
  }
}

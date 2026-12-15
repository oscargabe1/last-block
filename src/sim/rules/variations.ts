import mapData from '../../data/map.json';
import type { CarSlot } from '../grid/testMap';
import type { World } from '../World';

export interface SlotCar {
  slot: CarSlot;
  color: number;
}

/**
 * Variaciones por semilla (spec: casas y calles son fijas; cambian inicio, zombies, loot,
 * qué puertas están cerradas, qué ventanas ya están rotas y la ubicación de 2–3 autos).
 * El inicio, los zombies y el loot se eligen en sus propios módulos con el mismo RNG.
 */
export function applyVariations(world: World, carSlots: readonly CarSlot[]): SlotCar[] {
  const { grid, rng } = world;
  for (const d of grid.doors.values()) {
    if (rng.chance(mapData.doorOpenChance)) {
      d.open = true;
      d.openedBy = 'start';
    }
  }
  for (const w of grid.windows.values()) {
    if (rng.chance(mapData.brokenWindowChance)) w.broken = true;
  }
  const pool = [...carSlots];
  const count = Math.min(pool.length, rng.int(mapData.carSlotsMin, mapData.carSlotsMax));
  const cars: SlotCar[] = [];
  for (let i = 0; i < count; i++) {
    const j = rng.int(0, pool.length - 1);
    const slot = pool.splice(j, 1)[0]!;
    for (const t of slot.tiles) grid.setObstacle(t.x, t.y, true);
    cars.push({ slot, color: rng.int(0, 2) });
  }
  return cars;
}

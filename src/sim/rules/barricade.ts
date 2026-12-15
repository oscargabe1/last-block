import lootData from '../../data/loot.json';
import pressureData from '../../data/pressure.json';
import type { Vec } from '../math';
import type { World } from '../World';

const P = pressureData;

/** Segundos para romper una barricada según cuántos zombies la golpean (10 / 7 / 4). */
export function barricadeBreakSeconds(attackers: number): number {
  const table = P.barricadeBreakSeconds as Record<string, number>;
  const capped = Math.min(3, Math.max(1, attackers));
  return table[String(capped)] ?? 10;
}

/** Puertas de la casa sin barricada. */
export function openDoors(world: World, houseId: number): Vec[] {
  const h = world.houses.find((x) => x.id === houseId);
  return h ? h.doors.filter((d) => !world.grid.isBarricaded(d.x, d.y)) : [];
}

/** Material disponible para barricar en esa casa: cinta primero, si no un mueble. */
export function barricadeMaterial(world: World, houseId: number): 'tape' | 'furniture' | null {
  if (world.survivor.inventory.tape > 0) return 'tape';
  const used = world.furnitureUsed.get(houseId) ?? 0;
  return used < lootData.furniturePerHouse ? 'furniture' : null;
}

export function buildBarricade(world: World, door: Vec, houseId: number): boolean {
  const material = barricadeMaterial(world, houseId);
  if (!material || world.grid.isBarricaded(door.x, door.y)) return false;
  if (material === 'tape') {
    world.survivor.inventory.tape--;
    world.survivor.stats.itemsUsed++;
  } else {
    world.furnitureUsed.set(houseId, (world.furnitureUsed.get(houseId) ?? 0) + 1);
  }
  world.grid.addBarricade(door.x, door.y);
  world.events.emit('barricadeBuilt', { houseId, pos: { ...door }, material });
  return true;
}
